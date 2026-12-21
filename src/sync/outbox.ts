import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ErrorCause, FlowQuestion, Reward, Session } from '../types';

/**
 * 待同步队列（outbox）。
 *
 * 原则：本地写永远先成功、永不 await 网络；这里只记录"哪些操作还没送到云端"。
 * 每条操作都带服务端可用的幂等键，所以整条队列可以按顺序重放，
 * 断网、杀进程、重复触发都不会让积分或记录翻倍。
 */

const OUTBOX_KEY = 'xiaobu:outbox:v1';
const MAX_QUEUE = 500;

export type Op =
  /** 低频整包（settings / startDate / rewards / taskDone），可安全合并成一条 */
  | { kind: 'snapshot' }
  /** 练习记录批量追加，按 id 去重合并 */
  | { kind: 'sessions'; items: Session[] }
  /** 当日全勤 +20，按 date 去重 */
  | { kind: 'day'; date: string }
  | { kind: 'errorCreate'; id: string; payload: ErrorCreatePayload }
  | { kind: 'errorPatch'; id: string; patch: { cause?: ErrorCause; note?: string | null } }
  | { kind: 'errorDelete'; id: string }
  | { kind: 'review'; errorId: string; payload: ReviewPayload }
  | { kind: 'photo'; errorId: string; uri: string }
  | { kind: 'redeem'; payload: RedeemPayload }
  /** 首次登录：把本机已有的明细整包补传 */
  | { kind: 'bootstrap' };

export interface ErrorCreatePayload {
  id: string;
  kind: 'photo' | 'question';
  subject: 'chinese' | 'english';
  unit: string;
  sourceLabel: string;
  cause?: ErrorCause;
  note?: string | null;
  createdAt?: string;
  questionKind?: 'choice' | 'fill';
  prompt?: string;
  options?: string[];
  answerIndex?: number;
  acceptable?: string[];
  explanation?: string;
  context?: string;
  audioScript?: string;
  skill?: 'reading' | 'listening';
}

export interface ReviewPayload {
  /** 客户端生成的幂等键，服务端靠它保证同一次重做只发一次分。 */
  id: string;
  correct: boolean;
  reviewCount: number;
  correctStreak: number;
  mastered: boolean;
  reviewedAt: string;
}

export interface RedeemPayload {
  id: string;
  rewardName: string;
  cost: number;
  date: string;
}

let queue: Op[] = [];
let hydrated = false;
const listeners = new Set<() => void>();

export async function loadOutbox(): Promise<void> {
  if (hydrated) return;
  try {
    const raw = await AsyncStorage.getItem(OUTBOX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) queue = parsed as Op[];
    }
  } catch {
    queue = [];
  }
  hydrated = true;
  emit();
}

async function save() {
  await AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(queue)).catch(() => undefined);
  emit();
}

function emit() {
  for (const listener of listeners) listener();
}

