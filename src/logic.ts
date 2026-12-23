import {
  EXAM_DATE,
  englishListening,
  findListening,
  findReading,
  findSpeaking,
  weeklyQuiz,
} from './content';
import type {
  AppState,
  ErrorItem,
  FlowQuestion,
  PlanTask,
  QuestionError,
  ReadingText,
  Session,
  Skill,
  Subject,
  TaskTarget,
} from './types';

export const UNIT = 'Unit 1';

const CHINESE_READING = { type: 'reading', id: 'read:guanchao' } as const;
const CHINESE_MICRO_1 = { type: 'micro', id: 'micro:1' } as const;

export const WEEK_PLANS: Record<number, PlanTask[]> = {
  1: [
    {
      key: 'mon-read-guanchao',
      title: '语文阅读 · 观潮',
      subject: 'chinese',
      skill: 'reading',
      minutes: 12,
      icon: 'book-outline',
      target: CHINESE_READING,
    },
    {
      key: 'mon-listen-school',
      title: '英语听力 · School places',
      subject: 'english',
      skill: 'listening',
      minutes: 12,
      icon: 'headset-outline',
      target: { type: 'listening', id: 'listen:school-places' },
    },
    {
      key: 'mon-errors',
      title: '旧错题重做',
      subject: 'review',
      skill: 'review',
      minutes: 6,
      icon: 'refresh-outline',
      target: { type: 'errors' },
    },
  ],
  2: [
    {
      key: 'tue-micro-1',
      title: '语文微写作 · 写一个画面',
      subject: 'chinese',
      skill: 'writing',
      minutes: 12,
      icon: 'pencil-outline',
      target: CHINESE_MICRO_1,
    },
    {
      key: 'tue-speak-repeat',
      title: '英语口语 · 跟读学校场所',
      subject: 'english',
      skill: 'speaking',
      minutes: 12,
      icon: 'mic-outline',
      target: { type: 'speaking', id: 'speak:repeat' },
    },
    {
      key: 'tue-errors',
      title: '旧错题重做',
      subject: 'review',
      skill: 'review',
      minutes: 6,
      icon: 'refresh-outline',
      target: { type: 'errors' },
    },
  ],
  3: [
    {
      key: 'wed-read-fanxing',
      title: '语文阅读 · 繁星',
      subject: 'chinese',
      skill: 'reading',
      minutes: 12,
      icon: 'book-outline',
      target: { type: 'reading', id: 'read:fanxing' },
    },
    {
      key: 'wed-listen-tour',
      title: '英语听力 · Welcome to our school',
      subject: 'english',
      skill: 'listening',
      minutes: 12,
      icon: 'headset-outline',
      target: { type: 'listening', id: 'listen:school-tour' },
    },
    {
      key: 'wed-errors',
      title: '旧错题重做',
      subject: 'review',
      skill: 'review',
      minutes: 6,
      icon: 'refresh-outline',
      target: { type: 'errors' },
    },
  ],
  4: [
    {
      key: 'thu-micro-2',
      title: '语文微写作 · 推荐理由三条',
      subject: 'chinese',
      skill: 'writing',
      minutes: 12,
      icon: 'pencil-outline',
      target: { type: 'micro', id: 'micro:2' },
    },
    {
      key: 'thu-speak-mini',
      title: '英语口语 · 小演讲',
      subject: 'english',
      skill: 'speaking',
      minutes: 12,
      icon: 'mic-outline',
      target: { type: 'speaking', id: 'speak:mini' },
    },
    {
      key: 'thu-errors',
      title: '旧错题重做',
      subject: 'review',
      skill: 'review',
      minutes: 6,
      icon: 'refresh-outline',
      target: { type: 'errors' },
    },
  ],
  5: [
    {
      key: 'fri-quiz',
      title: '本周小测',
      subject: 'review',
      skill: 'quiz',
      minutes: 24,
      icon: 'trophy-outline',
      target: { type: 'weeklyReview', id: 'quiz:week1' },
    },
    {
      key: 'fri-errors',
      title: '本周错题重做',
      subject: 'review',
      skill: 'review',
      minutes: 6,
      icon: 'refresh-outline',
      target: { type: 'errors' },
    },
  ],
  6: [
    {
      key: 'sat-read-deep',
      title: '阅读深练 · 现代诗 + 老街',
      subject: 'chinese',
      skill: 'reading',
      minutes: 50,
      icon: 'library-outline',
      target: { type: 'readingDeep', ids: ['read:poems', 'read:laojie'] },
    },
    {
      key: 'sat-writing',
      title: '习作 · 推荐一个好地方',
      subject: 'chinese',
      skill: 'writing',
      minutes: 50,
      icon: 'create-outline',
      target: { type: 'writing', id: 'write:unit1' },
    },
    {
      key: 'sat-errors',
      title: '错题整理与重做',
      subject: 'review',
      skill: 'review',
      minutes: 50,
      icon: 'refresh-outline',
      target: { type: 'errors' },
    },
  ],
  0: [
    {
      key: 'sun-listen-open',
      title: '听力深练 · School Open Day',
      subject: 'english',
      skill: 'listening',
      minutes: 50,
      icon: 'headset-outline',
      target: { type: 'listening', id: 'listen:open-day' },
    },
    {
      key: 'sun-speak-open',
      title: '口语深练 · School Open Day',
      subject: 'english',
      skill: 'speaking',
      minutes: 50,
      icon: 'mic-outline',
      target: { type: 'speaking', id: 'speak:open-day' },
    },
    {
      key: 'sun-errors',
      title: '错题整理与重做',
      subject: 'review',
      skill: 'review',
      minutes: 50,
      icon: 'refresh-outline',
      target: { type: 'errors' },
    },
  ],
};

