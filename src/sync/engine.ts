import AsyncStorage from '@react-native-async-storage/async-storage';
import { File } from 'expo-file-system';

import { api, apiConfig, isConfigured } from '../api/client';
import {
  clearOutbox,
  dropOutboxFront,
  enqueue,
  errorCreatePayload,
  loadOutbox,
  pendingOps,
  snapshotPayload,
  type Op,
} from './outbox';
import type { AppState, ErrorItem, PaperGrade, Session } from '../types';

/**
 * 同步引擎：把 outbox 按顺序重放到云端。
 *
 * 三条硬规则：
 * 1. 任何失败都不影响本地读写，队列原地保留，下次再试；
 * 2. 每条操作都在服务端有幂等键，重放不会重复计分；
 * 3. 快照冲突（409）时刷新 ETag 重试一次，仍冲突就丢弃该条——
 *    快照载荷始终是本机全量状态，下一次变更会把它整体带上，不会真丢数据。
 */

const ETAG_KEY = 'xiaobu:etag:v1';
const STATS_KEY = 'xiaobu:stats:v1';

export type SyncPhase = 'idle' | 'running' | 'offline' | 'unauthorized' | 'error';

export interface SyncStatus {
  phase: SyncPhase;
  pending: number;
  lastSyncAt: number | null;
  message: string | null;
}

let status: SyncStatus = {
  phase: 'idle',
  pending: 0,
  lastSyncAt: null,
  message: null,
};
let running = false;
let timer: ReturnType<typeof setTimeout> | null = null;
const watchers = new Set<(next: SyncStatus) => void>();

const listeners = new Set<(next: SyncStatus) => void>();

export function getSyncStatus(): SyncStatus {
  return status;
}

export function onSyncStatus(listener: (next: SyncStatus) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch, pending: pendingOps().length };
  for (const listener of listeners) listener(status);
}

/** 变更后调用：3 秒合并窗口，避免一次连做十道题就发十个请求。 */
export function scheduleSync(delayMs = 3000) {
  if (timer) clearTimeout(timer);
  publish({});
  timer = setTimeout(() => {
    timer = null;
    void runSync();
  }, delayMs);
}

export async function runSync(): Promise<SyncStatus> {
  await loadOutbox();
  if (running) return status;
  if (!isConfigured()) {
    publish({ phase: 'idle', message: '未登录云端' });
    return status;
  }
  const queue = pendingOps();
  if (queue.length === 0) {
    // 队列为空也要拉一次统计：否则冷启动会一直显示 AsyncStorage 里的旧缓存
    // （实测：库里 streak=1，界面停在登录时的 0）。
    if (status.phase !== 'running') {
      publish({ phase: 'idle', message: null });
      void refreshStats().catch(() => undefined);
    }
    return status;
  }

  running = true;
  publish({ phase: 'running' });
  try {
    // 每轮最多清空当前积压；新入队的留到下一轮。
    let guard = queue.length + 5;
    while (pendingOps().length > 0 && guard-- > 0) {
      const op = pendingOps()[0];
      if (!op) break;
      try {
        await applyOp(op);
      } catch (error) {
        const code = (error as { status?: number }).status ?? 0;
        if (code === 401) {
          publish({ phase: 'unauthorized', message: '登录已过期，请在家长页重新登录' });
          return status;
        }
        if (code === 0) {
          publish({ phase: 'offline', message: '网络不可达，稍后自动重试' });
          return status;
        }
        if (op.kind === 'snapshot' && code === 409) {
          await setCachedEtag(undefined);
          try {
            await applyOp(op);
            await dropOutboxFront();
            continue;
          } catch {
            await dropOutboxFront();
            publish({ message: '快照版本冲突，已延到下次变更重传' });
            continue;
          }
        }
        // 其余错误：丢掉这一条以免卡死队列，但把原因显示出来。
        await dropOutboxFront();
        publish({ phase: 'error', message: `${op.kind} 失败：${(error as Error).message}` });
        continue;
      }
      await dropOutboxFront();
    }
    await refreshStats().catch(() => undefined);
    publish({ phase: 'idle', lastSyncAt: Date.now(), message: null });
  } finally {
    running = false;
  }
  return status;
}

