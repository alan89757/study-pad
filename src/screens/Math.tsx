import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  Card,
  Divider,
  EmptyState,
  Icon,
  Page,
  Pill,
  PrimaryButton,
  ProgressBar,
  ScoreBanner,
  SecondaryButton,
  TopBar,
  type IconName,
} from '../ui';
import { colors } from '../theme';
import { formatDateCN } from '../logic';
import { useLearning } from '../store';
import {
  JUDGE_OPTIONS,
  TYPE_LABELS,
  hasDraft,
  optionTexts,
  resultTone,
  typeDistribution,
} from '../papers/logic';
import type {
  PaperAnswerDraft,
  PaperQuestionView,
  PaperResult,
  StoredPaper,
} from '../types';

/**
 * 数学：云端题库抽卷 → 整卷作答 → 服务端判分 → 结果页。
 *
 * 刻意不复用语文/英语那套「内置题 + 端上判分」的 QuestionFlow：
 * 两者的判分模型不同（一个在端上、一个在服务端），
 * 题型也不同（judge 要展开对/错、fill 是多空、essay 只能自评）。
 * 但组件都按 course 无关写，之后语文/英语改成同一流程时是接进来，不是再抄一份。
 */

const COURSE_LABEL = '数学';

export function MathScreen() {
  const {
    paper,
    paperStatus,
    paperMessage,
    paperBusy,
    caps,
    refreshPaper,
    setTab,
    openScreen,
    sync,
  } = useLearning();
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    // 进 tab 时抽一次；服务端同日幂等，反复进不会刷出新卷。
    void refreshPaper(false).finally(() => setBooted(true));
  }, []);

  const scopeText = `${caps.scope.grade} 年级${caps.scope.volume === 2 ? '下' : '上'}册`;
  const showLoading = !booted || (paperBusy && !paper);

  return (
    <Page withTabBar>
      <TopBar
        title={COURSE_LABEL}
        subtitle={`${scopeText} · 云端题库`}
        right={
          <Pressable
            onPress={() => void refreshPaper(false)}
            accessibilityRole="button"
            accessibilityLabel="重新取今天的卷子"
            style={({ pressed }) => [styles.refresh, pressed && styles.pressed]}
          >
            <Icon name="refresh-outline" size={20} color={colors.teal} />
          </Pressable>
        }
      />

      {paperStatus === 'needsLogin' ? (
        <EmptyState
          icon="cloud-upload-outline"
          title="数学练习的题库在云端"
          description="请家长在「家长 → 云端同步」登录一次，之后孩子不用管。"
          actionLabel="去家长页登录"
          onAction={() => setTab('parent')}
        />
      ) : null}

      {paperStatus === 'unsupported' ? (
        <EmptyState
          icon="help-circle-outline"
          title="当前服务端未开启数学题库"
          description="确认后端 subjects 表里有 math 且没有停用，再重新检测。"
          actionLabel="重新检测"
          onAction={() => void refreshPaper(false)}
        />
      ) : null}

      {paperStatus === 'offline' ? (
        <EmptyState
          icon="wifi-outline"
          title="今天还没有拿到卷子"
          description={
            paperMessage ??
            '这台平板现在连不上服务端，联网后再进来就好。'
          }
          actionLabel="重试"
          onAction={() => void refreshPaper(false)}
        />
      ) : null}

      {paperStatus === 'failed' ? (
        <EmptyState
          icon="alert-circle-outline"
          title="这张卷子暂时抽不出来"
          description={paperMessage ?? '服务端没有返回题目，请稍后再试。'}
          actionLabel="重试"
          onAction={() => void refreshPaper(false)}
        />
      ) : null}

      {(paperStatus === 'ready' || paperStatus === 'stale') && paper ? (
        <TodayCard
          stored={paper}
          stale={paperStatus === 'stale'}
          message={paperMessage}
          busy={paperBusy}
          onRetry={() => void refreshPaper(false)}
          onOpen={() => openScreen({ type: 'paper', code: paper.paper.code })}
        />
      ) : showLoading && paperStatus === 'idle' ? (
        <Card style={styles.center}>
          <ActivityIndicator color={colors.teal} />
          <Text style={styles.loadingText}>正在从云端取今天的卷子…</Text>
        </Card>
      ) : null}

      <Card style={{ marginTop: 14 }}>
        <Text style={styles.footerTitle}>这个页面怎么工作</Text>
        <Text style={styles.footerText}>
          每天一张卷，题目从云端题库里抽，最近 7 天不重复。做完点「交卷」，
          对错由服务端判，答案只在交卷之后才发下来；做错的题自动进错题本。
        </Text>
        <Divider />
        <Text style={styles.footerHint}>
          {sync.phase === 'running'
            ? '正在同步到云端…'
            : sync.pending > 0
              ? `有 ${sync.pending} 条待同步，联网后自动上传`
              : caps.checkedAt
                ? `题库已连接 · 上次核对 ${new Date(caps.checkedAt).toLocaleTimeString('zh-CN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : '还没有成功连接过云端'}
        </Text>
      </Card>
    </Page>
  );
}

function TodayCard({
  stored,
  stale,
  message,
  busy,
  onRetry,
  onOpen,
}: {
  stored: StoredPaper;
  stale: boolean;
  message: string | null;
  busy: boolean;
  onRetry: () => void;
  onOpen: () => void;
}) {
  const answered = stored.questions.filter((question) =>
    hasDraft(stored.answers[question.code]),
  ).length;
  const total = stored.questions.length;
  const done = Boolean(stored.grade);
  const waiting = Boolean(stored.submitting) && !done;

  return (
    <Card style={{ gap: 12 }}>
      <View style={styles.cardHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>今天的卷子</Text>
          <Text style={styles.cardSub}>
            共 {total} 题 · {typeDistribution(stored.questions) || '题目正在载入'}
          </Text>
        </View>
        <Pill
          label={
            done
              ? '已判分'
              : waiting
                ? '待出分'
                : answered > 0
                  ? `已做 ${answered}`
                  : '未开始'
          }
          tone={done ? 'green' : waiting ? 'yellow' : 'teal'}
          icon={
            done
              ? 'checkmark-circle'
              : waiting
                ? 'time-outline'
                : answered > 0
                  ? 'create-outline'
                  : 'pencil-outline'
          }
        />
      </View>

      {stale ? (
        <View style={styles.notice}>
          <Icon name="time-outline" size={16} color={colors.yellow} />
          <Text style={styles.noticeText}>
            {`这是 ${stored.paper.drawnDate ? formatDateCN(stored.paper.drawnDate) : '上次'}的卷子，今天的还没拿到`}
          </Text>
          <Pressable onPress={onRetry} accessibilityRole="button" style={styles.noticeAction}>
            <Text style={styles.noticeActionText}>{busy ? '获取中…' : '再试一次'}</Text>
          </Pressable>
        </View>
      ) : null}

      {waiting ? (
        <View style={styles.notice}>
          <Icon name="cloud-upload-outline" size={16} color={colors.blue} />
          <Text style={styles.noticeText}>{message ?? '已交卷，等待联网出分'}</Text>
        </View>
      ) : null}

      {done && stored.grade ? (
        <View style={styles.scoreRow}>
          <Text style={styles.scoreBig}>
            {stored.grade.correct}
            <Text style={styles.scoreTotal}> / {stored.grade.total}</Text>
          </Text>
          <Text style={styles.scoreLabel}>
            {stored.grade.total > 0
              ? `正确率 ${Math.round((stored.grade.correct / stored.grade.total) * 100)}%`
              : '本卷无可自动判分的题'}
            {stored.grade.skipped > 0 ? ` · ${stored.grade.skipped} 题自评` : ''}
          </Text>
        </View>
      ) : null}

      <PrimaryButton
        label={done ? '看结果与解析' : answered > 0 ? '继续做' : '开始做题'}
        icon={done ? 'eye-outline' : 'play-outline'}
        onPress={onOpen}
      />
      <Text style={styles.cardHint}>
        {done
          ? '这张卷已经判过，可以再练一遍，但不会再记一次成绩。'
          : '做完一整卷再交，中途退出不会丢。'}
      </Text>
    </Card>
  );
}

// ---------------------------------------------------------------------- 做题页

export function PaperScreen({ code }: { code: string }) {
  const { paper, savePaperDraft, submitPaper, goBack, paperBusy } = useLearning();
  const [index, setIndex] = useState(0);
  const [redoing, setRedoing] = useState(false);
  const [redoDrafts, setRedoDrafts] = useState<Record<string, PaperAnswerDraft>>({});
  const [confirming, setConfirming] = useState(false);

  if (!paper || paper.paper.code !== code) {
    return (
      <Page>
        <TopBar title="数学卷" subtitle={code} onBack={goBack} />
        {paperBusy ? (
          <Card style={styles.center}>
            <ActivityIndicator color={colors.teal} />
            <Text style={styles.loadingText}>正在取这张卷…</Text>
          </Card>
        ) : (
          <EmptyState
            icon="albums-outline"
            title="这张卷不在平板上了"
            description="缓存已清理或换过设备。今天的卷子在「数学」页里，重新取一张就好。"
            actionLabel="返回数学页"
            onAction={goBack}
          />
        )}
      </Page>
    );
  }

  if (paper.grade) {
    return (
      <PaperResultView
        stored={paper}
        redoing={redoing}
        redoDrafts={redoDrafts}
        index={index}
        setIndex={setIndex}
        onRedoAnswer={(draft) => setRedoDrafts((prev) => ({ ...prev, ...draft }))}
        onStartRedo={() => {
          setRedoing(true);
          setRedoDrafts({});
          setIndex(0);
        }}
        onStopRedo={() => setRedoing(false)}
        goBack={goBack}
      />
    );
  }

  const questions = paper.questions;
  const question = questions[index];
  const drafts = paper.answers;
  const unanswered = questions.filter(
    (item) => !hasDraft(drafts[item.code]),
  ).length;

  if (!question) {
    return (
      <Page>
        <TopBar title="数学卷" subtitle={paper.paper.code} onBack={goBack} />
        <EmptyState
          icon="alert-circle-outline"
          title="这张卷没有题目"
          description="本机缓存不完整，回数学页重新取一次就好。"
          actionLabel="返回"
          onAction={goBack}
        />
      </Page>
    );
  }

  return (
    <Page>
      <TopBar
        title={`${COURSE_LABEL} · 今天的卷子`}
        subtitle={`第 ${index + 1} / ${questions.length} 题 · 交卷后一起出分`}
        onBack={goBack}
      />

      <View style={styles.flowTop}>
        <ProgressBar
          value={
            (index + (hasDraft(drafts[question.code]) ? 1 : 0)) /
            Math.max(1, questions.length)
          }
          tone={colors.teal}
        />
        <QuestionStrip
          questions={questions}
          mark={(position) => {
            const item = questions[position];
            const result = paper.grade?.results.find((entry) => entry.code === item?.code);
            if (result) return resultTone(result);
            return hasDraft(drafts[item?.code ?? '']) ? 'done' : 'empty';
          }}
          index={index}
          onJump={setIndex}
        />
      </View>

      <QuestionBody
        question={question}
        draft={drafts[question.code] ?? {}}
        onAnswer={(draft) =>
          savePaperDraft(paper.paper.code, { [question.code]: draft })
        }
      />

      <View style={styles.navRow}>
        <SecondaryButton
          label="上一题"
          icon="arrow-back"
          onPress={() => setIndex(Math.max(0, index - 1))}
          disabled={index === 0}
          style={{ flex: 1 }}
        />
        {index < questions.length - 1 ? (
          <PrimaryButton
            label="下一题"
            icon="arrow-forward"
            onPress={() => setIndex(index + 1)}
            style={{ flex: 1 }}
          />
        ) : confirming ? (
          <SecondaryButton
            label={unanswered > 0 ? `还有 ${unanswered} 题没做，确认交卷` : '确认交卷'}
            icon="checkmark"
            onPress={() => void submitPaper(paper.paper.code)}
            disabled={paperBusy}
            style={{ flex: 1 }}
          />
        ) : (
          <PrimaryButton
            label="交卷"
            icon="send-outline"
            onPress={() => setConfirming(true)}
            style={{ flex: 1 }}
          />
        )}
      </View>
      {confirming ? (
        <Text style={styles.confirmHint}>
          交卷后这张卷就定成绩了；可以再做一遍练手，但不会再记一次。
        </Text>
      ) : null}
    </Page>
  );
}

// ---------------------------------------------------------------- 题目渲染

/**
 * 一道题的作答界面。传入 result 时变成「对照模式」：
 * 只读、显示正确答案与解析（交卷之后服务端才把这些发下来）。
 */
function QuestionBody({
  question,
  draft,
  onAnswer,
  result,
}: {
  question: PaperQuestionView;
  draft: PaperAnswerDraft;
  onAnswer: (draft: PaperAnswerDraft) => void;
  result?: PaperResult | null;
}) {
  const readOnly = Boolean(result);
  const options = optionTexts(question);
  const isChoice = question.type === 'single' || question.type === 'multi';
  const isJudge = question.type === 'judge';
  const isFill = question.type === 'fill';
  const isEssay = question.type === 'essay';
  const tone = result ? resultTone(result) : null;

  return (
    <Card style={{ gap: 12 }}>
      <View style={styles.questionHead}>
        <Pill label={TYPE_LABELS[question.type]} tone="teal" />
        {question.knowledge ? (
          <Text style={styles.knowledge}>{question.knowledge}</Text>
        ) : null}
      </View>

      {question.material ? (
        <View style={styles.material}>
          <Text style={styles.materialText}>{question.material}</Text>
        </View>
      ) : null}

      <Text style={styles.stem}>{question.stem}</Text>

      {(isChoice || isJudge) && options.length > 0 ? (
        <View style={{ gap: 9 }}>
          {options.map((text, position) => {
            const key = isJudge ? '' : (question.options?.[position]?.key ?? '');
            const picked = isJudge
              ? typeof draft.correct === 'boolean' && draft.correct === (position === 0)
              : (draft.letters ?? []).includes(key);
            const right =
              tone === 'right' &&
              (isJudge
                ? result?.answer?.correct === (position === 0)
                : (result?.answer?.letters ?? []).includes(key));
            const wrong = tone === 'wrong' && picked && !right;
            return (
              <Pressable
                key={position}
                accessibilityRole={question.type === 'multi' ? 'checkbox' : 'radio'}
                accessibilityState={{ selected: picked }}
                onPress={() => {
                  if (readOnly) return;
                  if (isJudge) {
                    onAnswer({ correct: position === 0 });
                    return;
                  }
                  if (question.type === 'multi') {
                    onAnswer({
                      letters: picked
                        ? (draft.letters ?? []).filter((item) => item !== key)
                        : [...(draft.letters ?? []), key],
                    });
                    return;
                  }
                  onAnswer({ letters: key ? [key] : [] });
                }}
                style={({ pressed }) => [
                  styles.option,
                  picked && !readOnly && styles.optionSelected,
                  right && styles.optionRight,
                  wrong && styles.optionWrong,
                  pressed && !readOnly && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.optionMark,
                    picked && !readOnly && styles.optionMarkSelected,
                    right && styles.optionMarkRight,
                    wrong && styles.optionMarkWrong,
                  ]}
                >
                  <Text style={styles.optionMarkText}>
                    {isJudge ? (position === 0 ? '√' : '×') : key}
                  </Text>
                </View>
                <Text style={styles.optionText}>
                  {isJudge ? JUDGE_OPTIONS[position] : text}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {isFill ? (
        <TextInput
          value={draft.text ?? ''}
          onChangeText={(value) => {
            if (!readOnly) onAnswer({ text: value });
          }}
          editable={!readOnly}
          multiline
          placeholder="有几个空就用空格或顿号隔开"
          placeholderTextColor={colors.muted}
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
        />
      ) : null}

      {isEssay ? (
        <View style={{ gap: 10 }}>
          <View style={styles.paperNote}>
            <Icon name="create-outline" size={16} color={colors.inkSoft} />
            <Text style={styles.paperNoteText}>
              这道题在草稿纸上写完整过程，再给自己评一评。
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <SecondaryButton
              label="写全了"
              icon="checkmark-circle-outline"
              compact
              disabled={readOnly}
              onPress={() => onAnswer({ selfPassed: true })}
              style={{ flex: 1 }}
            />
            <SecondaryButton
              label="还差一点"
              icon="alert-circle-outline"
              compact
              disabled={readOnly}
              onPress={() => onAnswer({ selfPassed: false })}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      ) : null}

      {result ? <ResultFeedback result={result} question={question} /> : null}
    </Card>
  );
}

function ResultFeedback({
  result,
  question,
}: {
  result: PaperResult;
  question: PaperQuestionView;
}) {
  const tone = resultTone(result);
  const display = displayAnswer(result, question);
  return (
    <View
      style={[
        styles.feedback,
        {
          backgroundColor:
            tone === 'right'
              ? colors.greenSoft
              : tone === 'wrong'
                ? colors.redSoft
                : tone === 'blank'
                  ? colors.yellowSoft
                  : '#F4F1EA',
        },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon
          name={
            tone === 'right'
              ? 'checkmark-circle'
              : tone === 'wrong'
                ? 'close-circle'
                : tone === 'blank'
                  ? 'help-circle'
                  : 'person-outline'
          }
          size={18}
          color={
            tone === 'right'
              ? colors.green
              : tone === 'wrong'
                ? colors.red
                : tone === 'blank'
                  ? colors.yellow
                  : colors.inkSoft
          }
        />
        <Text style={styles.feedbackTitle}>
          {tone === 'right'
            ? '答对了'
            : tone === 'wrong'
              ? '再想一想'
              : tone === 'blank'
                ? '这道题没做'
                : result.self
                  ? '自评：写全了'
                  : '自评：还差一点'}
        </Text>
      </View>
      {tone !== 'right' && display ? (
        <Text style={styles.feedbackAnswer}>正确答案：{display}</Text>
      ) : null}
      {result.explanation ? (
        <Text style={styles.feedbackText}>{result.explanation}</Text>
      ) : null}
    </View>
  );
}

/** 把结构化答案显示成一行人话。答案只在交卷之后才会出现在设备上。 */
function displayAnswer(result: PaperResult, question: PaperQuestionView): string {
  const answer = result.answer;
  if (!answer) return result.answerRaw ?? '';
  if (answer.blanks?.length) return answer.blanks.join(' ／ ');
  if (typeof answer.correct === 'boolean') return answer.correct ? '√ 对' : '× 错';
  if (answer.letters?.length) {
    const map = new Map((question.options ?? []).map((option) => [option.key, option.text]));
    return answer.letters
      .map((letter) => `${letter}. ${map.get(letter) ?? ''}`.trim())
      .join('、');
  }
  return result.answerRaw ?? '';
}

type StripMark = 'done' | 'empty' | 'right' | 'wrong' | 'self' | 'blank';

function QuestionStrip({
  questions,
  mark,
  index,
  onJump,
}: {
  questions: PaperQuestionView[];
  mark: (position: number) => StripMark;
  index: number;
  onJump: (index: number) => void;
}) {
  return (
    <View style={styles.strip}>
      {questions.map((question, position) => {
        const state = mark(position);
        return (
          <Pressable
            key={question.code}
            onPress={() => onJump(position)}
            accessibilityRole="button"
            accessibilityLabel={`第 ${position + 1} 题`}
            style={[
              styles.stripItem,
              state === 'done' && styles.stripItemDone,
              state === 'right' && styles.stripItemRight,
              state === 'wrong' && styles.stripItemWrong,
              state === 'blank' && styles.stripItemBlank,
              position === index && styles.stripItemCurrent,
            ]}
          >
            <Text style={[styles.stripText, position === index && styles.stripTextCurrent]}>
              {state === 'right'
                ? '√'
                : state === 'wrong'
                  ? '×'
                  : state === 'blank'
                    ? '—'
                    : position + 1}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- 结果 / 重做

function PaperResultView({
  stored,
  redoing,
  redoDrafts,
  index,
  setIndex,
  onRedoAnswer,
  onStartRedo,
  onStopRedo,
  goBack,
}: {
  stored: StoredPaper;
  redoing: boolean;
  redoDrafts: Record<string, PaperAnswerDraft>;
  index: number;
  setIndex: (index: number) => void;
  onRedoAnswer: (draft: Record<string, PaperAnswerDraft>) => void;
  onStartRedo: () => void;
  onStopRedo: () => void;
  goBack: () => void;
}) {
  const { setTab } = useLearning();
  const grade = stored.grade;
  const questions = stored.questions;
  if (!grade) return null;
  const byCode = new Map(grade.results.map((result) => [result.code, result]));
  const question = questions[index];
  const result = question ? byCode.get(question.code) ?? null : null;
  const wrongCount = Math.max(0, grade.total - grade.correct);
  const redoResult =
    question && hasDraft(redoDrafts[question.code])
      ? byCode.get(question.code) ?? null
      : null;

  return (
    <Page>
      <TopBar
        title={redoing ? '再练一遍' : '这张卷的成绩'}
        subtitle={`${stored.paper.code}${grade.gradedDate ? ` · ${formatDateCN(grade.gradedDate)}` : ''}`}
        onBack={goBack}
      />

      <View style={{ gap: 14 }}>
        <ScoreBanner correct={grade.correct} total={grade.total} label="自动判分" />

        {grade.skipped > 0 ? (
          <Card>
            <Text style={styles.summaryText}>
              另有 {grade.skipped} 道没有标准答案的题（主观题或卷面写「答案：略」），
              按纸上的完成情况自评，不计入上面的正确率。
            </Text>
          </Card>
        ) : null}

        {wrongCount > 0 && !redoing ? (
          <Card tone="yellow">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="bookmark" size={18} color={colors.yellow} />
              <Text style={styles.summaryText}>
                做错 {wrongCount} 道，已收进错题本，之后还会再见到它们。
              </Text>
            </View>
            <SecondaryButton
              label="去错题本"
              icon="albums-outline"
              onPress={() => setTab('errors')}
              style={{ marginTop: 12 }}
            />
          </Card>
        ) : null}

        {redoing ? (
          <Text style={styles.redoHint}>
            重做只是练手：不会再记一次成绩，也不会改动错题本。
          </Text>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <SecondaryButton
              label="再练一遍"
              icon="refresh-outline"
              onPress={onStartRedo}
              style={{ flex: 1 }}
            />
            <PrimaryButton label="完成" icon="checkmark" onPress={goBack} style={{ flex: 1 }} />
          </View>
        )}

        <Divider />

        <QuestionStrip
          questions={questions}
          mark={(position) => {
            const item = questions[position];
            const entry = item ? byCode.get(item.code) : null;
            if (!entry) return 'empty';
            if (redoing) {
              return hasDraft(redoDrafts[entry.code])
                ? entry.correct
                  ? 'right'
                  : entry.gradable
                    ? 'wrong'
                    : 'self'
                : 'empty';
            }
            return resultTone(entry);
          }}
          index={index}
          onJump={setIndex}
        />

        {question ? (
          redoing ? (
            <>
              <QuestionBody
                question={question}
                draft={redoDrafts[question.code] ?? {}}
                onAnswer={(draft) => onRedoAnswer({ [question.code]: draft })}
                result={redoResult}
              />
              <View style={styles.navRow}>
                <SecondaryButton
                  label="上一题"
                  icon="arrow-back"
                  onPress={() => setIndex(Math.max(0, index - 1))}
                  disabled={index === 0}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  label={index < questions.length - 1 ? '下一题' : '练完了'}
                  icon="arrow-forward"
                  onPress={() =>
                    index < questions.length - 1 ? setIndex(index + 1) : onStopRedo()
                  }
                  style={{ flex: 1 }}
                />
              </View>
            </>
          ) : (
            <QuestionBody
              question={question}
              draft={{}}
              onAnswer={() => undefined}
              result={result}
            />
          )
        ) : null}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 26 },
  loadingText: { fontSize: 14, color: colors.muted },
  refresh: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.tealSoft,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitle: { fontSize: 20, fontWeight: '900', color: colors.ink },
  cardSub: { fontSize: 13, color: colors.muted, marginTop: 4, lineHeight: 19 },
  cardHint: { fontSize: 12, color: colors.muted, lineHeight: 19 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FBF7EF',
    borderRadius: 12,
    padding: 10,
    flexWrap: 'wrap',
  },
  noticeText: { flex: 1, minWidth: 150, fontSize: 13, color: colors.inkSoft, lineHeight: 19 },
  noticeAction: { paddingHorizontal: 6, paddingVertical: 2 },
  noticeActionText: { color: colors.teal, fontWeight: '800', fontSize: 13 },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  scoreBig: { fontSize: 30, fontWeight: '900', color: colors.ink },
  scoreTotal: { fontSize: 16, fontWeight: '700', color: colors.muted },
  scoreLabel: { fontSize: 13, color: colors.muted },
  footerTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  footerText: { fontSize: 13, lineHeight: 21, color: colors.inkSoft, marginTop: 6 },
  footerHint: { fontSize: 12, color: colors.muted, marginTop: 8 },
  flowTop: { gap: 10, marginBottom: 12 },
  strip: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  stripItem: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2EEE6',
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  stripItemDone: { backgroundColor: colors.tealSoft, borderColor: colors.teal },
  stripItemRight: { backgroundColor: colors.greenSoft, borderColor: colors.green },
  stripItemWrong: { backgroundColor: colors.redSoft, borderColor: colors.red },
  stripItemBlank: { backgroundColor: colors.yellowSoft, borderColor: colors.yellow },
  stripItemCurrent: { borderColor: colors.teal },
  stripText: { fontSize: 13, fontWeight: '800', color: colors.muted },
  stripTextCurrent: { color: colors.ink },
  questionHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  knowledge: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  material: {
    backgroundColor: '#FBF7EF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  materialText: { fontSize: 14, lineHeight: 23, color: colors.inkSoft },
  stem: { fontSize: 18, fontWeight: '800', color: colors.ink, lineHeight: 29 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FBF8F2',
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  optionSelected: { borderColor: colors.teal, backgroundColor: colors.tealSoft },
  optionRight: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  optionWrong: { borderColor: colors.red, backgroundColor: colors.redSoft },
  optionMark: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFE8DC',
  },
  optionMarkSelected: { backgroundColor: colors.teal },
  optionMarkRight: { backgroundColor: colors.green },
  optionMarkWrong: { backgroundColor: colors.red },
  optionMarkText: { fontSize: 13, fontWeight: '900', color: colors.white },
  optionText: { flex: 1, fontSize: 16, lineHeight: 24, color: colors.ink, fontWeight: '600' },
  input: {
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: '#FBF8F2',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    color: colors.ink,
    minHeight: 56,
    textAlignVertical: 'top',
  },
  paperNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F8F3E8',
    borderRadius: 12,
    padding: 10,
  },
  paperNoteText: { flex: 1, fontSize: 13, lineHeight: 20, color: colors.inkSoft },
  navRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  confirmHint: { fontSize: 12, color: colors.muted, marginTop: 10, textAlign: 'center' },
  feedback: { borderRadius: 14, padding: 12, gap: 6 },
  feedbackTitle: { fontSize: 15, fontWeight: '900', color: colors.ink },
  feedbackAnswer: { fontSize: 14, fontWeight: '700', color: colors.ink, lineHeight: 22 },
  feedbackText: { fontSize: 13, lineHeight: 21, color: colors.inkSoft },
  summaryText: { fontSize: 14, lineHeight: 22, color: colors.inkSoft },
  redoHint: {
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 8,
  },
});

export const MATH_ICON: IconName = 'calculator-outline';