export const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
export const WEEKDAY_LONG = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

export function dateKeyOf(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayKey(): string {
  return dateKeyOf(new Date());
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDaysToKey(key: string, delta: number): string {
  const date = parseDateKey(key);
  date.setDate(date.getDate() + delta);
  return dateKeyOf(date);
}

export function weekdayOfKey(key: string): number {
  return parseDateKey(key).getDay();
}

export function formatDateCN(key: string): string {
  const date = parseDateKey(key);
  return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAY_NAMES[date.getDay()]}`;
}

export function getTasksForDate(key: string): PlanTask[] {
  return WEEK_PLANS[weekdayOfKey(key)] ?? [];
}

export function getTargetContentIds(target: TaskTarget): string[] {
  switch (target.type) {
    case 'reading':
    case 'listening':
    case 'speaking':
    case 'writing':
    case 'micro':
    case 'weeklyReview':
      return [target.id];
    case 'readingDeep':
      return target.ids;
    case 'errors':
      return [];
  }
}

export function getTodayTasks(key = todayKey()): PlanTask[] {
  return getTasksForDate(key);
}

export function getErrorTask(key = todayKey()): PlanTask | undefined {
  return getTasksForDate(key).find((task) => task.target.type === 'errors');
}

export function getTaskByKey(key: string, date = todayKey()): PlanTask | undefined {
  return getTasksForDate(date).find((task) => task.key === key);
}

export function examCountdown(today = todayKey()): number {
  const now = parseDateKey(today);
  const exam = new Date(EXAM_DATE.getFullYear(), EXAM_DATE.getMonth(), EXAM_DATE.getDate(), 12);
  const diff = Math.ceil((exam.getTime() - now.getTime()) / 86400000);
  return Math.max(0, diff);
}

export function examLabel(today = todayKey()): string {
  const days = examCountdown(today);
  return days <= 0 ? '期末考试' : `距期末 ${days} 天`;
}

export function normalizeAnswer(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\s，。！？；：、“”‘’（）,.!?;:'"()\-—…]/g, '');
}

export function checkFill(input: string, acceptable: string[] = []): boolean {
  const normalized = normalizeAnswer(input);
  return acceptable.some((item) => normalizeAnswer(item) === normalized);
}

export function markTaskDone(state: AppState, date: string, taskKey: string): AppState {
  const tasks = getTasksForDate(date);
  const existing = state.progress[date] ?? {};
  if (existing[taskKey]) return state;

  const progress = { ...state.progress, [date]: { ...existing, [taskKey]: true } };
  let points = state.points + 10;
  let bonusDates = state.bonusDates;
  const allDone = tasks.length > 0 && tasks.every((task) => progress[date][task.key]);
  if (allDone && !bonusDates.includes(date)) {
    points += 20;
    bonusDates = [...bonusDates, date];
  }
  return { ...state, progress, points, bonusDates };
}

export function applySessionToState(state: AppState, session: Session): AppState {
  let next: AppState = { ...state, sessions: [...state.sessions, session] };
  const tasks = getTasksForDate(session.date);
  for (const task of tasks) {
    if (next.progress[session.date]?.[task.key]) continue;
    const required = getTargetContentIds(task.target);
    if (required.length === 0) continue;
    if (!required.includes(session.contentId)) continue;
    const done = required.every((id) =>
      next.sessions.some((item) => item.date === session.date && item.contentId === id),
    );
    if (done) next = markTaskDone(next, session.date, task.key);
  }
  return next;
}

export function completeDailyErrorTask(state: AppState, date: string, taskKey: string): AppState {
  return markTaskDone(state, date, taskKey);
}

export function sessionsOfDay(state: AppState, date: string): Session[] {
  return state.sessions.filter((session) => session.date === date);
}

export function hasDoneContentOnDate(state: AppState, date: string, contentId: string): boolean {
  return state.sessions.some((session) => session.date === date && session.contentId === contentId);
}

export function getStreak(state: AppState, today = todayKey()): number {
  const hasAny = (key: string) => {
    const tasks = state.progress[key];
    return Boolean(tasks && Object.values(tasks).some(Boolean));
  };
  let cursor = today;
  if (!hasAny(cursor)) cursor = addDaysToKey(cursor, -1);
  let count = 0;
  for (let i = 0; i < 365; i += 1) {
    if (!hasAny(cursor)) break;
    count += 1;
    cursor = addDaysToKey(cursor, -1);
  }
  return count;
}

export function weekStartKey(today = todayKey()): string {
  const date = parseDateKey(today);
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  return addDaysToKey(today, diff);
}

export interface Stats {
  weekStart: string;
  daysStudied: number;
  tasksDone: number;
  readingAccuracy: number | null;
  listeningAccuracy: number | null;
  quizAccuracy: number | null;
  readingCount: number;
  listeningCount: number;
  writingCount: number;
  speakingCount: number;
  errorsTotal: number;
  errorsMastered: number;
  errorsUnmastered: number;
  streak: number;
  points: number;
}

function sumAccuracy(sessions: Session[], filter: (session: Session) => boolean): { accuracy: number | null; count: number } {
  const filtered = sessions.filter((session) => filter(session) && (session.total ?? 0) > 0);
  if (filtered.length === 0) return { accuracy: null, count: 0 };
  const correct = filtered.reduce((sum, session) => sum + (session.correct ?? 0), 0);
  const total = filtered.reduce((sum, session) => sum + (session.total ?? 0), 0);
  return { accuracy: total > 0 ? Math.round((correct / total) * 100) : null, count: filtered.length };
}

export function getStats(state: AppState, errors: ErrorItem[], today = todayKey()): Stats {
  const start = weekStartKey(today);
  const weekSessions = state.sessions.filter((session) => session.date >= start && session.date <= today);
  const tasksDone = Object.keys(state.progress)
    .filter((date) => date >= start && date <= today)
    .reduce((sum, date) => sum + Object.values(state.progress[date]).filter(Boolean).length, 0);
  const daysStudied = Object.keys(state.progress)
    .filter((date) => date >= start && date <= today)
    .filter((date) => Object.values(state.progress[date]).some(Boolean)).length;

  const reading = sumAccuracy(
    weekSessions,
    (session) => session.skill === 'reading' && session.subject === 'chinese',
  );
  const listening = sumAccuracy(
    weekSessions,
    (session) => session.skill === 'listening' && session.subject === 'english',
  );
  const quiz = sumAccuracy(weekSessions, (session) => session.skill === 'quiz');

  return {
    weekStart: start,
    daysStudied,
    tasksDone,
    readingAccuracy: reading.accuracy,
    listeningAccuracy: listening.accuracy,
    quizAccuracy: quiz.accuracy,
    readingCount: weekSessions.filter((session) => session.skill === 'reading').length,
    listeningCount: weekSessions.filter((session) => session.skill === 'listening').length,
    writingCount: weekSessions.filter((session) => session.skill === 'writing').length,
    speakingCount: weekSessions.filter((session) => session.skill === 'speaking').length,
    errorsTotal: errors.length,
    errorsMastered: errors.filter((error) => error.mastered).length,
    errorsUnmastered: errors.filter((error) => !error.mastered).length,
    streak: getStreak(state, today),
    points: state.points,
  };
}

export interface Badge {
  id: string;
  label: string;
  icon: string;
  hint: string;
  earned: boolean;
}

export function getBadges(state: AppState, errors: ErrorItem[]): Badge[] {
  const completedAny = Object.values(state.progress).some((tasks) => Object.values(tasks).some(Boolean));
  const readingCount = state.sessions.filter((session) => session.skill === 'reading').length;
  const listeningCount = state.sessions.filter((session) => session.skill === 'listening').length;
  const speakingCount = state.sessions.filter((session) => session.skill === 'speaking').length;
  const mastered = errors.filter((error) => error.mastered).length;
  const streak = getStreak(state);
  return [
    {
      id: 'first',
      label: '第一次打卡',
      icon: 'flag-outline',
      hint: '完成今天的第一个任务',
      earned: completedAny,
    },
    {
      id: 'streak3',
      label: '连续 3 天',
      icon: 'flame-outline',
      hint: '连续 3 天打开学习',
      earned: streak >= 3,
    },
    {
      id: 'reader',
      label: '阅读小侦探',
      icon: 'search-outline',
      hint: '完成 3 次阅读',
      earned: readingCount >= 3,
    },
    {
      id: 'listener',
      label: '听力小耳朵',
      icon: 'ear-outline',
      hint: '完成 3 次听力',
      earned: listeningCount >= 3,
    },
    {
      id: 'speaker',
      label: '口语小主播',
      icon: 'mic-outline',
      hint: '完成 2 次口语',
      earned: speakingCount >= 2,
    },
    {
      id: 'master',
      label: '错题消灭者',
      icon: 'sparkles-outline',
      hint: '掌握 3 道错题',
      earned: mastered >= 3,
    },
  ];
}

export function readingQuestionsToFlow(text: ReadingText): FlowQuestion[] {
  return text.questions.map((question) => ({
    id: question.id,
    kind: question.kind,
    prompt: question.prompt,
    options: question.options,
    answerIndex: question.answerIndex,
    acceptable: question.acceptable,
    reference: question.reference,
    explanation: question.explanation,
    context: question.context,
    subject: 'chinese',
    skill: 'reading',
    sourceLabel: text.title,
    unit: UNIT,
  }));
}

export function listeningQuestionsToFlow(setId: string): FlowQuestion[] {
  const set = findListening(setId);
  if (!set) return [];
  return set.items.map((item) => ({
    id: item.id,
    kind: 'choice',
    prompt: item.prompt,
    options: item.options,
    answerIndex: item.answerIndex,
    explanation: item.explanation,
    audioScript: item.script ?? set.script,
    subject: 'english',
    skill: 'listening',
    sourceLabel: set.title,
    unit: UNIT,
  }));
}

export function weeklyQuizToFlow(): FlowQuestion[] {
  return weeklyQuiz.map((question) => ({
    id: question.id,
    kind: 'choice',
    prompt: question.prompt,
    options: question.options,
    answerIndex: question.answerIndex,
    explanation: question.explanation,
    context: question.context,
    audioScript: question.audioScript,
    subject: question.subject,
    skill: question.skill,
    sourceLabel: question.sourceLabel,
    unit: UNIT,
  }));
}

export function createQuestionError(question: FlowQuestion): QuestionError {
  const now = new Date().toISOString();
  return {
    id: `q:${question.id}`,
    kind: 'question',
    subject: question.subject,
    unit: question.unit,
    cause: '待分析',
    sourceLabel: question.sourceLabel,
    createdAt: now,
    updatedAt: now,
    reviewCount: 0,
    correctStreak: 0,
    mastered: false,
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

export interface FlowSessionInput {
  contentId: string;
  title: string;
  subject: Subject | 'mixed';
  skill: Skill;
  correct: number;
  total: number;
  shortTotal?: number;
  shortPassed?: number;
}

export function makeSession(input: FlowSessionInput, date = todayKey()): Session {
  return {
    id: `${input.contentId}-${Date.now()}`,
    date,
    contentId: input.contentId,
    title: input.title,
    subject: input.subject,
    skill: input.skill,
    correct: input.correct,
    total: input.total,
    shortTotal: input.shortTotal,
    shortPassed: input.shortPassed,
    createdAt: Date.now(),
  };
}

export function dailyErrorLimit(minutes: number): number {
  return minutes >= 30 ? 5 : 2;
}

export function dueErrorQueue(errors: ErrorItem[], limit?: number): ErrorItem[] {
  const queue = errors
    .filter((error) => !error.mastered)
    .sort((a, b) => (a.lastReviewedAt ?? a.createdAt).localeCompare(b.lastReviewedAt ?? b.createdAt));
  return typeof limit === 'number' ? queue.slice(0, limit) : queue;
}

export function isChineseReadingOwnedBy(id: string): boolean {
  return Boolean(findReading(id));
}

export function isListeningOwnedBy(id: string): boolean {
  return Boolean(findListening(id));
}

export function isSpeakingOwnedBy(id: string): boolean {
  return Boolean(findSpeaking(id));
}

export function subjectLabel(subject: Subject | 'review' | 'mixed'): string {
  if (subject === 'chinese') return '语文';
  if (subject === 'english') return '英语';
  if (subject === 'math') return '数学';
  if (subject === 'review') return '复习';
  return '综合';
}

export function skillLabel(skill: Skill): string {
  switch (skill) {
    case 'reading':
      return '阅读';
    case 'listening':
      return '听力';
    case 'speaking':
      return '口语';
    case 'writing':
      return '写作';
    case 'quiz':
      return '小测';
    default:
      return '错题';
  }
}

export function formatPercent(value: number | null): string {
  return value === null ? '还没有数据' : `${value}%`;
}