async function applyOp(op: Op) {
  switch (op.kind) {
    case 'bootstrap':
      return bootstrap();
    case 'snapshot':
      return putSnapshot();
    case 'sessions':
      await api.appendSessions(
        op.items.map((item) => ({
          id: item.id,
          date: item.date,
          contentId: item.contentId,
          title: item.title,
          subject: item.subject,
          skill: item.skill,
          correct: item.correct ?? null,
          total: item.total ?? null,
          shortTotal: item.shortTotal ?? null,
          shortPassed: item.shortPassed ?? null,
          createdAt: item.createdAt,
        })),
      );
      return;
    case 'day':
      await api.completeDay(op.date);
      return;
    case 'errorCreate':
      await api.createError(op.payload);
      return;
    case 'errorPatch':
      await api.patchError(op.id, op.patch);
      return;
    case 'errorDelete':
      await api.deleteError(op.id);
      return;
    case 'review':
      await api.reviewError(op.errorId, op.payload);
      return;
    case 'redeem':
      await api.redeem(op.payload);
      return;
    case 'photo':
      return uploadPhoto(op);
    case 'paperSubmit': {
      const grade = await api.submitPaper(op.paperCode, op.payload);
      // 判分结果只在这里"广播"，语义（落练习记录、回填错题、写缓存）留在 store，
      // 免得同步层反向依赖学习状态的具体结构。
      for (const listener of paperListeners) {
        try {
          listener(op.paperCode, grade);
        } catch (error) {
          console.warn('paper grade listener failed', error);
        }
      }
      return grade;
    }
  }
}

/**
 * 交卷结果的订阅（store 用它把成绩落到本机卷缓存、写练习记录、回填错题本）。
 * 离线交卷时这条回调会在网络恢复、队列重放成功的那一刻触发，
 * 所以界面必须能在"人已经离开数学页"之后仍然收到结果。
 */
const paperListeners = new Set<
  (paperCode: string, grade: PaperGrade) => void
>();

export function onPaperGrade(
  listener: (paperCode: string, grade: PaperGrade) => void,
) {
  paperListeners.add(listener);
  return () => {
    paperListeners.delete(listener);
  };
}

async function putSnapshot() {
  const state = localSnapshotSource();
  if (!state) return;
  let etag = await getCachedEtag();
  if (!etag) {
    const remote = await api.snapshot();
    etag = remote.etag;
    await setCachedEtag(etag);
  }
  const result = (await api.putSnapshot(snapshotInput(state), etag)) as {
    revision?: number;
    points?: number;
  };
  if (result?.revision !== undefined) await setCachedEtag(`"${result.revision}"`);
  if (Number.isFinite(result?.points)) applyServerPoints(Number(result?.points));
}

function snapshotInput(state: AppState) {
  return snapshotPayload({
    version: 1,
    startDate: state.startDate,
    settings: state.settings,
    rewards: state.rewards,
    progress: state.progress,
  });
}

/** 照片：读字节 → Blob → multipart。服务端会校验真实文件头。 */
async function uploadPhoto(op: Extract<Op, { kind: 'photo' }>) {
  const bytes = await readBytes(op.uri);
  if (!bytes) return; // 本地文件已不存在：静默跳过，错题元数据仍然入库
  const form = new FormData();
  form.append(
    'file',
    // expo-file-system 返回 Uint8Array<ArrayBufferLike>，Blob 只认 ArrayBuffer 版本。
    new Blob([bytes as unknown as BlobPart], { type: 'image/jpeg' }),
    'error.jpg',
  );
  const result = await api.uploadPhoto(op.errorId, form);
  await AsyncStorage.setItem(
    'xiaobu:photo-map:v1',
    JSON.stringify({ ...((await photoMap()) as Record<string, number>), [op.errorId]: result.fileId }),
  ).catch(() => undefined);
}

async function readBytes(uri: string): Promise<Uint8Array | null> {
  // 从云端恢复的错题本机没有图片文件，没有可上传的字节。
  if (!uri) return null;
  try {
    return await new File(uri).bytes();
  } catch {
    return null;
  }
}

