export type Subject = 'chinese' | 'english' | 'math';
export type DaySubject = Subject | 'review';
export type Skill = 'reading' | 'writing' | 'listening' | 'speaking' | 'review' | 'quiz';
export type QuestionKind = 'choice' | 'fill' | 'short';
export type ErrorSkill = 'reading' | 'listening' | 'practice';

// ------------------------------------------------------------------ 云端题库
//
// 这一组类型描述的是 study-pad-server 题库/抽卷接口的数据形状。
// 刻意与上面的 FlowQuestion 分开：FlowQuestion 是「设备内置题」的模型
// （单值 answerIndex、options 是字符串数组、判分在端上），
// 云端题有 5 种题型、答案是结构化 JSON、判分在服务端，两者不能互相顶替。
// 数学是第一个用这套模型的学科，后续学科直接复用（course 参数化）。

export type PaperQuestionType = 'single' | 'multi' | 'judge' | 'fill' | 'essay';

export interface PaperOption {
  key: string;
  text: string;
}

/** 答题视图里的题目：服务端已剥掉 answer / answerRaw / explanation / audioScript。 */
export interface PaperQuestionView {
  code: string;
  type: PaperQuestionType;
  stem: string;
  options: PaperOption[] | null;
  material: string | null;
  unit: string;
  knowledge: string;
  sortOrder: number;
}

export interface PaperMeta {
  code: string;
  course: string;
  grade: number;
  volume: number;
  unit: string;
  questionCount: number;
  status: string;
  drawnDate: string;
}

/** 题库答案的四种形态（essay 恒为 null）。 */
export interface StoredAnswer {
  letters?: string[];
  correct?: boolean;
  blanks?: string[];
}

/** 孩子对一道题的作答草稿，也是提交载荷的来源。 */
export interface PaperAnswerDraft {
  letters?: string[];
  correct?: boolean;
  text?: string;
  /** 主观题 / 无标准答案题的自评：true = 答到了要点。 */
  selfPassed?: boolean;
}

/** 交卷后服务端回传的逐题结果——此刻答案才第一次进入设备。 */
export interface PaperResult {
  code: string;
  type: PaperQuestionType;
  given: PaperAnswerDraft | null;
  self: boolean | null;
  gradable: boolean;
  correct: boolean;
  answer: StoredAnswer | null;
  answerRaw: string | null;
  explanation: string | null;
}

export interface PaperGrade {
  submissionId: string;
  reused: boolean;
  correct: number;
  total: number;
  skipped: number;
  gradedDate: string;
  results: PaperResult[];
}

/** 本机留存的一张卷：题面 + 作答草稿 + 判分结果（Q27：只留最近 14 天）。 */
export interface StoredPaper {
  paper: PaperMeta;
  questions: PaperQuestionView[];
  answers: Record<string, PaperAnswerDraft>;
  grade: PaperGrade | null;
  /** 已交卷但结果还没回来（离线重放中）。 */
  submittedAt: number | null;
  /**
   * 交卷时用过的提交号。重放必须复用同一个，服务端才认得出是同一份成绩；
   * 万一换了新的也无妨——一张卷只存一份成绩，后到的会被原样退回。
   */
  submitting?: { submissionId: string; at: number } | null;
  updatedAt: string;
}

/** 服务端账号上的教材作用域，抽卷的 (course, grade, volume) 由它决定。 */
export interface CloudScope {
  grade: number;
  volume: number;
}

export interface ReadingPart {
  heading?: string;
  lines: string[];
}

export interface ReadingQuestion {
  id: string;
  kind: QuestionKind;
  prompt: string;
  options?: string[];
  answerIndex?: number;
  acceptable?: string[];
  reference?: string;
  explanation: string;
  context?: string;
  skillLabel?: string;
}

export interface ReadingText {
  id: string;
  title: string;
  subtitle: string;
  author?: string;
  pageLabel: string;
  tag: string;
  tip: string;
  minutes: number;
  parts: ReadingPart[];
  questions: ReadingQuestion[];
}

export interface WritingStep {
  title: string;
  detail: string;
}

export interface WritingTask {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  prompt: string;
  goals: string[];
  steps: WritingStep[];
  outline: { label: string; text: string }[];
  frames: string[];
  checklist: string[];
  parentChecklist: string[];
  sampleNote?: string;
}

export interface MicroTask {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  prompt: string;
  steps: string[];
  example?: string;
  checklist: string[];
}

