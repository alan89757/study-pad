import * as ImagePicker from 'expo-image-picker';
import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { checkFill, dailyErrorLimit, dueErrorQueue } from '../logic';
import { PlayButton } from '../learn';
import { CloudPhoto } from '../sync/CloudPhoto';
import { useLearning } from '../store';
import { colors, toneMap, type Tone } from '../theme';
import type { ErrorCause, ErrorItem, PhotoDraft, QuestionError, Subject } from '../types';
import {
  Card,
  EmptyState,
  Icon,
  IconBubble,
  Page,
  Pill,
  PrimaryButton,
  SecondaryButton,
  SubjectPill,
  TopBar,
  type IconName,
} from '../ui';

const CAUSES: ErrorCause[] = ['不会', '审题错', '粗心', '没做完', '待分析'];

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.filterChip, active && styles.filterChipOn, pressed && styles.pressed]}
    >
      <Text style={[styles.filterChipText, active && styles.filterChipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function causeTone(cause: ErrorCause) {
  if (cause === '不会') return 'red' as const;
  if (cause === '审题错') return 'orange' as const;
  if (cause === '粗心') return 'blue' as const;
  if (cause === '没做完') return 'purple' as const;
  return 'neutral' as const;
}

/** 科目 → 图标与配色。数学是云端题库带进来的第三个科目。 */
function errorIcon(subject: Subject): { icon: IconName; tone: Tone } {
  if (subject === 'chinese') return { icon: 'book-outline', tone: 'orange' };
  if (subject === 'math') return { icon: 'calculator-outline', tone: 'teal' };
  return { icon: 'headset-outline', tone: 'blue' };
}

export function ErrorBookScreen() {
  const { errors, openScreen } = useLearning();
  const [mastery, setMastery] = useState<'due' | 'mastered' | 'all'>('due');
  const [subject, setSubject] = useState<'all' | Subject>('all');

  const unmastered = errors.filter((error) => !error.mastered).length;
  const mastered = errors.length - unmastered;

  const filtered = useMemo(() => {
    const list = errors.filter((error) => {
      if (subject !== 'all' && error.subject !== subject) return false;
      if (mastery === 'due') return !error.mastered;
      if (mastery === 'mastered') return error.mastered;
      return true;
    });
    return list.sort((a, b) => {
      if (a.mastered !== b.mastered) return a.mastered ? 1 : -1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [errors, mastery, subject]);

  return (
    <Page withTabBar>
      <View style={styles.pageHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.pageTitle}>错题本</Text>
          <Text style={styles.pageSub}>旧卷错题和 App 里做错的题，都收在这里。</Text>
        </View>
        <PrimaryButton
          label="拍旧卷错题"
          icon="camera-outline"
          compact
          onPress={() => openScreen({ type: 'addPhoto' })}
        />
      </View>

      <Card style={styles.summaryCard}>
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryNumber, { color: colors.orange }]}>{unmastered}</Text>
          <Text style={styles.summaryLabel}>待重做</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={[styles.summaryNumber, { color: colors.green }]}>{mastered}</Text>
          <Text style={styles.summaryLabel}>已掌握</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>{errors.length}</Text>
          <Text style={styles.summaryLabel}>全部</Text>
        </View>
      </Card>

      <View style={{ gap: 8, marginTop: 14 }}>
        <View style={styles.filterRow}>
          <FilterChip label="待重做" active={mastery === 'due'} onPress={() => setMastery('due')} />
          <FilterChip label="已掌握" active={mastery === 'mastered'} onPress={() => setMastery('mastered')} />
          <FilterChip label="全部" active={mastery === 'all'} onPress={() => setMastery('all')} />
        </View>
        <View style={styles.filterRow}>
          <FilterChip label="语文" active={subject === 'chinese'} onPress={() => setSubject('chinese')} />
          <FilterChip label="英语" active={subject === 'english'} onPress={() => setSubject('english')} />
          <FilterChip label="数学" active={subject === 'math'} onPress={() => setSubject('math')} />
          <FilterChip label="全部" active={subject === 'all'} onPress={() => setSubject('all')} />
        </View>
      </View>

      <View style={{ marginTop: 16, gap: 12 }}>
        {filtered.length === 0 ? (
          errors.length === 0 ? (
            <EmptyState
              icon="albums-outline"
              title="错题本还是空的"
              description="旧卷上的错题拍下来，App 里做错的题也会自动收进来。每道题做对 2 次，就算掌握。"
              actionLabel="拍照添加第一道错题"
              onAction={() => openScreen({ type: 'addPhoto' })}
            />
          ) : (
            <EmptyState
              icon="checkmark-done-outline"
              title="这里暂时没有错题"
              description="换一个筛选看看，或者去拍照添加新的错题。"
              actionLabel="拍旧卷错题"
              onAction={() => openScreen({ type: 'addPhoto' })}
            />
          )
        ) : (
          filtered.map((error) => {
            const isPhoto = error.kind === 'photo';
            return (
              <Pressable
                key={error.id}
                onPress={() => openScreen({ type: 'errorReview', mode: 'single', errorId: error.id })}
                style={({ pressed }) => [styles.errorCard, pressed && styles.pressed]}
              >
                {isPhoto ? (
                  <CloudPhoto
                    errorId={error.id}
                    localUri={error.imageUri}
                    hasCloud={Boolean(error.hasPhoto ?? error.fileId)}
                    style={styles.thumb}
                    resizeMode="cover"
                  />
                ) : (
                  <IconBubble
                    name={errorIcon(error.subject).icon}
                    tone={errorIcon(error.subject).tone}
                    size={48}
                  />
                )}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <SubjectPill subject={error.subject} />
                    {error.mastered ? <Pill label="已掌握" tone="green" icon="checkmark-circle" /> : <Pill label="待重做" tone="orange" />}
                    <Pill label={error.cause} tone={causeTone(error.cause)} />
                  </View>
                  <Text style={styles.errorTitle} numberOfLines={2}>
                    {isPhoto ? error.sourceLabel : error.prompt}
                  </Text>
                  <Text style={styles.errorMeta} numberOfLines={1}>
                    {isPhoto ? (error.note ? error.note : '旧卷拍照') : error.sourceLabel}
                  </Text>
                </View>
                <Icon name="chevron-forward" size={19} color={colors.muted} />
              </Pressable>
            );
          })
        )}
      </View>
    </Page>
  );
}

function CauseChips({ error }: { error: ErrorItem }) {
  const { updateErrorCause } = useLearning();
  return (
    <View style={styles.causeWrap}>
      <Text style={styles.causeLabel}>错因</Text>
      <View style={styles.causeChips}>
        {CAUSES.map((cause) => {
          const active = error.cause === cause;
          return (
            <Pressable
              key={cause}
              onPress={() => updateErrorCause(error.id, cause)}
              style={({ pressed }) => [styles.causeChip, active && styles.causeChipOn, pressed && styles.pressed]}
            >
              <Text style={[styles.causeChipText, active && styles.causeChipTextOn]}>{cause}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ErrorReviewBody({
  error,
  onAnswered,
}: {
  error: ErrorItem;
  onAnswered?: (correct: boolean) => void;
}) {
  const { reviewError } = useLearning();
  const [selected, setSelected] = useState<number | null>(null);
  const [input, setInput] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [wasCorrect, setWasCorrect] = useState<boolean | null>(null);

  useEffect(() => {
    setSelected(null);
    setInput('');
    setSubmitted(error.mastered);
    setWasCorrect(null);
  }, [error.id, error.mastered]);

  const submitQuestion = () => {
    if (submitted || error.kind !== 'question') return;
    const question = error as QuestionError;
    const correct =
      question.questionKind === 'choice'
        ? selected === question.answerIndex
        : checkFill(input, question.acceptable);
    setSubmitted(true);
    setWasCorrect(correct);
    reviewError(error.id, correct);
    onAnswered?.(correct);
  };

  const photoAnswer = (correct: boolean) => {
    if (submitted) return;
    setSubmitted(true);
    setWasCorrect(correct);
    setWasCorrect(correct);
    reviewError(error.id, correct);
    onAnswered?.(correct);
  };

  const subjectTone = errorIcon(error.subject).tone;

  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <SubjectPill subject={error.subject} />
        {error.kind === 'question' ? (
          <Pill
            label={
              error.skill === 'practice'
                ? '练习'
                : error.skill === 'reading'
                  ? '阅读'
                  : '听力'
            }
            tone={subjectTone}
          />
        ) : (
          <Pill label="旧卷照片" tone="yellow" icon="camera-outline" />
        )}
        {error.mastered ? (
          <Pill label="已掌握" tone="green" icon="checkmark-circle" />
        ) : (
          <Pill label={`已做错 ${error.reviewCount} 次`} tone="neutral" />
        )}
      </View>

      {error.kind === 'photo' ? (
        <>
          <CloudPhoto
            errorId={error.id}
            localUri={error.imageUri}
            hasCloud={Boolean(error.hasPhoto ?? error.fileId)}
            style={styles.photo}
            resizeMode="contain"
          />
          <Text style={styles.photoHint}>先在纸上重做这道题，再告诉家长结果。</Text>
          {error.note ? <Text style={styles.photoNote}>备注：{error.note}</Text> : null}
          {error.mastered ? (
            <Text style={styles.masteredText}>这道题已经掌握啦，不用再重做。</Text>
          ) : !submitted ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <SecondaryButton
                label="还不会"
                icon="close-circle-outline"
                onPress={() => photoAnswer(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="做对了"
                icon="checkmark-circle-outline"
                onPress={() => photoAnswer(true)}
                style={{ flex: 1 }}
              />
            </View>
          ) : (
            <View
              style={[
                styles.reviewFeedback,
                { backgroundColor: wasCorrect ? colors.greenSoft : colors.redSoft },
              ]}
            >
              <Text style={[styles.reviewFeedbackTitle, { color: wasCorrect ? colors.green : colors.red }]}>
                {wasCorrect ? '这次做对了' : '没关系，明天再来一次'}
              </Text>
              <Text style={styles.reviewFeedbackText}>
                {wasCorrect
                  ? '再连续做对 1 次，这道题就算掌握。'
                  : '先在纸上重写一遍，看看是哪一步没想明白。'}
              </Text>
            </View>
          )}
        </>
      ) : (
        <>
          {error.context ? (
            <View style={styles.contextBox}>
              <Text style={styles.contextLabel}>相关句子</Text>
              <Text style={styles.contextText}>{error.context}</Text>
            </View>
          ) : null}
          {error.audioScript ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="headset-outline" size={18} color={colors.blue} />
              <PlayButton text={error.audioScript} label="再听一遍" compact />
            </View>
          ) : null}
          <Text style={styles.reviewPrompt}>{error.prompt}</Text>
          {error.questionKind === 'choice' && error.options ? (
            <View style={{ gap: 8 }}>
              {error.options.map((option, index) => {
                const isSelected = selected === index;
                const isRight = (submitted || error.mastered) && index === error.answerIndex;
                const isWrong = submitted && isSelected && index !== error.answerIndex;
                return (
                  <Pressable
                    key={index}
                    onPress={() => {
                      if (!submitted && !error.mastered) setSelected(index);
                    }}
                    disabled={submitted || error.mastered}
                    style={({ pressed }) => [
                      styles.option,
                      isSelected && !submitted && styles.optionSelected,
                      isRight && styles.optionRight,
                      isWrong && styles.optionWrong,
                      pressed && !submitted && styles.pressed,
                    ]}
                  >
                    <Text style={styles.optionText}>{option}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <TextInput
              value={input}
              onChangeText={setInput}
              editable={!submitted && !error.mastered}
              placeholder="把答案写在这里"
              placeholderTextColor={colors.muted}
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
            />
          )}
          {!submitted && !error.mastered ? (
            <PrimaryButton
              label="提交答案"
              icon="checkmark-outline"
              onPress={submitQuestion}
              disabled={error.questionKind === 'choice' ? selected === null : !input.trim()}
            />
          ) : (
            <View
              style={[
                styles.reviewFeedback,
                { backgroundColor: error.mastered || wasCorrect ? colors.greenSoft : colors.redSoft },
              ]}
            >
              <Text
                style={[
                  styles.reviewFeedbackTitle,
                  { color: error.mastered || wasCorrect ? colors.green : colors.red },
                ]}
              >
                {error.mastered ? '已掌握' : wasCorrect ? '这次做对了' : '再想一想'}
              </Text>
              {!wasCorrect && !error.mastered ? (
                <Text style={styles.reviewFeedbackText}>
                  正确答案：{error.options?.[error.answerIndex ?? 0] ?? error.acceptable?.join(' / ') ?? ''}
                </Text>
              ) : null}
              <Text style={styles.reviewFeedbackText}>{error.explanation}</Text>
              {wasCorrect && !error.mastered ? (
                <Text style={styles.reviewFeedbackText}>再连续做对 1 次，就掌握啦。</Text>
              ) : null}
            </View>
          )}
        </>
      )}

      <CauseChips error={error} />
      {!error.mastered ? (
        <Text style={styles.streakHint}>
          {error.correctStreak > 0
            ? `已经连续做对 ${error.correctStreak} 次，再对 1 次就掌握。`
            : '做对 2 次就掌握。做错也没关系，弄懂比一次做对更重要。'}
        </Text>
      ) : null}
    </Card>
  );
}

export function ErrorReviewScreen({
  mode,
  errorId,
  taskKey,
  taskMinutes,
}: {
  mode: 'single' | 'daily';
  errorId?: string;
  taskKey?: string;
  taskMinutes?: number;
}) {
  const { errors, goBack, markTaskComplete } = useLearning();
  const [queueIds] = useState<string[]>(() => {
    if (mode === 'single') return errorId ? [errorId] : [];
    return dueErrorQueue(errors, dailyErrorLimit(taskMinutes ?? 6)).map((error) => error.id);
  });
  const [index, setIndex] = useState(0);
  const [answeredIds, setAnsweredIds] = useState<Record<string, boolean>>({});

  const total = queueIds.length;
  const required = mode === 'daily' ? Math.min(total, (taskMinutes ?? 6) >= 30 ? 3 : 1) : 1;
  const answeredCount = Object.keys(answeredIds).length;
  const currentId = queueIds[index];
  const current = errors.find((error) => error.id === currentId);
  const isAnswered = currentId ? Boolean(answeredIds[currentId]) : false;
  const allDone = total === 0 || index >= total - 1;

  const next = () => {
    if (index < total - 1) setIndex(index + 1);
  };

  const finishDaily = () => {
    if (taskKey) markTaskComplete(taskKey);
    goBack();
  };

  return (
    <Page>
      <TopBar
        title={mode === 'daily' ? '今日错题' : '错题重做'}
        subtitle={
          mode === 'daily'
            ? `${taskMinutes && taskMinutes >= 30 ? '周末整理' : '每天 5 分钟'} · 做对比速度更重要`
            : '做对 2 次，就算掌握'
        }
        onBack={goBack}
      />

      {mode === 'daily' ? (
        <View style={styles.dailyHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.dailyTitle}>
              {total === 0 ? '今天没有待重做的错题' : `今天先做 ${total} 道错题`}
            </Text>
            <Text style={styles.dailySub}>
              {total === 0
                ? '都掌握啦，或者还没有录入错题。'
                : `已经完成 ${answeredCount} / ${required} 道，做对 2 次就能掌握。`}
            </Text>
          </View>
          <IconBubble name="refresh-outline" tone="purple" size={44} />
        </View>
      ) : null}

      {total === 0 ? (
        <EmptyState
          icon="checkmark-done-outline"
          title="今天没有待重做的错题"
          description="可能都掌握啦，或者还没有录入错题。"
          actionLabel={mode === 'daily' ? '完成今日错题复习' : '返回错题本'}
          onAction={mode === 'daily' ? finishDaily : goBack}
        />
      ) : !current ? (
        <EmptyState
          icon="help-circle-outline"
          title="这道错题找不到了"
          description="可能已经被删除了。"
          actionLabel="返回"
          onAction={goBack}
        />
      ) : (
        <>
          <View style={styles.reviewProgress}>
            <Text style={styles.reviewProgressText}>
              第 {index + 1} / {total} 道
            </Text>
            <View style={{ flex: 1 }}>
              <View style={styles.reviewTrack}>
                <View
                  style={[
                    styles.reviewFill,
                    { width: `${Math.round(((index + (isAnswered ? 1 : 0)) / total) * 100)}%` },
                  ]}
                />
              </View>
            </View>
          </View>

          <ErrorReviewBody
            error={current}
            onAnswered={(correct) => {
              if (!currentId) return;
              setAnsweredIds((prev) => ({ ...prev, [currentId]: true }));
            }}
          />

          <View style={{ marginTop: 16, gap: 10 }}>
            {mode === 'daily' ? (
              <>
                {answeredCount >= required && total > 0 ? (
                  <PrimaryButton
                    label="完成今日错题复习"
                    icon="checkmark"
                    onPress={finishDaily}
                  />
                ) : null}
                {!allDone && isAnswered ? (
                  <SecondaryButton label="下一道错题" icon="arrow-forward" onPress={next} />
                ) : null}
                {!allDone && !isAnswered ? (
                  <Text style={styles.finishHint}>先把这一道重做完，再继续下一道。</Text>
                ) : null}
              </>
            ) : (
              <SecondaryButton label="返回错题本" icon="arrow-back" onPress={goBack} />
            )}
          </View>
        </>
      )}
    </Page>
  );
}

export function AddPhotoScreen() {
  const { addPhotoError, goBack, showToast } = useLearning();
  const [uri, setUri] = useState<string | null>(null);
  const [subject, setSubject] = useState<Subject>('chinese');
  const [cause, setCause] = useState<ErrorCause | null>(null);
  const [sourceLabel, setSourceLabel] = useState('旧卷错题');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const pick = async (source: 'camera' | 'library') => {
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          showToast('需要相机权限才能拍照');
          return;
        }
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          showToast('需要相册权限才能选照片');
          return;
        }
      }
      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.7,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.7,
            });
      if (!result.canceled && result.assets[0]?.uri) {
        setUri(result.assets[0].uri);
      }
    } catch (error) {
      console.warn('image picker failed', error);
      showToast('打开相机或相册失败，请再试一次');
    }
  };

  const save = async () => {
    if (!uri || !cause || saving) return;
    setSaving(true);
    try {
      await addPhotoError({ uri, subject, cause, sourceLabel, note } satisfies PhotoDraft);
      goBack();
    } catch (error) {
      console.warn('save photo failed', error);
      showToast('保存失败，请再试一次');
    } finally {
      setSaving(false);
    }
  };

  const canSave = Boolean(uri && cause) && !saving;

  return (
    <Page>
      <TopBar title="添加旧卷错题" subtitle="拍照 / 从相册选" onBack={goBack} />
      <Card tone="yellow" style={{ marginBottom: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="information-circle-outline" size={20} color={colors.yellow} />
          <Text style={styles.addPhotoTip}>
            有空白卷就拍空白卷；只有写过的卷子，拍照时先用白纸遮住答案，再拍题目。
          </Text>
        </View>
      </Card>

      {uri ? (
        <Card style={{ marginBottom: 14 }}>
          <Image source={{ uri }} style={styles.photoPreview} resizeMode="contain" />
        </Card>
      ) : (
        <View style={styles.photoEmpty}>
          <Icon name="camera-outline" size={32} color={colors.muted} />
          <Text style={styles.photoEmptyText}>还没有照片</Text>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 16 }}>
        <PrimaryButton label="拍照" icon="camera-outline" onPress={() => pick('camera')} style={{ flex: 1 }} />
        <SecondaryButton label="从相册选" icon="images-outline" onPress={() => pick('library')} style={{ flex: 1 }} />
      </View>

      <Card>
        <Text style={styles.formLabel}>科目</Text>
        <View style={styles.formChipRow}>
          {(['chinese', 'english'] as Subject[]).map((item) => (
            <FilterChip
              key={item}
              label={item === 'chinese' ? '语文' : '英语'}
              active={subject === item}
              onPress={() => setSubject(item)}
            />
          ))}
        </View>

        <Text style={styles.formLabel}>这道题为什么错？（必选）</Text>
        <View style={styles.formChipRow}>
          {(['不会', '审题错', '粗心', '没做完'] as ErrorCause[]).map((item) => (
            <FilterChip
              key={item}
              label={item}
              active={cause === item}
              onPress={() => setCause(item)}
            />
          ))}
        </View>

        <Text style={styles.formLabel}>来源</Text>
        <TextInput
          value={sourceLabel}
          onChangeText={setSourceLabel}
          placeholder="例如：第三单元测试 / 练习册第 12 页"
          placeholderTextColor={colors.muted}
          style={styles.formInput}
        />

        <Text style={styles.formLabel}>备注（可选）</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="例如：老师讲过的同类题"
          placeholderTextColor={colors.muted}
          style={[styles.formInput, { minHeight: 74 }]}
          multiline
          textAlignVertical="top"
        />
      </Card>

      <PrimaryButton
        label={saving ? '保存中…' : '保存到错题本'}
        icon="checkmark"
        onPress={save}
        disabled={!canSave}
        style={{ marginTop: 18 }}
      />
      {!cause && uri ? <Text style={styles.finishHint}>请选择这道题的错因。</Text> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  pageHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 6, flexWrap: 'wrap' },
  pageTitle: { fontSize: 28, fontWeight: '900', color: colors.ink },
  pageSub: { fontSize: 13, color: colors.muted, marginTop: 4, lineHeight: 20 },
  summaryCard: { flexDirection: 'row', alignItems: 'center', marginTop: 16, paddingVertical: 18 },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryNumber: { fontSize: 30, fontWeight: '900', color: colors.ink },
  summaryLabel: { fontSize: 12, color: colors.muted, marginTop: 3 },
  summaryDivider: { width: 1, height: 34, backgroundColor: colors.line },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F0EBE1',
  },
  filterChipOn: { backgroundColor: colors.green },
  filterChipText: { fontSize: 13, color: colors.inkSoft, fontWeight: '700' },
  filterChipTextOn: { color: colors.white },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F0E8DC',
  },
  thumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: '#F3EEE5' },
  errorTitle: { fontSize: 15, lineHeight: 22, color: colors.ink, fontWeight: '800', marginTop: 6 },
  errorMeta: { fontSize: 12, color: colors.muted, marginTop: 4 },
  causeWrap: { marginTop: 4 },
  causeLabel: { fontSize: 12, color: colors.muted, fontWeight: '700', marginBottom: 6 },
  causeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  causeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F0EBE1',
  },
  causeChipOn: { backgroundColor: colors.green },
  causeChipText: { fontSize: 13, color: colors.inkSoft, fontWeight: '700' },
  causeChipTextOn: { color: colors.white },
  photo: { width: '100%', height: 300, borderRadius: 16, backgroundColor: '#F3EEE5' },
  photoHint: { fontSize: 14, color: colors.inkSoft, lineHeight: 22, fontWeight: '700' },
  photoNote: { fontSize: 13, color: colors.muted, lineHeight: 21 },
  masteredText: { fontSize: 14, color: colors.green, fontWeight: '800' },
  reviewFeedback: { borderRadius: 14, padding: 13 },
  reviewFeedbackTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  reviewFeedbackText: { fontSize: 13, lineHeight: 21, color: colors.inkSoft, marginTop: 3 },
  contextBox: {
    backgroundColor: '#FBF7EF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  contextLabel: { fontSize: 12, fontWeight: '800', color: colors.muted, marginBottom: 5 },
  contextText: { fontSize: 14, lineHeight: 23, color: colors.inkSoft },
  reviewPrompt: { fontSize: 18, fontWeight: '800', color: colors.ink, lineHeight: 29 },
  option: {
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: '#FBF8F2',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  optionSelected: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  optionRight: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  optionWrong: { borderColor: colors.red, backgroundColor: colors.redSoft },
  optionText: { fontSize: 15, lineHeight: 23, color: colors.ink, fontWeight: '600' },
  input: {
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: '#FBF8F2',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    color: colors.ink,
  },
  streakHint: { fontSize: 12, color: colors.muted, lineHeight: 20, textAlign: 'center' },
  dailyHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    marginBottom: 6,
  },
  dailyTitle: { fontSize: 20, fontWeight: '900', color: colors.ink },
  dailySub: { fontSize: 13, color: colors.inkSoft, lineHeight: 21, marginTop: 4 },
  reviewProgress: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  reviewProgressText: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  reviewTrack: {
    height: 7,
    backgroundColor: '#EEE7DB',
    borderRadius: 10,
    overflow: 'hidden',
  },
  reviewFill: { height: 7, backgroundColor: colors.green, borderRadius: 10 },
  finishHint: { fontSize: 12, color: colors.muted, textAlign: 'center', lineHeight: 20 },
  addPhotoTip: { flex: 1, fontSize: 13, color: colors.inkSoft, lineHeight: 21, fontWeight: '600' },
  photoPreview: { width: '100%', height: 300, borderRadius: 16, backgroundColor: '#F3EEE5' },
  photoEmpty: {
    height: 180,
    borderRadius: 22,
    backgroundColor: '#FBF7EF',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#D8CEBE',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  photoEmptyText: { fontSize: 14, color: colors.muted, fontWeight: '700' },
  formLabel: { fontSize: 13, color: colors.inkSoft, fontWeight: '800', marginTop: 12, marginBottom: 8 },
  formChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  formInput: {
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: '#FBF8F2',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.ink,
  },
});