export async function photoMap(): Promise<Record<string, number>> {
  try {
    const raw = await AsyncStorage.getItem('xiaobu:photo-map:v1');
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------- 首次上云

/**
 * 冷启动策略：云端为空则把本机整包补传；云端已有数据则以云端为准覆盖本机，
 * 并先留一份本地备份键，避免手滑登录后被空数据盖掉错题本。
 */
async function bootstrap() {
  const remote = await api.snapshot();
  await setCachedEtag(remote.etag);
  const data = remote.data as RemoteSnapshot;
  const empty =
    (data?.taskDone?.length ?? 0) === 0 &&
    (data?.sessions?.length ?? 0) === 0 &&
    (data?.errors?.length ?? 0) === 0;

  if (empty) return pushEverything();

  await AsyncStorage.setItem('xiaobu:backup:v1', JSON.stringify(localSnapshotSource() ?? null)).catch(
    () => undefined,
  );
  const merged = mergeRemote(data ?? {}, localSnapshotSource());
  if (merged) saveLocalState(merged);
  if (Array.isArray(data?.errors)) saveLocalErrors(data.errors);
  return undefined;
}

/** 把本机现有的打卡、练习、错题、兑换、全勤全部补传一遍。 */
async function pushEverything() {
  const state = localSnapshotSource();
  const errors = localErrors();
  if (state) {
    for (const date of state.bonusDates) await enqueue({ kind: 'day', date });
    await enqueue({ kind: 'snapshot' });
    if (state.sessions.length > 0) await enqueue({ kind: 'sessions', items: state.sessions });
    for (const redemption of state.redemptions) {
      await enqueue({
        kind: 'redeem',
        payload: {
          id: redemption.id,
          rewardName: redemption.rewardName,
          cost: redemption.cost,
          date: redemption.date,
        },
      });
    }
  }
  for (const error of errors) {
    await enqueueFromError(error);
  }
  return undefined;
}

export async function enqueueFromError(error: ErrorItem) {
  if (error.kind === 'question') {
    await enqueue({
      kind: 'errorCreate',
      id: error.id,
      payload: {
        id: error.id,
        kind: 'question',
        subject: error.subject,
        unit: error.unit,
        sourceLabel: error.sourceLabel,
        cause: error.cause,
        note: error.note ?? null,
        createdAt: error.createdAt,
        questionKind: error.questionKind,
        prompt: error.prompt,
        options: error.options,
        answerIndex: error.answerIndex,
        acceptable: error.acceptable,
        explanation: error.explanation,
        context: error.context,
        audioScript: error.audioScript,
        skill: error.skill,
      },
    });
  } else {
    await enqueue({
      kind: 'errorCreate',
      id: error.id,
      payload: {
        id: error.id,
        kind: 'photo',
        subject: error.subject,
        unit: error.unit,
        sourceLabel: error.sourceLabel,
        cause: error.cause,
        note: error.note ?? null,
        createdAt: error.createdAt,
      },
    });
    await enqueue({ kind: 'photo', errorId: error.id, uri: error.imageUri ?? '' });
  }
  // 用一条合成复习把已有的连对/掌握状态带到云端（幂等键固定，不会二次发分）。
  if (error.reviewCount > 0) {
    await enqueue({
      kind: 'review',
      errorId: error.id,
      payload: {
        id: `boot-${error.id}`,
        correct: true,
        reviewCount: error.reviewCount,
        correctStreak: error.correctStreak,
        mastered: error.mastered,
        reviewedAt: error.lastReviewedAt ?? error.updatedAt,
      },
    });
  }
}

// ---------------------------------------------------------------- 统计缓存

export async function refreshStats() {
  if (!isConfigured()) return null;
  const [stats, badges] = await Promise.all([api.stats(366), api.badges()]);
  const payload = { stats, badges, at: Date.now() };
  await AsyncStorage.setItem(STATS_KEY, JSON.stringify(payload)).catch(() => undefined);
  applyServerPoints(Number((stats as { points?: number }).points));
  // 必须回推给界面：后台自动同步刷新了缓存，但 React 状态若不同步，
  // 家长页会继续显示上一次登录时的旧数字（实测踩过：库里 streak=1，界面仍是 0）。
  for (const listener of statsListeners) listener(payload);
  return payload;
}

const statsListeners = new Set<(payload: { stats: unknown; badges: unknown[]; at: number }) => void>();

export function onStatsUpdate(
  listener: (payload: { stats: unknown; badges: unknown[]; at: number }) => void,
) {
  statsListeners.add(listener);
  return () => {
    statsListeners.delete(listener);
  };
}

export async function cachedStats(): Promise<{
  stats: Record<string, unknown>;
  badges: { id: string; label: string; icon: string; hint: string; earned: boolean }[];
  at: number;
} | null> {
  try {
    const raw = await AsyncStorage.getItem(STATS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function logoutSync() {
  if (timer) clearTimeout(timer);
  timer = null;
  await clearOutbox();
  await setCachedEtag(undefined);
  await AsyncStorage.removeItem(STATS_KEY).catch(() => undefined);
  publish({ phase: 'idle', message: null, lastSyncAt: null });
}

// ---------------------------------------------------------------- ETag

async function getCachedEtag(): Promise<string | undefined> {
  return (await AsyncStorage.getItem(ETAG_KEY)) ?? undefined;
}

async function setCachedEtag(etag: string | undefined) {
  if (!etag) await AsyncStorage.removeItem(ETAG_KEY).catch(() => undefined);
  else await AsyncStorage.setItem(ETAG_KEY, etag).catch(() => undefined);
}

// ---------------------------------------------------------------- 本地状态桥

/**
 * store 在启动同步层时注入读写口，避免这里反向依赖 React 上下文。
 */
interface LocalBridge {
  getState: () => AppState | null;
  getErrors: () => ErrorItem[];
  saveState: (next: AppState) => void;
  saveErrors: (next: ErrorItem[]) => void;
  setPoints: (points: number) => void;
}

let bridge: LocalBridge | null = null;

export function bindLocalState(local: LocalBridge) {
  bridge = local;
}

function localSnapshotSource() {
  return bridge?.getState() ?? null;
}

function localErrors() {
  return bridge?.getErrors() ?? [];
}

function saveLocalState(next: AppState) {
  bridge?.saveState(next);
}

function saveLocalErrors(next: ErrorItem[]) {
  bridge?.saveErrors(next);
}

function applyServerPoints(points: number) {
  if (!Number.isFinite(points)) return;
  bridge?.setPoints(points);
}

/** GET /snapshot 的载荷。sessions / errors 只读，写入走各自接口。 */
interface RemoteSnapshot {
  version?: number;
  revision?: string | number;
  points?: number;
  startDate?: string | null;
  settings?: AppState['settings'];
  rewards?: AppState['rewards'];
  redemptions?: AppState['redemptions'];
  bonusDates?: string[];
  taskDone?: { date: string; taskKey: string; completedAt: string }[];
  sessions?: Session[];
  errors?: ErrorItem[];
}
/**
 * 冷启动以云端为准：把远端 taskDone 还原成 progress 嵌套结构，
 * sessions / errors 直接采用云端结果（本机已先备份到 xiaobu:backup:v1）。
 */
function mergeRemote(data: RemoteSnapshot, local: AppState | null): AppState | null {
  if (!local) return null;
  const progress: Record<string, Record<string, boolean>> = {};
  for (const item of data.taskDone ?? []) {
    progress[item.date] = { ...(progress[item.date] ?? {}), [item.taskKey]: true };
  }
  return {
    ...local,
    progress,
    startDate: data.startDate ?? local.startDate,
    settings: { ...local.settings, ...(data.settings ?? {}) },
    rewards: data.rewards ?? local.rewards,
    redemptions: data.redemptions ?? local.redemptions,
    bonusDates: data.bonusDates ?? local.bonusDates,
    points: Number.isFinite(data.points) ? Number(data.points) : local.points,
    sessions: data.sessions ?? local.sessions,
  };
}

export { errorCreatePayload, ETAG_KEY, STATS_KEY };
