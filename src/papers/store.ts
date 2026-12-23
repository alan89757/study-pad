import AsyncStorage from '@react-native-async-storage/async-storage';

import { todayKey } from '../logic';
import type { PaperMeta, StoredPaper } from '../types';

/**
 * 卷的本机缓存。
 *
 * 为什么要在 AsyncStorage 里留一份：服务端判分意味着「答完必须有网才出分」，
 * 但孩子拿到卷之后的作答过程不该被网络打断，已判分的卷也要能回看解析。
 * 所以抽到的卷（题面 + 作答草稿 + 判分结果）一律先落本机，
 * 换设备/重装后靠重新抽卷 + 交卷幂等找回，不指望这里。
 *
 * 保留窗口 14 天：够「今天没网、用最近一张练一次」，又有界可清理。
 */

const PAPER_KEY_PREFIX = 'xiaobu:paper:';
const INDEX_KEY = 'xiaobu:paper-index:v1';
const RETENTION_DAYS = 14;

export interface PaperScope {
  course: string;
  grade: number;
  volume: number;
}

export function scopeKey(scope: PaperScope): string {
  return `${scope.course}-${scope.grade}-${scope.volume}`;
}

/** 从卷本身反推作用域：缓存里的卷不一定还是账号当前册次。 */
export function scopeOfMeta(paper: PaperMeta): PaperScope {
  return { course: paper.course, grade: paper.grade, volume: paper.volume };
}

interface PaperIndex {
  /** 作用域 → 最近一次抽到的卷号 */
  latest: Record<string, string>;
  /** 已缓存的卷号，按落盘时间倒序 */
  codes: { code: string; at: number }[];
}

const EMPTY_INDEX: PaperIndex = { latest: {}, codes: [] };

async function readIndex(): Promise<PaperIndex> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    if (!raw) return EMPTY_INDEX;
    const parsed = JSON.parse(raw) as Partial<PaperIndex>;
    return {
      latest: parsed.latest ?? {},
      codes: Array.isArray(parsed.codes) ? parsed.codes : [],
    };
  } catch {
    return EMPTY_INDEX;
  }
}

async function writeIndex(index: PaperIndex) {
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index)).catch(
    () => undefined,
  );
}

export async function loadPaper(code: string): Promise<StoredPaper | null> {
  try {
    const raw = await AsyncStorage.getItem(PAPER_KEY_PREFIX + code);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPaper;
    return parsed?.paper?.code === code ? parsed : null;
  } catch {
    return null;
  }
}

export async function savePaper(paper: StoredPaper, scope?: PaperScope): Promise<void> {
  const now = Date.now();
  const next: StoredPaper = { ...paper, updatedAt: new Date(now).toISOString() };
  await AsyncStorage.setItem(PAPER_KEY_PREFIX + next.paper.code, JSON.stringify(next)).catch(
    () => undefined,
  );
  const index = await readIndex();
  index.codes = [
    { code: next.paper.code, at: now },
    ...index.codes.filter((item) => item.code !== next.paper.code),
  ];
  if (scope) index.latest[scopeKey(scope)] = next.paper.code;
  await prune(index);
  await writeIndex(index);
}

/** 超出保留窗口的卷连题面带结果一起删（里面可能有答案，不该长期留在设备上）。 */
async function prune(index: PaperIndex) {
  const limit = RETENTION_DAYS * 86400000;
  const expired = index.codes.filter((item) => now0() - item.at > limit);
  if (expired.length === 0) return;
  await AsyncStorage.multiRemove(expired.map((item) => PAPER_KEY_PREFIX + item.code)).catch(
    () => undefined,
  );
  index.codes = index.codes.filter((item) => now0() - item.at <= limit);
  for (const [key, code] of Object.entries(index.latest)) {
    if (!index.codes.some((item) => item.code === code)) delete index.latest[key];
  }
}

function now0(): number {
  return Date.now();
}

/** 当天已抽过的卷（严格匹配设备本地日，跨天就作废）。 */
export async function findTodayPaper(scope: PaperScope): Promise<StoredPaper | null> {
  const index = await readIndex();
  const code = index.latest[scopeKey(scope)];
  if (!code) return null;
  const paper = await loadPaper(code);
  if (!paper) return null;
  return paper.paper.drawnDate === todayKey() ? paper : null;
}

/** 最近一张缓存卷（可能是前几天的），离线兜底用；调用方必须显示它的日期。 */
export async function findLatestPaper(scope: PaperScope): Promise<StoredPaper | null> {
  const index = await readIndex();
  const code = index.latest[scopeKey(scope)];
  return code ? loadPaper(code) : null;
}

/** 按卷号取（路由只带 code 时用，例如从「今天」页跳回某张已缓存的卷）。 */
export async function findCachedByCode(code: string): Promise<StoredPaper | null> {
  return loadPaper(code);
}

/** 某作用域下已缓存且已判分的卷号，用于判断「今天这张卷是否已经交过」。 */
export async function gradedCodes(scope: PaperScope): Promise<string[]> {
  const index = await readIndex();
  const out: string[] = [];
  for (const item of index.codes) {
    const paper = await loadPaper(item.code);
    if (!paper?.grade) continue;
    if (
      paper.paper.course === scope.course &&
      paper.paper.grade === scope.grade &&
      paper.paper.volume === scope.volume
    )
      out.push(paper.paper.code);
  }
  return out;
}

export async function forgetPapers() {
  const index = await readIndex();
  await AsyncStorage.multiRemove(
    index.codes.map((item) => PAPER_KEY_PREFIX + item.code),
  ).catch(() => undefined);
  await AsyncStorage.removeItem(INDEX_KEY).catch(() => undefined);
}

/** 卷的显示名：数学 · 四年级上册 · 周长。后续学科复用同一套拼法。 */
export function paperTitle(paper: PaperMeta, courseLabel: string): string {
  const volume = paper.volume === 2 ? '下册' : '上册';
  const scope = `${paper.grade}年级${volume}`;
  return paper.unit
    ? `${courseLabel} · ${scope} · ${paper.unit}`
    : `${courseLabel} · ${scope}`;
}

export { INDEX_KEY, PAPER_KEY_PREFIX, RETENTION_DAYS };
