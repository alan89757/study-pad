import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { chineseWriting, englishSpeaking, findReading } from '../content';
import {
  hasDoneContentOnDate,
  listeningQuestionsToFlow,
  readingQuestionsToFlow,
  weeklyQuizToFlow,
} from '../logic';
import {
  PlayButton,
  QuestionFlow,
  ReadingBody,
  RecordButton,
  stopSpeaking,
} from '../learn';
import { useLearning } from '../store';
import { colors, radii, toneMap } from '../theme';
import type {
  ListeningSet,
  MicroTask,
  ReadingText,
  SpeakingTask,
  WritingTask,
} from '../types';
import {
  Card,
  Icon,
  IconBubble,
  Page,
  Pill,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  SectionTitle,
  TopBar,
  type IconName,
} from '../ui';

function ChecklistRow({
  label,
  checked,
  onPress,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}
    >
      <View style={[styles.checkBox, checked && styles.checkBoxOn]}>
        {checked ? <Icon name="checkmark" size={16} color={colors.white} /> : null}
      </View>
      <Text style={[styles.checkLabel, checked && styles.checkLabelOn]}>{label}</Text>
    </Pressable>
  );
}

function NumberedSteps({ items }: { items: { title: string; detail: string }[] }) {
  return (
    <View style={{ gap: 14 }}>
      {items.map((item, index) => (
        <View key={`${item.title}-${index}`} style={styles.stepRow}>
          <View style={styles.stepNumber}>
            <Text style={styles.stepNumberText}>{index + 1}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stepTitle}>{item.title}</Text>
            <Text style={styles.stepDetail}>{item.detail}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function ReadingScreen({ reading }: { reading: ReadingText }) {
  const { goBack } = useLearning();
  const [phase, setPhase] = useState<'read' | 'quiz'>('read');
  const [startedAt, setStartedAt] = useState(Date.now());

  useEffect(() => {
    setPhase('read');
    setStartedAt(Date.now());
  }, [reading.id]);

  return (
    <Page>
      <TopBar
        title="语文阅读"
        subtitle="Unit 1 · 边读边想象画面"
        onBack={goBack}
      />
      {phase === 'read' ? (
        <>
          <Card style={styles.readingHeaderCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Pill label={reading.tag} tone="orange" />
              <Text style={styles.readingPage}>{reading.pageLabel}</Text>
            </View>
            <Text style={styles.readingTitle}>{reading.title}</Text>
            <Text style={styles.readingSub}>{reading.subtitle}</Text>
            {reading.author ? <Text style={styles.readingAuthor}>{reading.author}</Text> : null}
            <View style={styles.readingMetaRow}>
              <Text style={styles.readingMeta}>{reading.minutes} 分钟</Text>
              <Text style={styles.readingMeta}>{reading.questions.length} 题</Text>
            </View>
          </Card>

          <Card tone="yellow" style={styles.tipCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="bulb-outline" size={19} color={colors.yellow} />
              <Text style={styles.tipTitle}>阅读小提示</Text>
            </View>
            <Text style={styles.tipBody}>{reading.tip}</Text>
          </Card>

          <Card style={{ marginTop: 14 }}>
            <ReadingBody parts={reading.parts} />
          </Card>

          <PrimaryButton
            label="读完了，开始答题"
            icon="create-outline"
            onPress={() => setPhase('quiz')}
            style={{ marginTop: 18 }}
          />
        </>
      ) : (
        <>
          <View style={styles.quizHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.quizTitle}>{reading.title}</Text>
              <Text style={styles.quizSub}>
                先自己想，再看解析。简答题对照参考答案给自己评一评。
              </Text>
            </View>
            <IconBubble name="book-outline" tone="orange" size={42} />
          </View>
          <QuestionFlow
            questions={readingQuestionsToFlow(reading)}
            contentId={reading.id}
            sessionTitle={reading.title}
            sessionSubject="chinese"
            sessionSkill="reading"
            passage={{ title: reading.title, parts: reading.parts }}
          />
        </>
      )}
    </Page>
  );
}

export function ListeningScreen({ listening }: { listening: ListeningSet }) {
  const { goBack } = useLearning();
  const [phase, setPhase] = useState<'intro' | 'quiz'>('intro');

  useEffect(() => {
    setPhase('intro');
  }, [listening.id]);

  useEffect(
    () => () => {
      stopSpeaking();
    },
    [],
  );

  return (
    <Page>
      <TopBar title="英语听力" subtitle="Unit 1 · This is our school" onBack={goBack} />
      {phase === 'intro' ? (
        <>
          <Card tone="blue" style={styles.readingHeaderCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Pill label="听力" tone="blue" icon="headset-outline" />
              <Text style={styles.readingPage}>{listening.minutes} 分钟</Text>
            </View>
            <Text style={styles.readingTitle}>{listening.title}</Text>
            <Text style={styles.readingSub}>{listening.subtitle}</Text>
            <Text style={styles.listeningInstruction}>{listening.instruction}</Text>
            <View style={styles.readingMetaRow}>
              <Text style={styles.readingMeta}>{listening.items.length} 题</Text>
              <Text style={styles.readingMeta}>可以重听</Text>
            </View>
          </Card>

          <Card style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Icon name="volume-high-outline" size={20} color={colors.blue} />
              <Text style={styles.tipTitle}>{listening.script ? '听整段录音' : '听每小题录音'}</Text>
            </View>
            {listening.script ? (
              <>
                <Text style={styles.listeningNote}>
                  先听两遍，再点“开始答题”。答题时每道题旁边也可以再听。
                </Text>
                <PlayButton text={listening.script} label="播放整段" />
              </>
            ) : (
              <Text style={styles.listeningNote}>
                这一组每个小题都有一小段录音。点“开始答题”后，先点播放，再选答案。
              </Text>
            )}
          </Card>

          {listening.tip ? (
            <Card tone="yellow" style={styles.tipCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name="bulb-outline" size={19} color={colors.yellow} />
                <Text style={styles.tipTitle}>听力小提示</Text>
              </View>
              <Text style={styles.tipBody}>{listening.tip}</Text>
            </Card>
          ) : null}

          <PrimaryButton
            label="开始答题"
            icon="headset-outline"
            onPress={() => {
              stopSpeaking();
              setPhase('quiz');
            }}
            style={{ marginTop: 18 }}
          />
        </>
      ) : (
        <>
          <View style={styles.quizHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.quizTitle}>{listening.title}</Text>
              <Text style={styles.quizSub}>
                听不清可以重听；听完再选，不着急。
              </Text>
            </View>
            <IconBubble name="headset-outline" tone="blue" size={42} />
          </View>
          <QuestionFlow
            questions={listeningQuestionsToFlow(listening.id)}
            contentId={listening.id}
            sessionTitle={listening.title}
            sessionSubject="english"
            sessionSkill="listening"
          />
        </>
      )}
    </Page>
  );
}

export function SpeakingScreen({ task }: { task: SpeakingTask }) {
  const { finishSession, goBack, showToast } = useLearning();
  const [checked, setChecked] = useState<boolean[]>(() => task.checklist.map(() => false));

  useEffect(() => {
    setChecked(task.checklist.map(() => false));
  }, [task.id, task.checklist]);

  useEffect(
    () => () => {
      stopSpeaking();
    },
    [],
  );

  const allChecked = checked.every(Boolean);
  const fullText = task.lines.map((line) => line.text).join(' ');

  const toggle = (index: number) => {
    setChecked((prev) => prev.map((value, i) => (i === index ? !value : value)));
  };

  const finish = () => {
    stopSpeaking();
    finishSession({
      contentId: task.id,
      title: task.title,
      subject: 'english',
      skill: 'speaking',
      correct: 0,
      total: 0,
    });
    showToast('口语练习完成');
    goBack();
  };

  return (
    <Page>
      <TopBar title="英语口语" subtitle="Unit 1 · This is our school" onBack={goBack} />
      <Card tone="green" style={styles.readingHeaderCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Pill label="口语" tone="green" icon="mic-outline" />
          <Text style={styles.readingPage}>{task.minutes} 分钟</Text>
        </View>
        <Text style={styles.readingTitle}>{task.title}</Text>
        <Text style={styles.readingSub}>{task.subtitle}</Text>
        <Text style={styles.listeningInstruction}>{task.instruction}</Text>
      </Card>

      <SectionTitle title="听示范" caption="先听，再开口" />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <Icon name="volume-high-outline" size={20} color={colors.green} />
          <Text style={styles.tipTitle}>整段示范</Text>
        </View>
        <PlayButton text={fullText} label="播放整段" />
        <View style={{ marginTop: 12, gap: 4 }}>
          {task.lines.map((line, index) => (
            <View key={`${line.text}-${index}`} style={styles.speechLine}>
              <View style={{ flex: 1 }}>
                <Text style={styles.speechText}>{line.text}</Text>
                {line.note ? <Text style={styles.speechNote}>{line.note}</Text> : null}
              </View>
              <PlayButton text={line.text} label="听" compact />
            </View>
          ))}
        </View>
      </Card>

      <SectionTitle title="录一录" caption="录音只保存在这台平板上，不打分，也可以不录" />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconBubble name="mic-outline" tone="red" size={44} />
          <View style={{ flex: 1 }}>
            <Text style={styles.recordTitle}>{task.recordHint}</Text>
            <Text style={styles.recordSub}>先自己听一遍，再录；听完可以再录一次。</Text>
          </View>
        </View>
        <RecordButton />
      </Card>

      {task.parentTip ? (
        <Card tone="yellow" style={{ marginTop: 14 }}>
          <Text style={styles.parentTip}>家长提示：{task.parentTip}</Text>
        </Card>
      ) : null}

      <SectionTitle title="我做完了" caption="自己检查，诚实打勾" />
      <Card>
        <View style={{ gap: 4 }}>
          {task.checklist.map((item, index) => (
            <ChecklistRow
              key={`${item}-${index}`}
              label={item}
              checked={checked[index] ?? false}
              onPress={() => toggle(index)}
            />
          ))}
        </View>
        <PrimaryButton
          label="完成口语练习"
          icon="checkmark"
          onPress={finish}
          disabled={!allChecked}
          style={{ marginTop: 14 }}
        />
        {!allChecked ? (
          <Text style={styles.checkHint}>把上面的小检查都打上勾，就可以完成啦。</Text>
        ) : null}
      </Card>
    </Page>
  );
}

export function WritingScreen({ task }: { task: WritingTask }) {
  const { finishSession, goBack, showToast } = useLearning();
  const [checked, setChecked] = useState<boolean[]>(() => task.checklist.map(() => false));

  useEffect(() => {
    setChecked(task.checklist.map(() => false));
  }, [task.id, task.checklist]);

  const allChecked = checked.every(Boolean);
  const toggle = (index: number) => {
    setChecked((prev) => prev.map((value, i) => (i === index ? !value : value)));
  };
  const finish = () => {
    finishSession({
      contentId: task.id,
      title: task.title,
      subject: 'chinese',
      skill: 'writing',
      correct: 0,
      total: 0,
    });
    showToast('习作完成');
    goBack();
  };

  return (
    <Page>
      <TopBar title="语文习作" subtitle="Unit 1 · 推荐一个好地方" onBack={goBack} />
      <Card tone="purple" style={styles.readingHeaderCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Pill label="习作" tone="purple" icon="create-outline" />
          <Text style={styles.readingPage}>{task.minutes} 分钟</Text>
        </View>
        <Text style={styles.readingTitle}>{task.title}</Text>
        <Text style={styles.readingSub}>{task.subtitle}</Text>
        <Text style={styles.listeningInstruction}>{task.prompt}</Text>
      </Card>

      <SectionTitle title="写作目标" caption="写完对照看看" />
      <Card>
        {task.goals.map((goal) => (
          <View key={goal} style={styles.bulletRow}>
            <View style={styles.bulletDot} />
            <Text style={styles.bulletText}>{goal}</Text>
          </View>
        ))}
      </Card>

      <SectionTitle title="写作步骤" caption="一步一步来" />
      <Card>
        <NumberedSteps items={task.steps} />
      </Card>

      <SectionTitle title="提纲" caption="先在纸上列关键词" />
      <Card>
        {task.outline.map((item) => (
          <View key={item.label} style={styles.outlineRow}>
            <View style={styles.outlineLabel}>
              <Text style={styles.outlineLabelText}>{item.label}</Text>
            </View>
            <Text style={styles.outlineText}>{item.text}</Text>
          </View>
        ))}
      </Card>

      <SectionTitle title="好用的句式" caption="不会开头时，可以借用" />
      <Card>
        {task.frames.map((frame) => (
          <Text key={frame} style={styles.frameText}>
            {frame}
          </Text>
        ))}
      </Card>

      {task.sampleNote ? (
        <Card tone="yellow" style={{ marginTop: 14 }}>
          <Text style={styles.parentTip}>{task.sampleNote}</Text>
        </Card>
      ) : null}

      <SectionTitle title="写完检查" caption="在纸上写完后，再逐条打勾" />
      <Card>
        <View style={{ gap: 4 }}>
          {task.checklist.map((item, index) => (
            <ChecklistRow
              key={`${item}-${index}`}
              label={item}
              checked={checked[index] ?? false}
              onPress={() => toggle(index)}
            />
          ))}
        </View>
        <PrimaryButton
          label="我写完了"
          icon="checkmark"
          onPress={finish}
          disabled={!allChecked}
          style={{ marginTop: 14 }}
        />
        {!allChecked ? (
          <Text style={styles.checkHint}>把检查项都打上勾，再交给家长看。</Text>
        ) : null}
      </Card>

      <SectionTitle title="给家长的话" caption="周末作文，请家长花 10–15 分钟看看" />
      <Card>
        {task.parentChecklist.map((item) => (
          <View key={item} style={styles.bulletRow}>
            <View style={styles.bulletDot} />
            <Text style={styles.bulletText}>{item}</Text>
          </View>
        ))}
        <Text style={styles.parentHint}>
          不用逐字修改，先找出一个具体优点，再只提一条最想改的建议。
        </Text>
      </Card>
    </Page>
  );
}

export function MicroScreen({ task }: { task: MicroTask }) {
  const { finishSession, goBack, showToast } = useLearning();
  const [checked, setChecked] = useState<boolean[]>(() => task.checklist.map(() => false));

  useEffect(() => {
    setChecked(task.checklist.map(() => false));
  }, [task.id, task.checklist]);

  const allChecked = checked.every(Boolean);
  const toggle = (index: number) => {
    setChecked((prev) => prev.map((value, i) => (i === index ? !value : value)));
  };
  const finish = () => {
    finishSession({
      contentId: task.id,
      title: task.title,
      subject: 'chinese',
      skill: 'writing',
      correct: 0,
      total: 0,
    });
    showToast('微写作完成');
    goBack();
  };

  return (
    <Page>
      <TopBar title="语文微写作" subtitle="Unit 1 · 每天一小段" onBack={goBack} />
      <Card tone="purple" style={styles.readingHeaderCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Pill label="微写作" tone="purple" icon="pencil-outline" />
          <Text style={styles.readingPage}>{task.minutes} 分钟</Text>
        </View>
        <Text style={styles.readingTitle}>{task.title}</Text>
        <Text style={styles.readingSub}>{task.subtitle}</Text>
        <Text style={styles.listeningInstruction}>{task.prompt}</Text>
      </Card>

      <SectionTitle title="怎么做" caption="在纸上写" />
      <Card>
        {task.steps.map((step, index) => (
          <View key={`${step}-${index}`} style={styles.bulletRow}>
            <View style={styles.stepNumberSmall}>
              <Text style={styles.stepNumberText}>{index + 1}</Text>
            </View>
            <Text style={styles.bulletText}>{step}</Text>
          </View>
        ))}
      </Card>

      {task.example ? (
        <Card tone="yellow" style={{ marginTop: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Icon name="bulb-outline" size={19} color={colors.yellow} />
            <Text style={styles.tipTitle}>例子</Text>
          </View>
          <Text style={styles.exampleText}>{task.example}</Text>
        </Card>
      ) : null}

      <SectionTitle title="我的检查" caption="做完再打勾" />
      <Card>
        <View style={{ gap: 4 }}>
          {task.checklist.map((item, index) => (
            <ChecklistRow
              key={`${item}-${index}`}
              label={item}
              checked={checked[index] ?? false}
              onPress={() => toggle(index)}
            />
          ))}
        </View>
        <PrimaryButton
          label="我写完了"
          icon="checkmark"
          onPress={finish}
          disabled={!allChecked}
          style={{ marginTop: 14 }}
        />
        {!allChecked ? <Text style={styles.checkHint}>先完成上面的检查，再点完成。</Text> : null}
      </Card>
    </Page>
  );
}

export function DeepReadingScreen() {
  const { state, today, openScreen, goBack } = useLearning();
  const ids = ['read:poems', 'read:laojie'];
  const readings = ids.map((id) => findReading(id)).filter(Boolean) as ReadingText[];
  const doneCount = ids.filter((id) => hasDoneContentOnDate(state, today, id)).length;

  return (
    <Page>
      <TopBar title="阅读深练" subtitle="Unit 1 · 周末 50 分钟" onBack={goBack} />
      <Card tone="orange" style={styles.readingHeaderCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
          <IconBubble name="library-outline" tone="orange" size={44} />
          <View style={{ flex: 1 }}>
            <Text style={styles.readingTitle}>现代诗 + 老街</Text>
            <Text style={styles.readingSub}>两篇都读完，今天的阅读深练才算完成。</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <ProgressBar value={doneCount / 2} tone={colors.orange} />
          </View>
          <Text style={styles.progressText}>{doneCount}/2</Text>
        </View>
      </Card>

      <SectionTitle title="今天两篇" caption="先读诗，再读《老街的早晨》" />
      <View style={{ gap: 12 }}>
        {readings.map((reading) => {
          const done = hasDoneContentOnDate(state, today, reading.id);
          return (
            <Pressable
              key={reading.id}
              onPress={() => openScreen({ type: 'reading', id: reading.id })}
              style={({ pressed }) => [styles.deepCard, pressed && styles.pressed]}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.deepTitle}>{reading.title}</Text>
                <Text style={styles.deepSub}>{reading.subtitle}</Text>
                <View style={styles.readingMetaRow}>
                  <Text style={styles.readingMeta}>{reading.minutes} 分钟</Text>
                  <Text style={styles.readingMeta}>{reading.questions.length} 题</Text>
                </View>
              </View>
              {done ? (
                <Icon name="checkmark-circle" size={28} color={colors.green} />
              ) : (
                <Icon name="chevron-forward" size={22} color={colors.orange} />
              )}
            </Pressable>
          );
        })}
      </View>

      {doneCount === 2 ? (
        <Card tone="green" style={{ marginTop: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="sparkles" size={20} color={colors.green} />
          <Text style={styles.parentTip}>两篇都读完了！今天的阅读深练完成。</Text>
        </Card>
      ) : null}
    </Page>
  );
}

export function WeeklyQuizScreen() {
  const { goBack, state } = useLearning();
  const [started, setStarted] = useState(false);

  useEffect(() => {
    setStarted(false);
  }, []);

  return (
    <Page>
      <TopBar title="本周小测" subtitle="Unit 1 · 8 题" onBack={goBack} />
      {started ? (
        <QuestionFlow
          questions={weeklyQuizToFlow()}
          contentId="quiz:week1"
          sessionTitle="本周小测"
          sessionSubject="mixed"
          sessionSkill="quiz"
        />
      ) : (
        <>
          <Card tone="yellow" style={styles.quizIntro}>
            <IconBubble name="trophy-outline" tone="yellow" size={52} />
            <Text style={styles.quizIntroTitle}>本周小测</Text>
            <Text style={styles.quizIntroText}>
              8 道题，包含本周的语文阅读和英语听力。做错的题会自动进入错题本。
            </Text>
            <View style={styles.quizFacts}>
              <Pill label="8 题" tone="yellow" />
              <Pill label="约 10 分钟" tone="yellow" />
              <Pill label="不用怕错" tone="yellow" />
            </View>
          </Card>
          <Card style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Icon name="checkmark-done-outline" size={20} color={colors.green} />
              <Text style={styles.tipTitle}>小测前提醒</Text>
            </View>
            <Text style={styles.quizReminder}>
              {state.settings.autoCollectErrors
                ? '做错的题会自动收进错题本，所以放心做，不用怕错。'
                : '做错的题暂不自动收进错题本，你可以在设置里打开。'}
            </Text>
          </Card>
          <PrimaryButton
            label="开始小测"
            icon="play"
            onPress={() => setStarted(true)}
            style={{ marginTop: 18 }}
          />
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  readingHeaderCard: { padding: 20 },
  readingPage: { fontSize: 12, color: colors.inkSoft, fontWeight: '700' },
  readingTitle: { fontSize: 25, fontWeight: '900', color: colors.ink, marginTop: 10 },
  readingSub: { fontSize: 14, color: colors.inkSoft, marginTop: 4, lineHeight: 22 },
  readingAuthor: { fontSize: 13, color: colors.muted, marginTop: 5 },
  readingMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  readingMeta: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  tipCard: { marginTop: 14, padding: 15 },
  tipTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  tipBody: { fontSize: 14, lineHeight: 23, color: colors.inkSoft, marginTop: 7 },
  quizHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    marginBottom: 4,
  },
  quizTitle: { fontSize: 22, fontWeight: '900', color: colors.ink },
  quizSub: { fontSize: 13, color: colors.inkSoft, lineHeight: 20, marginTop: 4 },
  listeningInstruction: { fontSize: 14, lineHeight: 23, color: colors.inkSoft, marginTop: 10 },
  listeningNote: { fontSize: 14, color: colors.inkSoft, lineHeight: 22, marginBottom: 12 },
  speechLine: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  speechText: { fontSize: 16, color: colors.ink, fontWeight: '600', lineHeight: 24 },
  speechNote: { fontSize: 12, color: colors.muted, marginTop: 2 },
  recordTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, lineHeight: 22 },
  recordSub: { fontSize: 13, color: colors.inkSoft, lineHeight: 20, marginTop: 4 },
  parentTip: { fontSize: 13, color: colors.inkSoft, lineHeight: 21, fontWeight: '600' },
  parentHint: { fontSize: 13, color: colors.muted, lineHeight: 21, marginTop: 10 },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8 },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#D6CDBF',
    backgroundColor: '#FBF8F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkBoxOn: { backgroundColor: colors.green, borderColor: colors.green },
  checkLabel: { flex: 1, fontSize: 15, lineHeight: 25, color: colors.inkSoft },
  checkLabelOn: { color: colors.ink, fontWeight: '700' },
  checkHint: { fontSize: 12, color: colors.muted, marginTop: 10, textAlign: 'center' },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumberSmall: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.purpleSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumberText: { fontSize: 12, fontWeight: '900', color: colors.purple },
  stepTitle: { fontSize: 15, fontWeight: '800', color: colors.ink, lineHeight: 23 },
  stepDetail: { fontSize: 13, color: colors.inkSoft, lineHeight: 22, marginTop: 3 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, paddingVertical: 5 },
  bulletDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.green,
    marginTop: 8,
  },
  bulletText: { flex: 1, fontSize: 14, lineHeight: 23, color: colors.inkSoft },
  outlineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 6 },
  outlineLabel: {
    backgroundColor: colors.purpleSoft,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
    minWidth: 58,
    alignItems: 'center',
  },
  outlineLabelText: { fontSize: 12, fontWeight: '800', color: colors.purple },
  outlineText: { flex: 1, fontSize: 14, lineHeight: 23, color: colors.inkSoft },
  frameText: { fontSize: 15, lineHeight: 27, color: colors.ink, fontWeight: '600' },
  exampleText: { fontSize: 14, lineHeight: 24, color: colors.inkSoft },
  progressText: { fontSize: 13, color: colors.inkSoft, fontWeight: '800' },
  deepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: '#F0E8DC',
  },
  deepTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  deepSub: { fontSize: 13, color: colors.muted, marginTop: 3 },
  quizIntro: { padding: 24, alignItems: 'center' },
  quizIntroTitle: { fontSize: 25, fontWeight: '900', color: colors.ink, marginTop: 12 },
  quizIntroText: { fontSize: 14, lineHeight: 23, color: colors.inkSoft, marginTop: 8, textAlign: 'center' },
  quizFacts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginTop: 14 },
  quizReminder: { fontSize: 14, lineHeight: 23, color: colors.inkSoft },
});
