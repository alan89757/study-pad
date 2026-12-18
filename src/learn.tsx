import {
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
} from 'expo-audio';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useLearning } from './store';
import { checkFill } from './logic';
import { colors, radii, toneMap } from './theme';
import type {
  FlowQuestion,
  FlowResult,
  ReadingPart,
  Skill,
  Subject,
} from './types';
import {
  Card,
  Icon,
  Pill,
  PrimaryButton,
  ProgressBar,
  ScoreBanner,
  SecondaryButton,
  SubjectPill,
  Toast,
} from './ui';
import { AUDIO_BY_HASH } from './audioMap';
import { textHash } from './textHash';

let englishPlayer: ReturnType<typeof createAudioPlayer> | null = null;

function getEnglishPlayer() {
  if (!englishPlayer) {
    englishPlayer = createAudioPlayer(null);
  }
  return englishPlayer;
}

export function speakEnglish(text: string, slow: boolean) {
  const bundled = AUDIO_BY_HASH[textHash(text)];
  if (bundled) {
    try {
      Speech.stop();
      const player = getEnglishPlayer();
      try {
        player.pause();
      } catch {
        // ignore pause errors on a fresh player
      }
      player.replace(bundled);
      try {
        player.setPlaybackRate(slow ? 0.78 : 1.0);
      } catch {
        // playback rate can be applied after the source is ready
      }
      player.seekTo(0).catch(() => undefined);
      player.play();
      return;
    } catch (error) {
      console.warn('bundled audio playback failed, falling back to TTS', error);
    }
  }
  Speech.stop();
  Speech.speak(text, {
    language: 'en-US',
    rate: slow ? 0.62 : 0.8,
    pitch: 1.0,
  });
}

export function stopSpeaking() {
  Speech.stop();
  if (englishPlayer) {
    try {
      englishPlayer.pause();
    } catch {
      // ignore
    }
  }
}

export function PlayButton({
  text,
  label = '播放',
  compact = false,
}: {
  text?: string;
  label?: string;
  compact?: boolean;
}) {
  const { state } = useLearning();
  if (!text) return null;
  return (
    <Pressable
      onPress={() => speakEnglish(text, state.settings.ttsSlow)}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.playButton,
        compact && styles.playButtonCompact,
        pressed && styles.pressed,
      ]}
    >
      <Icon name="volume-medium" size={compact ? 16 : 18} color={colors.blue} />
      <Text style={[styles.playButtonText, compact && { fontSize: 13 }]}>{label}</Text>
    </Pressable>
  );
}

export function ReadingBody({ parts }: { parts: ReadingPart[] }) {
  return (
    <View>
      {parts.map((part, partIndex) => (
        <View key={partIndex} style={partIndex > 0 ? styles.partGap : undefined}>
          {part.heading ? <Text style={styles.partHeading}>{part.heading}</Text> : null}
          {part.lines.map((line, lineIndex) =>
            line.trim() === '' ? (
              <View key={lineIndex} style={{ height: 8 }} />
            ) : (
              <Text
                key={lineIndex}
                style={part.heading ? styles.poemLine : styles.passageParagraph}
              >
                {line}
              </Text>
            ),
          )}
        </View>
      ))}
    </View>
  );
}

function optionLetter(index: number) {
  return ['A', 'B', 'C', 'D', 'E', 'F'][index] ?? String(index + 1);
}

export interface QuestionFlowProps {
  questions: FlowQuestion[];
  contentId: string;
  sessionTitle: string;
  sessionSubject: Subject | 'mixed';
  sessionSkill: Skill;
  passage?: { title: string; parts: ReadingPart[] };
}