export interface ListeningItem {
  id: string;
  script?: string;
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface ListeningSet {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  instruction: string;
  script?: string;
  scriptLabel?: string;
  tip?: string;
  items: ListeningItem[];
}

export interface SpeakingLine {
  text: string;
  note?: string;
}

export interface SpeakingTask {
  id: string;
  title: string;
  subtitle: string;
  minutes: number;
  instruction: string;
  lines: SpeakingLine[];
  recordHint: string;
  checklist: string[];
  parentTip?: string;
}

export interface QuizQuestion {
  id: string;
  subject: Subject;
  skill: 'reading' | 'listening';
  prompt: string;
  context?: string;
  audioScript?: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  sourceLabel: string;
}

export type TaskTarget =
  | { type: 'reading'; id: string }
  | { type: 'readingDeep'; ids: string[] }
  | { type: 'listening'; id: string }
  | { type: 'speaking'; id: string }
  | { type: 'writing'; id: string }
  | { type: 'micro'; id: string }
  | { type: 'weeklyReview'; id: string }
  | { type: 'errors' };

export interface PlanTask {
  key: string;
  title: string;
  subject: DaySubject;
  skill: Skill;
  minutes: number;
  icon: string;
  target: TaskTarget;
}

export interface Session {
  id: string;
  date: string;
  contentId: string;
  title: string;
  subject: Subject | 'mixed';
  skill: Skill;
  correct?: number;
  total?: number;
  shortTotal?: number;
  shortPassed?: number;
  createdAt: number;
}

export interface Reward {
  id: string;
  name: string;
  cost: number;
  custom?: boolean;
}

export interface Redemption {
  id: string;
  rewardName: string;
  cost: number;
  date: string;
  createdAt: number;
}

export interface AppSettings {
  autoCollectErrors: boolean;
  ttsSlow: boolean;
}

export interface AppState {
  version: 1;
  progress: Record<string, Record<string, boolean>>;
  sessions: Session[];
  points: number;
  bonusDates: string[];
  rewards: Reward[];
  redemptions: Redemption[];
  settings: AppSettings;
  startDate: string;
}

export type ErrorCause = '不会' | '审题错' | '粗心' | '没做完' | '待分析';

export interface ErrorBase {
  id: string;
  subject: Subject;
  unit: string;
  cause: ErrorCause;
  sourceLabel: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
  reviewCount: number;
  correctStreak: number;
  mastered: boolean;
  lastReviewedAt?: string;
}

export interface PhotoError extends ErrorBase {
  kind: 'photo';
  /** 本机文件路径；从云端恢复的错题可能没有本机文件。 */
  imageUri?: string;
  /** 云端文件 id 与是否存在云端照片（换设备恢复后本机 imageUri 会失效）。 */
  fileId?: number;
  hasPhoto?: boolean;
}

export interface QuestionError extends ErrorBase {
  kind: 'question';
  questionKind: 'choice' | 'fill';
  prompt: string;
  options?: string[];
  answerIndex?: number;
  acceptable?: string[];
  explanation: string;
  context?: string;
  audioScript?: string;
  /** practice = 云端题库练习题（数学），既不是阅读也不是听力。 */
  skill: ErrorSkill;
  /** 云端题库的业务编号（math_4_1_0001）；内置题为空。 */
  questionCode?: string;
}

export type ErrorItem = PhotoError | QuestionError;

export interface FlowQuestion {
  id: string;
  kind: QuestionKind;
  prompt: string;
  options?: string[];
  answerIndex?: number;
  acceptable?: string[];
  reference?: string;
  explanation: string;
  context?: string;
  audioScript?: string;
  subject: Subject;
  skill: 'reading' | 'listening';
  sourceLabel: string;
  unit: string;
}

export interface FlowResult {
  autoCorrect: number;
  autoTotal: number;
  shortTotal: number;
  shortPassed: number;
}

export type Tab = 'home' | 'math' | 'chinese' | 'english' | 'errors' | 'parent';

export type Screen =
  | { type: 'reading'; id: string }
  | { type: 'listening'; id: string }
  | { type: 'speaking'; id: string }
  | { type: 'writing'; id: string }
  | { type: 'micro'; id: string }
  | { type: 'deepReading' }
  | { type: 'weeklyQuiz' }
  /** 云端题库的一张卷（code 形如 math_4_1_p1）。 */
  | { type: 'paper'; code: string }
  | { type: 'errorReview'; mode: 'single'; errorId: string }
  | { type: 'errorReview'; mode: 'daily'; taskKey: string; taskMinutes: number }
  | { type: 'addPhoto' };

export interface PhotoDraft {
  uri: string;
  subject: Subject;
  cause: ErrorCause;
  sourceLabel: string;
  note: string;
}