export function onOutboxChange(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function pendingOps(): Op[] {
  return queue;
}

export function pendingCount(): number {
  return queue.length;
}

export async function clearOutbox() {
  queue = [];
  await save();
}

export async function dropOutboxFront() {
  queue = queue.slice(1);
  await save();
}

/** 入队，并按各操作的幂等语义做合并，避免队列无限增长。 */
export async function enqueue(op: Op) {
  const next = merge(queue, op);
  // 只保留最近的 MAX_QUEUE 条；snapshot 属于可重算的整包，优先丢弃。
  while (next.length > MAX_QUEUE) {
    const index = next.findIndex((item) => item.kind === 'snapshot');
    next.splice(index >= 0 ? index : 0, 1);
  }
  queue = next;
  await save();
}

export function merge(list: Op[], op: Op): Op[] {
  const result = list.slice();

  if (op.kind === 'snapshot') {
    // 整包快照只需保留最新一条，位置放到队尾即可。
    const at = result.findIndex((item) => item.kind === 'snapshot');
    if (at >= 0) result.splice(at, 1);
    result.push(op);
    return result;
  }

  if (op.kind === 'day') {
    if (result.some((item) => item.kind === 'day' && item.date === op.date)) return result;
    result.push(op);
    return result;
  }

  if (op.kind === 'sessions') {
    const at = result.findIndex((item) => item.kind === 'sessions');
    if (at >= 0) {
      const existing = result[at] as Extract<Op, { kind: 'sessions' }>;
      const seen = new Set(existing.items.map((item) => item.id));
      existing.items = [
        ...existing.items,
        ...op.items.filter((item) => (seen.has(item.id) ? false : seen.add(item.id) !== undefined)),
      ];
      return result;
    }
    result.push(op);
    return result;
  }

  if (op.kind === 'photo') {
    // 同一道错题只传最后一张图。
    for (let i = result.length - 1; i >= 0; i -= 1) {
      const item = result[i];
      if (item.kind === 'photo' && item.errorId === op.errorId) result.splice(i, 1);
    }
    result.push(op);
    return result;
  }

  if (op.kind === 'errorDelete') {
    // 先删后建没有意义：丢掉同一 id 更早的建/改/图/重做操作。
    const kept = result.filter(
      (item) =>
        !(
          ('id' in item && item.id === op.id) ||
          ('errorId' in item && item.errorId === op.id)
        ),
    );
    kept.push(op);
    return kept;
  }

  if (op.kind === 'errorCreate') {
    const at = result.findIndex((item) => item.kind === 'errorCreate' && item.id === op.id);
    if (at >= 0) {
      result[at] = op;
      return result;
    }
    result.push(op);
    return result;
  }

  if (op.kind === 'errorPatch') {
    // 队列里已有同 id 的建操作时，把补丁并进载荷，省一次往返。
    const createIndex = result.findIndex(
      (item) => item.kind === 'errorCreate' && item.id === op.id,
    );
    if (createIndex >= 0) {
      const create = result[createIndex] as Extract<Op, { kind: 'errorCreate' }>;
      create.payload = { ...create.payload, ...op.patch };
      return result;
    }
    const lastPatch = result.findLastIndex(
      (item) => item.kind === 'errorPatch' && item.id === op.id,
    );
    if (lastPatch >= 0) {
      const existing = result[lastPatch] as Extract<Op, { kind: 'errorPatch' }>;
      existing.patch = { ...existing.patch, ...op.patch };
      return result;
    }
    result.push(op);
    return result;
  }

  if (op.kind === 'review') {
    if (result.some((item) => item.kind === 'review' && item.payload.id === op.payload.id)) {
      return result;
    }
    result.push(op);
    return result;
  }

  if (op.kind === 'redeem') {
    if (result.some((item) => item.kind === 'redeem' && item.payload.id === op.payload.id)) {
      return result;
    }
    result.push(op);
    return result;
  }

  if (op.kind === 'bootstrap') {
    if (!result.some((item) => item.kind === 'bootstrap')) result.unshift(op);
    return result;
  }

  return result;
}

// ---------------------------------------------------------------- 载荷构造

export function errorCreatePayload(
  question: FlowQuestion,
  opts: { cause?: ErrorCause; createdAt?: string } = {},
): ErrorCreatePayload {
  return {
    id: `q:${question.id}`,
    kind: 'question',
    subject: question.subject,
    unit: question.unit,
    sourceLabel: question.sourceLabel,
    cause: opts.cause ?? '待分析',
    createdAt: opts.createdAt,
    questionKind: question.kind === 'choice' ? 'choice' : 'fill',
    prompt: question.prompt,
    options: question.options,
    answerIndex: question.answerIndex,
    acceptable: question.acceptable,
    explanation: question.explanation,
    context: question.context,
    audioScript: question.audioScript,
    skill: question.skill,
  };
}

export function snapshotPayload(input: {
  version: 1;
  startDate: string | null;
  settings: { autoCollectErrors: boolean; ttsSlow: boolean };
  rewards: Reward[];
  progress: Record<string, Record<string, boolean>>;
}) {
  const taskDone: { date: string; taskKey: string; completedAt: string }[] = [];
  for (const [date, tasks] of Object.entries(input.progress)) {
    for (const [taskKey, done] of Object.entries(tasks)) {
      if (!done) continue;
      taskDone.push({ date, taskKey, completedAt: `${date}T12:00:00.000Z` });
    }
  }
  return {
    version: 1 as const,
    startDate: input.startDate,
    settings: input.settings,
    rewards: input.rewards.map((reward) => ({
      id: reward.id,
      name: reward.name,
      cost: reward.cost,
      custom: Boolean(reward.custom),
    })),
    taskDone,
  };
}
