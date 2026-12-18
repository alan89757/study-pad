import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import {
  chineseReadings,
  chineseWriting,
  englishListening,
  englishSpeaking,
  microTasks,
  unit1,
} from '../content';
import { hasDoneContentOnDate } from '../logic';
import { PlayButton } from '../learn';
import { useLearning } from '../store';
import { colors, radii, type Tone } from '../theme';
import {
  Card,
  IconBubble,
  Page,
  Pill,
  PressableCard,
  SectionTitle,
  type IconName,
} from '../ui';

function DonePill({ done }: { done: boolean }) {
  return done ? <Pill label="今天已完成" tone="green" icon="checkmark-circle" /> : null;
}

function gridWidth(twoCol: boolean) {
  return twoCol ? '48.5%' : '100%';
}

export function ChineseScreen() {
  const { state, today, openScreen } = useLearning();
  const { width } = useWindowDimensions();
  const twoCol = width >= 760;

  const done = (id: string) => hasDoneContentOnDate(state, today, id);

  return (
    <Page withTabBar>
      <Text style={styles.pageTitle}>语文</Text>
      <Card tone="orange" style={styles.hero}>
        <Text style={styles.heroKicker}>{unit1.chinese.kicker}</Text>
        <Text style={styles.heroTitle}>{unit1.chinese.label}</Text>
        <Text style={styles.heroDesc}>{unit1.chinese.description}</Text>
        <Pill label={unit1.chinese.focus} tone="orange" icon="sparkles-outline" />
      </Card>

      <SectionTitle title="阅读" caption="边读边想象画面，读完再答题" />
      <View style={styles.grid}>
        {chineseReadings.map((reading) => (
          <PressableCard
            key={reading.id}
            onPress={() => openScreen({ type: 'reading', id: reading.id })}
            style={[styles.itemCard, { width: gridWidth(twoCol) }]}
          >
            <View style={styles.itemTop}>
              <IconBubble name="book-outline" tone="orange" size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{reading.title}</Text>
                <Text style={styles.itemSub}>{reading.subtitle}</Text>
              </View>
            </View>
            <View style={styles.itemMeta}>
              <Text style={styles.itemMetaText}>{reading.tag}</Text>
              <Text style={styles.itemMetaText}>{reading.minutes} 分钟</Text>
              <Text style={styles.itemMetaText}>{reading.questions.length} 题</Text>
            </View>
            <DonePill done={done(reading.id)} />
          </PressableCard>
        ))}
      </View>

      <SectionTitle title="习作" caption="在纸上写，写完按清单检查" />
      <PressableCard
        onPress={() => openScreen({ type: 'writing', id: chineseWriting.id })}
        style={styles.featureCard}
      >
        <View style={styles.itemTop}>
          <IconBubble name="create-outline" tone="purple" size={46} />
          <View style={{ flex: 1 }}>
            <Text style={styles.itemTitle}>{chineseWriting.title}</Text>
            <Text style={styles.itemSub}>{chineseWriting.subtitle}</Text>
          </View>
        </View>
        <Text style={styles.featureText}>{chineseWriting.prompt}</Text>
        <View style={styles.itemMeta}>
          <Text style={styles.itemMetaText}>{chineseWriting.minutes} 分钟</Text>
          <Text style={styles.itemMetaText}>{chineseWriting.steps.length} 步引导</Text>
          <Text style={styles.itemMetaText}>{chineseWriting.checklist.length} 条检查</Text>
        </View>
        <DonePill done={done(chineseWriting.id)} />
      </PressableCard>

      <SectionTitle title="微写作" caption="周中每天 12 分钟，写片段、列提纲" />
      <View style={styles.grid}>
        {microTasks.map((task) => (
          <PressableCard
            key={task.id}
            onPress={() => openScreen({ type: 'micro', id: task.id })}
            style={[styles.itemCard, { width: gridWidth(twoCol) }]}
          >
            <View style={styles.itemTop}>
              <IconBubble name="pencil-outline" tone="purple" size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{task.title}</Text>
                <Text style={styles.itemSub}>{task.subtitle}</Text>
              </View>
            </View>
            <View style={styles.itemMeta}>
              <Text style={styles.itemMetaText}>{task.minutes} 分钟</Text>
              <Text style={styles.itemMetaText}>{task.steps.length} 步</Text>
            </View>
            <DonePill done={done(task.id)} />
          </PressableCard>
        ))}
      </View>
    </Page>
  );
}