export function QuestionFlow({
  questions,
  contentId,
  sessionTitle,
  sessionSubject,
  sessionSkill,
  passage,
}: QuestionFlowProps) {
  const {
    state,
    addQuestionError,
    finishSession,
    goBack,
    setTab,
    showToast,
  } = useLearning();
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [input, setInput] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [showReference, setShowReference] = useState(false);
  const [selfPassed, setSelfPassed] = useState<boolean | null>(null);
  const [showPassage, setShowPassage] = useState(false);
  const [result, setResult] = useState<FlowResult | null>(null);
  const tally = useRef({ autoCorrect: 0, autoTotal: 0, shortTotal: 0, shortPassed: 0 });

  useEffect(
    () => () => {
      stopSpeaking();
    },
    [],
  );

  const question = questions[index];
  const isLast = index === questions.length - 1;
  const isShort = question.kind === 'short';
  const isChoice = question.kind === 'choice';
  const isFill = question.kind === 'fill';

  const objectiveCorrect = isChoice
    ? selected === question.answerIndex
    : isFill
      ? checkFill(input, question.acceptable)
      : false;

  const canSubmit = isChoice
    ? selected !== null
    : isFill
      ? input.trim().length > 0
      : input.trim().length > 0;

  const resetQuestion = () => {
    setSelected(null);
    setInput('');
    setSubmitted(false);
    setShowReference(false);
    setSelfPassed(null);
    setShowPassage(false);
  };

  const submitObjective = () => {
    if (submitted || !canSubmit) return;
    setSubmitted(true);
    tally.current.autoTotal += 1;
    if (objectiveCorrect) {
      tally.current.autoCorrect += 1;
    } else {
      addQuestionError(question);
    }
  };

  const assessShort = (passed: boolean) => {
    if (submitted) return;
    setSelfPassed(passed);
    setSubmitted(true);
    tally.current.shortTotal += 1;
    if (passed) tally.current.shortPassed += 1;
  };

  const next = () => {
    if (!submitted) return;
    if (isLast) {
      const finalResult: FlowResult = { ...tally.current };
      setResult(finalResult);
      finishSession({
        contentId,
        title: sessionTitle,
        subject: sessionSubject,
        skill: sessionSkill,
        correct: finalResult.autoCorrect,
        total: finalResult.autoTotal,
        shortTotal: finalResult.shortTotal,
        shortPassed: finalResult.shortPassed,
      });
      return;
    }
    setIndex(index + 1);
    resetQuestion();
  };

  if (result) {
    const wrongCount = result.autoTotal - result.autoCorrect;
    return (
      <View>
        <Card style={{ marginTop: 8 }}>
          <View style={{ alignItems: 'center' }}>
            <Pill label="本轮完成" tone="green" icon="checkmark-circle" />
            <Text style={styles.doneTitle}>{sessionTitle}</Text>
            <Text style={styles.doneSub}>
              {result.autoTotal + result.shortTotal > 0
                ? '认真做完就是进步。做错的题已经帮你收进错题本。'
                : '认真做完就是进步。'}
            </Text>
          </View>
        </Card>
        {result.autoTotal > 0 ? (
          <View style={{ marginTop: 14 }}>
            <ScoreBanner correct={result.autoCorrect} total={result.autoTotal} label="客观题正确率" />
          </View>
        ) : null}
        {result.shortTotal > 0 ? (
          <Card style={{ marginTop: 14 }}>
            <Text style={styles.summaryTitle}>简答题自评</Text>
            <Text style={styles.summaryText}>
              {result.shortTotal} 道简答题中，你觉得答到了要点的有 {result.shortPassed} 道。
            </Text>
            <Text style={styles.summaryHint}>简答题不用和别人比，能说出理由就很好。</Text>
          </Card>
        ) : null}
        {wrongCount > 0 && state.settings.autoCollectErrors ? (
          <Card tone="yellow" style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="bookmark" size={18} color={colors.yellow} />
              <Text style={styles.noteText}>做错的 {wrongCount} 道题已自动收入错题本。</Text>
            </View>
          </Card>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 22 }}>
          <SecondaryButton
            label="去错题本"
            icon="albums-outline"
            onPress={() => setTab('errors')}
            style={{ flex: 1 }}
          />
          <PrimaryButton label="完成" icon="checkmark" onPress={goBack} style={{ flex: 1 }} />
        </View>
      </View>
    );
  }

  return (
    <View>
      <View style={styles.flowTop}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <SubjectPill subject={sessionSubject === 'mixed' ? 'mixed' : sessionSubject} />
          <Text style={styles.flowCount}>
            第 {index + 1} / {questions.length} 题
          </Text>
        </View>
        <ProgressBar value={(index + (submitted ? 1 : 0)) / questions.length} tone={colors.green} />
      </View>

      {passage ? (
        <Pressable
          onPress={() => setShowPassage((value) => !value)}
          style={({ pressed }) => [styles.passageToggle, pressed && styles.pressed]}
        >
          <Icon name="reader-outline" size={17} color={colors.green} />
          <Text style={styles.passageToggleText}>{showPassage ? '收起原文' : '再看原文'}</Text>
          <Icon name={showPassage ? 'chevron-up' : 'chevron-down'} size={16} color={colors.green} />
        </Pressable>
      ) : null}

      {showPassage && passage ? (
        <Card style={{ marginBottom: 14 }}>
          <Text style={styles.passageTitle}>{passage.title}</Text>
          <ReadingBody parts={passage.parts} />
        </Card>
      ) : null}

      <Card>
        {question.audioScript ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Icon name="headset-outline" size={18} color={colors.blue} />
              <Text style={styles.audioHint}>先听，再选</Text>
            </View>
            <PlayButton text={question.audioScript} label="播放录音" compact />
          </View>
        ) : null}

        {question.context ? (
          <View style={styles.contextBox}>
            <Text style={styles.contextLabel}>相关句子</Text>
            <Text style={styles.contextText}>{question.context}</Text>
          </View>
        ) : null}

        <Text style={styles.questionPrompt}>{question.prompt}</Text>

        {isChoice && question.options ? (
          <View style={{ marginTop: 14, gap: 9 }}>
            {question.options.map((option, optionIndex) => {
              const isSelected = selected === optionIndex;
              const isRight = submitted && optionIndex === question.answerIndex;
              const isWrongSelected = submitted && isSelected && optionIndex !== question.answerIndex;
              return (
                <Pressable
                  key={optionIndex}
                  onPress={() => {
                    if (!submitted) setSelected(optionIndex);
                  }}
                  disabled={submitted}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => [
                    styles.option,
                    isSelected && !submitted && styles.optionSelected,
                    isRight && styles.optionRight,
                    isWrongSelected && styles.optionWrong,
                    pressed && !submitted && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.optionLetter,
                      isSelected && !submitted && styles.optionLetterSelected,
                      isRight && styles.optionLetterRight,
                      isWrongSelected && styles.optionLetterWrong,
                    ]}
                  >
                    <Text
                      style={[
                        styles.optionLetterText,
                        (isSelected || isRight || isWrongSelected) && { color: colors.white },
                      ]}
                    >
                      {optionLetter(optionIndex)}
                    </Text>
                  </View>
                  <Text style={styles.optionText}>{option}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {isFill ? (
          <TextInput
            value={input}
            onChangeText={setInput}
            editable={!submitted}
            placeholder="把答案写在这里"
            placeholderTextColor={colors.muted}
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
          />
        ) : null}

        {isShort ? (
          <TextInput
            value={input}
            onChangeText={setInput}
            editable={!submitted}
            placeholder="先自己写一写，再对照参考"
            placeholderTextColor={colors.muted}
            style={[styles.input, styles.shortInput]}
            multiline
            textAlignVertical="top"
          />
        ) : null}

        {isShort && showReference && !submitted ? (
          <View style={styles.referenceBox}>
            <Text style={styles.referenceLabel}>参考答案</Text>
            <Text style={styles.referenceText}>{question.reference ?? '言之有理即可。'}</Text>
            <Text style={styles.referenceHint}>对照参考答案，给自己评一评：</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <SecondaryButton
                label="答到了要点"
                icon="checkmark-circle-outline"
                onPress={() => assessShort(true)}
                style={{ flex: 1 }}
                compact
              />
              <SecondaryButton
                label="还差一点"
                icon="alert-circle-outline"
                onPress={() => assessShort(false)}
                style={{ flex: 1 }}
                compact
              />
            </View>
          </View>
        ) : null}

        {isShort && submitted && selfPassed !== null ? (
          <View style={[styles.referenceBox, { backgroundColor: toneMap[selfPassed ? 'green' : 'orange'].bg }]}>
            <Text style={[styles.referenceLabel, { color: toneMap[selfPassed ? 'green' : 'orange'].fg }]}>
              参考答案
            </Text>
            <Text style={styles.referenceText}>{question.reference ?? '言之有理即可。'}</Text>
            <Text style={[styles.selfNote, { color: toneMap[selfPassed ? 'green' : 'orange'].fg }]}>
              {selfPassed ? '很好，你抓住了要点。' : '没关系，把参考答案读一遍，再补充到自己的答案里。'}
            </Text>
          </View>
        ) : null}

        {submitted && !isShort ? (
          <View
            style={[
              styles.feedback,
              { backgroundColor: objectiveCorrect ? colors.greenSoft : colors.redSoft },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon
                name={objectiveCorrect ? 'checkmark-circle' : 'close-circle'}
                size={19}
                color={objectiveCorrect ? colors.green : colors.red}
              />
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: '800',
                  color: objectiveCorrect ? colors.green : colors.red,
                }}
              >
                {objectiveCorrect ? '答对了' : '再想一想'}
              </Text>
            </View>
            {!objectiveCorrect && isFill ? (
              <Text style={styles.answerLine}>参考答案：{question.acceptable?.join(' / ') ?? ''}</Text>
            ) : null}
            {!objectiveCorrect && isChoice && question.options ? (
              <Text style={styles.answerLine}>
                正确答案：{optionLetter(question.answerIndex ?? 0)}. {question.options[question.answerIndex ?? 0]}
              </Text>
            ) : null}
            <Text style={styles.explanation}>{question.explanation}</Text>
            {!objectiveCorrect && state.settings.autoCollectErrors ? (
              <Text style={styles.collectedNote}>已收入错题本，之后还会再见到它。</Text>
            ) : null}
          </View>
        ) : null}

        {isShort && submitted && selfPassed !== null ? (
          <View style={styles.feedback}>
            <Text style={styles.explanation}>{question.explanation}</Text>
          </View>
        ) : null}

        <View style={{ marginTop: 18, gap: 10 }}>
          {isShort && !showReference && !submitted ? (
            <PrimaryButton
              label="对照参考"
              icon="reader-outline"
              onPress={() => setShowReference(true)}
              disabled={!input.trim()}
            />
          ) : null}
          {!isShort && !submitted ? (
            <PrimaryButton
              label="提交答案"
              icon="checkmark-outline"
              onPress={submitObjective}
              disabled={!canSubmit}
            />
          ) : null}
          {submitted ? (
            <PrimaryButton label={isLast ? '查看结果' : '下一题'} icon="arrow-forward" onPress={next} />
          ) : null}
        </View>
      </Card>

      {isShort && showReference && !submitted ? (
        <Text style={styles.shortTip}>先自己写，再看参考答案。自己评一评，不用怕写得不完美。</Text>
      ) : null}
    </View>
  );
}

export function RecordButton() {
  const { showToast } = useLearning();
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    directory: 'document',
  });
  const recorderState = useAudioRecorderState(recorder);
  const [uri, setUri] = useState<string | null>(null);
  const player = useAudioPlayer(uri);

  const startRecording = async () => {
    try {
      stopSpeaking();
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        showToast('需要麦克风权限才能录音');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setUri(null);
    } catch (error) {
      console.warn('start recording failed', error);
      showToast('录音启动失败，可以先用“大声读”完成');
    }
  };

  const stopRecording = async () => {
    try {
      await recorder.stop();
      setUri(recorder.uri);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    } catch (error) {
      console.warn('stop recording failed', error);
      showToast('录音保存失败');
    }
  };

  const playRecording = async () => {
    if (!uri) return;
    try {
      stopSpeaking();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      player.seekTo(0);
      player.play();
    } catch (error) {
      console.warn('play recording failed', error);
    }
  };

  return (
    <View style={styles.recorder}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
        <View style={styles.recorderDot} />
        <Text style={styles.recorderHint}>
          {recorderState.isRecording
            ? `正在录音 ${Math.floor(recorderState.durationMillis / 1000)} 秒`
            : uri
              ? '录音已保存在这台平板上'
              : '录音可选，不录也能完成'}
        </Text>
      </View>
      {recorderState.isRecording ? (
        <SecondaryButton label="停止" icon="stop-circle-outline" onPress={stopRecording} compact />
      ) : (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {uri ? (
            <SecondaryButton label="回放" icon="play-circle-outline" onPress={playRecording} compact />
          ) : null}
          <SecondaryButton label="录音" icon="mic-outline" onPress={startRecording} compact />
        </View>
      )}
    </View>
  );
}

export function FlowToast() {
  const { toast } = useLearning();
  return <Toast message={toast} />;
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  playButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.blueSoft,
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 999,
  },
  playButtonCompact: { paddingVertical: 7, paddingHorizontal: 11 },
  playButtonText: { color: colors.blue, fontSize: 14, fontWeight: '800' },
  partGap: { marginTop: 18 },
  partHeading: { fontSize: 18, fontWeight: '800', color: colors.ink, marginBottom: 8 },
  poemLine: { fontSize: 16, lineHeight: 29, color: colors.ink },
  passageParagraph: { fontSize: 16, lineHeight: 29, color: colors.ink, marginBottom: 12 },
  flowTop: { marginTop: 8, marginBottom: 14, gap: 8 },
  flowCount: { fontSize: 13, color: colors.muted, fontWeight: '700' },
  passageToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.greenSoft,
    marginBottom: 12,
  },
  passageToggleText: { color: colors.green, fontWeight: '800', fontSize: 14 },
  passageTitle: { fontSize: 20, fontWeight: '800', color: colors.ink, marginBottom: 10 },
  audioHint: { fontSize: 14, color: colors.blue, fontWeight: '700' },
  contextBox: {
    backgroundColor: '#FBF7EF',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  contextLabel: { fontSize: 12, fontWeight: '800', color: colors.muted, marginBottom: 5 },
  contextText: { fontSize: 14, lineHeight: 23, color: colors.inkSoft },
  questionPrompt: { fontSize: 18, fontWeight: '800', color: colors.ink, lineHeight: 29 },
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
  optionSelected: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  optionRight: { borderColor: colors.green, backgroundColor: colors.greenSoft },
  optionWrong: { borderColor: colors.red, backgroundColor: colors.redSoft },
  optionLetter: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFE8DC',
  },
  optionLetterSelected: { backgroundColor: colors.green },
  optionLetterRight: { backgroundColor: colors.green },
  optionLetterWrong: { backgroundColor: colors.red },
  optionLetterText: { fontSize: 13, fontWeight: '900', color: colors.inkSoft },
  optionText: { flex: 1, fontSize: 16, lineHeight: 24, color: colors.ink, fontWeight: '600' },
  input: {
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: '#FBF8F2',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    color: colors.ink,
  },
  shortInput: { minHeight: 110, lineHeight: 26 },
  referenceBox: {
    marginTop: 14,
    backgroundColor: colors.greenSoft,
    borderRadius: 14,
    padding: 14,
  },
  referenceLabel: { fontSize: 13, fontWeight: '800', color: colors.green, marginBottom: 6 },
  referenceText: { fontSize: 15, lineHeight: 25, color: colors.ink },
  referenceHint: { fontSize: 13, color: colors.inkSoft, marginTop: 10 },
  selfNote: { fontSize: 13, lineHeight: 20, marginTop: 8, fontWeight: '700' },
  feedback: { marginTop: 16, backgroundColor: '#FBF7EF', borderRadius: 14, padding: 14 },
  answerLine: { fontSize: 14, lineHeight: 22, color: colors.ink, fontWeight: '700', marginTop: 8 },
  explanation: { fontSize: 14, lineHeight: 23, color: colors.inkSoft, marginTop: 8 },
  collectedNote: { fontSize: 12, color: colors.muted, marginTop: 8 },
  shortTip: { fontSize: 13, color: colors.muted, lineHeight: 20, marginTop: 12, textAlign: 'center' },
  doneTitle: { fontSize: 22, fontWeight: '800', color: colors.ink, marginTop: 12, textAlign: 'center' },
  doneSub: { fontSize: 14, lineHeight: 22, color: colors.inkSoft, marginTop: 6, textAlign: 'center' },
  summaryTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  summaryText: { fontSize: 15, lineHeight: 24, color: colors.inkSoft, marginTop: 6 },
  summaryHint: { fontSize: 13, color: colors.muted, marginTop: 6 },
  noteText: { flex: 1, fontSize: 14, lineHeight: 21, color: colors.inkSoft, fontWeight: '600' },
  recorder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8F3E8',
    borderRadius: 16,
    padding: 12,
    marginTop: 16,
    flexWrap: 'wrap',
  },
  recorderDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.red },
  recorderHint: { fontSize: 13, color: colors.inkSoft, flex: 1, lineHeight: 18 },
});
