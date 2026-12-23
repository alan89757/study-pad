import type {
  PaperAnswerDraft,
  PaperGrade,
  PaperMeta,
  PaperQuestionType,
  PaperQuestionView,
  PaperResult,
  StoredPaper,
  Subject,
} from '../types';

/**
 * 云端题库的作答模型（与学科无关：course 只是卷面上的一个字段）。
 *
 * 这里只做「题型 ↔ 界面 ↔ 提交载荷」的换算，不碰判分——判分在服务端
 * （src/question/domain.ts 的 gradeQuestion），本文件里任何函数都不许出现
 * 「这题对不对」的判断，否则就等于把口径抄进 APK 第二份。
 */

export const TYPE_LABELS: Record<PaperQuestionType, string> = {
  single: '单选',
  multi: '多选',
  judge: '判断',
  fill: '填空',
  essay: '解答',
};

/** 判断题不落选项，「对/错」由渲染端展开（DESIGN.md §12）。顺序即答案下标。 */
export const JUDGE_OPTIONS = ['√ 对', '× 错'] as const;
const JUDGE_TRUE_KEY = 'T';
const JUDGE_FALSE_KEY = 'F';

/** 渲染用的选项文本数组；非选择题返回空数组。 */
export function optionTexts(question: PaperQuestionView): string[] {
  if (question.type === 'judge') return [...JUDGE_OPTIONS];
  return (question.options ?? []).map((option) => option.text);
}

/** 渲染用的选项字母：判断题用 T/F，其余用题库给的 key。 */
export function optionKeys(question: PaperQuestionView): string[] {
  if (question.type === 'judge') return [JUDGE_TRUE_KEY, JUDGE_FALSE_KEY];
  return (question.options ?? []).map((option) => option.key);
}

/** 选项下标 → 提交用的字母（判断题的 0/1 不参与，它走 correct）。 */
export function letterAt(question: PaperQuestionView, index: number): string {
  return optionKeys(question)[index] ?? '';
}

/** 正确答案字母 → 选项下标（找不到返回 -1，交由调用方降级为自评）。 */
export function indexOfLetter(question: PaperQuestionView, letter: string): number {
  const wanted = (letter ?? '').trim().toUpperCase();
  return optionKeys(question).findIndex((key) => key === wanted);
}

export function isObjective(question: PaperQuestionView): boolean {
  return (
    question.type === 'single' ||
    question.type === 'multi' ||
    question.type === 'judge' ||
    question.type === 'fill'
  );
}

/** 一道题当前是否有可提交的作答（没写过的题也要提交，服务端按未答判错）。 */
export function hasDraft(draft: PaperAnswerDraft | undefined): boolean {
  if (!draft) return false;
  if (draft.letters && draft.letters.length > 0) return true;
  if (typeof draft.correct === 'boolean') return true;
  if (typeof draft.text === 'string' && draft.text.trim()) return true;
  return false;
}

/** 把整份草稿换算成交卷载荷。未作答的题也带上，让服务端留「没做」的痕迹。 */
export function buildSubmitAnswers(
  questions: PaperQuestionView[],
  drafts: Record<string, PaperAnswerDraft>,
): { code: string; answer?: PaperAnswerDraft | null; self?: { passed: boolean } | null }[] {
  return questions.map((question) => {
    const draft = drafts[question.code] ?? {};
    const payload: {
      code: string;
      answer?: PaperAnswerDraft | null;
      self?: { passed: boolean } | null;
    } = { code: question.code };
    if (question.type === 'single' || question.type === 'multi') {
      payload.answer = draft.letters?.length ? { letters: draft.letters } : null;
    } else if (question.type === 'judge') {
      payload.answer =
        typeof draft.correct === 'boolean' ? { correct: draft.correct } : null;
    } else if (question.type === 'fill') {
      payload.answer = draft.text?.trim() ? { text: draft.text.trim() } : null;
    } else {
      // 主观题没有可比对的答案，只来自评结果。
      payload.answer = null;
    }
    if (typeof draft.selfPassed === 'boolean')
      payload.self = { passed: draft.selfPassed };
    return payload;
  });
}

/** 提交号：一个 submissionId 只对应一份成绩，断网重放要复用同一个。 */
export function submissionIdFor(code: string): string {
  return `sub-${code}-${Date.now().toString(36)}`;
}

export interface PaperScoreSummary {
  correct: number;
  total: number;
  /** 没有标准答案的题数（主观题、「答案：略」），由孩子自评。 */
  shortTotal: number;
  shortPassed: number;
}

/**
 * 交卷结果换算成练习记录。
 * 自评口径：主观题 / 无答案题算 short_*，与语文周测的简答题同一套字段。
 */
export function summarizeGrade(
  grade: PaperGrade,
  drafts: Record<string, PaperAnswerDraft> = {},
): PaperScoreSummary {
  const autoCodes = new Set(
    grade.results.filter((item) => item.gradable).map((item) => item.code),
  );
  let shortTotal = 0;
  let shortPassed = 0;
  for (const result of grade.results) {
    if (autoCodes.has(result.code)) continue;
    const passed =
      typeof result.self === 'boolean'
        ? result.self
        : drafts[result.code]?.selfPassed;
    if (typeof passed !== 'boolean') continue;
    shortTotal += 1;
    if (passed) shortPassed += 1;
  }
  return {
    correct: grade.correct,
    total: grade.total,
    shortTotal,
    shortPassed,
  };
}

/** 需要收进错题本的题：自动判过且判错。「答案：略」与主观题不进（无法重做判分）。 */
export function wrongResults(grade: PaperGrade): PaperResult[] {
  return grade.results.filter((result) => result.gradable && !result.correct);
}

/** 结果页要的「答对 / 未答 / 答错」三态，避免把没做显示成错。 */
export function resultTone(result: PaperResult): 'right' | 'wrong' | 'self' | 'blank' {
  if (!result.gradable) return 'self';
  if (!result.given) return 'blank';
  return result.correct ? 'right' : 'wrong';
}

export function paperOf(stored: StoredPaper): PaperMeta {
  return stored.paper;
}

/**
 * 课程代码 → App 的 Subject。
 * 服务端 subjects 表可以扩充，落在三个已知值之外时返回 null，
 * 由调用方决定退回「综合」还是干脆不记，而不是静默把新课程写成数学。
 */
export function courseToSubject(course: string): Subject | null {
  return course === 'chinese' || course === 'english' || course === 'math'
    ? course
    : null;
}

/** 题型分布文案：「单选 2 · 判断 1 · 填空 1 · 解答 1」。 */
export function typeDistribution(questions: PaperQuestionView[]): string {
  const counts = new Map<PaperQuestionType, number>();
  for (const question of questions)
    counts.set(question.type, (counts.get(question.type) ?? 0) + 1);
  return (Object.keys(TYPE_LABELS) as PaperQuestionType[])
    .filter((type) => counts.get(type))
    .map((type) => `${TYPE_LABELS[type]} ${counts.get(type)}`)
    .join(' · ');
}