export function EnglishScreen() {
  const { state, today, openScreen } = useLearning();
  const { width } = useWindowDimensions();
  const twoCol = width >= 760;
  const done = (id: string) => hasDoneContentOnDate(state, today, id);

  return (
    <Page withTabBar>
      <Text style={styles.pageTitle}>英语</Text>
      <Card tone="blue" style={styles.hero}>
        <Text style={styles.heroKicker}>{unit1.english.kicker}</Text>
        <Text style={styles.heroTitle}>{unit1.english.label}</Text>
        <Text style={styles.heroDesc}>{unit1.english.description}</Text>
        <Pill label={unit1.english.focus} tone="blue" icon="headset-outline" />
      </Card>

      <SectionTitle title="本单元句型" caption="听一听，说一说" />
      <Card>
        {unit1.english.structures.map((sentence) => (
          <View key={sentence} style={styles.sentenceRow}>
            <Text style={styles.sentenceText}>{sentence}</Text>
            <PlayButton text={sentence} label="听" compact />
          </View>
        ))}
      </Card>

      <SectionTitle title="听力" caption="先听再选，可以重听" />
      <View style={styles.grid}>
        {englishListening.map((set) => (
          <PressableCard
            key={set.id}
            onPress={() => openScreen({ type: 'listening', id: set.id })}
            style={[styles.itemCard, { width: gridWidth(twoCol) }]}
          >
            <View style={styles.itemTop}>
              <IconBubble name="headset-outline" tone="blue" size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{set.title}</Text>
                <Text style={styles.itemSub}>{set.subtitle}</Text>
              </View>
            </View>
            <View style={styles.itemMeta}>
              <Text style={styles.itemMetaText}>{set.items.length} 题</Text>
              <Text style={styles.itemMetaText}>{set.minutes} 分钟</Text>
            </View>
            <DonePill done={done(set.id)} />
          </PressableCard>
        ))}
      </View>

      <SectionTitle title="口语" caption="听示范、跟读、录音回放" />
      <View style={styles.grid}>
        {englishSpeaking.map((task) => (
          <PressableCard
            key={task.id}
            onPress={() => openScreen({ type: 'speaking', id: task.id })}
            style={[styles.itemCard, { width: gridWidth(twoCol) }]}
          >
            <View style={styles.itemTop}>
              <IconBubble name="mic-outline" tone="green" size={40} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemTitle}>{task.title}</Text>
                <Text style={styles.itemSub}>{task.subtitle}</Text>
              </View>
            </View>
            <View style={styles.itemMeta}>
              <Text style={styles.itemMetaText}>{task.lines.length} 句</Text>
              <Text style={styles.itemMetaText}>{task.minutes} 分钟</Text>
            </View>
            <DonePill done={done(task.id)} />
          </PressableCard>
        ))}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  pageTitle: { fontSize: 28, fontWeight: '900', color: colors.ink, marginTop: 6, marginBottom: 12 },
  hero: { padding: 20, marginBottom: 4 },
  heroKicker: { fontSize: 12, fontWeight: '800', color: colors.inkSoft, letterSpacing: 0.5 },
  heroTitle: { fontSize: 21, fontWeight: '900', color: colors.ink, marginTop: 5 },
  heroDesc: { fontSize: 14, lineHeight: 22, color: colors.inkSoft, marginTop: 7, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  itemCard: { padding: 14, gap: 10 },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, lineHeight: 23 },
  itemSub: { fontSize: 12, color: colors.muted, marginTop: 2, lineHeight: 18 },
  itemMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 2 },
  itemMetaText: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  featureCard: { padding: 16, gap: 12 },
  featureText: { fontSize: 14, lineHeight: 22, color: colors.inkSoft },
  sentenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  sentenceText: { flex: 1, fontSize: 15, color: colors.ink, lineHeight: 22, fontWeight: '600' },
});
