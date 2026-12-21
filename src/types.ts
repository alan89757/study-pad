export type Subject = 'chinese' | 'english';
export type DaySubject = Subject | 'review';
export type Skill = 'reading' | 'writing' | 'listening' | 'speaking' | 'review' | 'quiz';
export type QuestionKind = 'choice' | 'fill' | 'short';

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
  skill: 'reading' | 'listening';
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

export type Tab = 'home' | 'chinese' | 'english' | 'errors' | 'parent';

export type Screen =
  | { type: 'reading'; id: string }
  | { type: 'listening'; id: string }
  | { type: 'speaking'; id: string }
  | { type: 'writing'; id: string }
  | { type: 'micro'; id: string }
  | { type: 'deepReading' }
  | { type: 'weeklyQuiz' }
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
