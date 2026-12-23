import AsyncStorage from '@react-native-async-storage/async-storage';

import { JUDGE_OPTIONS, indexOfLetter } from '../papers/logic';
import type {
  ErrorCause,
  FlowQuestion,
  PaperAnswerDraft,
  PaperQuestionView,
  PaperResult,
  Reward,
  Session,
  Subject,
} from '../types';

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
  /**
   * 云端题库交卷（数学）。整卷一次提交，服务端一张卷只存一份成绩，
   * 所以同一张卷在队列里只保留最后一次作答——孩子改完再交，要判的是最后那版。
   */
  | { kind: 'paperSubmit'; paperCode: string; payload: PaperSubmitPayload }
  /** 首次登录：把本机已有的明细整包补传 */
  | { kind: 'bootstrap' };

export interface PaperSubmitPayload {
  /** 客户端生成的提交号，服务端按 (卷, 提交号) 保证重放返回同一份成绩。 */
  submissionId: string;
  answers: {
    code: string;
    answer?: PaperAnswerDraft | null;
    self?: { passed: boolean } | null;
  }[];
}

export interface ErrorCreatePayload {
  id: string;
  kind: 'photo' | 'question';
  subject: Subject;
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
  skill?: 'reading' | 'listening' | 'practice';
  /** 云端题库的业务编号（math_4_1_0001）；内置题不上行该字段。 */
  questionCode?: string;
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

  if (op.kind === 'paperSubmit') {
    // 一张卷一份成绩：队列里同一张卷只留最后一次作答，位置放队尾。
    for (let i = result.length - 1; i >= 0; i -= 1) {
      const item = result[i];
      if (item.kind === 'paperSubmit' && item.paperCode === op.paperCode)
        result.splice(i, 1);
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

/**
 * 云端题库做错的一道题 → 错题本载荷。
 *
 * 判分在服务端，但交卷响应此刻已经把正确答案与解析送回来了，
 * 所以错题行照样带 answerIndex / acceptable 落库：错题本的重做、
 * 「连对 2 次算掌握」、`review:<id>` 幂等发分这条既有链路一行都不用改。
 * 答案此刻已不构成抄答案——孩子已经答完并看到了这道题的解析。
 *
 * 返回 null 的情况：多选题与「答案：略」的题。前者库里 answer_index 是单值，
 * 装了就是「永远做不对的错题」；后者没有可比对的答案。宁缺毋滥。
 */
export function paperErrorPayload(
  result: PaperResult,
  question: PaperQuestionView,
  meta: { subject: Subject; sourceLabel: string; unit?: string; createdAt?: string },
): ErrorCreatePayload | null {
  const base = {
    id: `q:${result.code}`,
    kind: 'question' as const,
    subject: meta.subject,
    unit: (meta.unit || question.unit || '').slice(0, 32),
    sourceLabel: meta.sourceLabel.slice(0, 80),
    cause: '待分析' as const,
    createdAt: meta.createdAt,
    questionCode: result.code,
    skill: 'practice' as const,
    prompt: question.stem.slice(0, 4000),
    // 服务端的 explanation 上限是 4000，而题库列是 TEXT（8000）——
    // 不截就会让这道错题整条 400，孩子看见的是"白做"。
    explanation: (result.explanation ?? '').slice(0, 4000),
  };
  if (result.type === 'fill') {
    const acceptable = (result.answer?.blanks ?? [])
      .map((item) => (item ?? '').trim().slice(0, 1000))
      .filter(Boolean)
      .slice(0, 20);
    if (acceptable.length === 0) return null;
    return { ...base, questionKind: 'fill', acceptable };
  }
  if (result.type === 'judge') {
    return {
      ...base,
      questionKind: 'choice',
      options: [...JUDGE_OPTIONS],
      answerIndex: result.answer?.correct ? 0 : 1,
    };
  }
  if (result.type === 'single') {
    const options = (question.options ?? [])
      .map((option) => option.text.slice(0, 1000))
      .slice(0, 10);
    const index = indexOfLetter(question, result.answer?.letters?.[0] ?? '');
    if (index < 0 || options.length < 2) return null;
    return { ...base, questionKind: 'choice', options, answerIndex: index };
  }
  return null;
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
