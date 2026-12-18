import { StyleSheet, Text, View } from 'react-native';

import { examLabel, formatDateCN } from '../logic';
import { useLearning } from '../store';
import { colors, radii, toneMap, type Tone } from '../theme';
import type { PlanTask } from '../types';
import {
  Card,
  Icon,
  IconBubble,
  Page,
  Pill,
  PressableCard,
  SectionTitle,
  SubjectPill,
  type IconName,
} from '../ui';

function taskTone(task: PlanTask): Tone {
  if (task.skill === 'reading') return 'orange';
  if (task.skill === 'listening') return 'blue';
  if (task.skill === 'speaking') return 'green';
  if (task.skill === 'writing') return 'purple';
  if (task.skill === 'quiz') return 'yellow';
  return 'purple';
}

export function HomeScreen() {
  const {
    state,
    errors,
    today,
    todayTasks: tasks,
    streak,
    openScreen,
  } = useLearning();

  const doneCount = tasks.filter((task) => state.progress[today]?.[task.key]).length;
  const total = tasks.length;
  const allDone = total > 0 && doneCount >= total;
  const ratio = total > 0 ? doneCount / total : 0;
  const dueErrors = errors.filter((error) => !error.mastered).length;

  const openTask = (task: PlanTask) => {
    switch (task.target.type) {
      case 'reading':
        openScreen({ type: 'reading', id: task.target.id });
        break;
      case 'readingDeep':
        openScreen({ type: 'deepReading' });
        break;
      case 'listening':
        openScreen({ type: 'listening', id: task.target.id });
        break;
      case 'speaking':
        openScreen({ type: 'speaking', id: task.target.id });
        break;
      case 'writing':
        openScreen({ type: 'writing', id: task.target.id });
        break;
      case 'micro':
        openScreen({ type: 'micro', id: task.target.id });
        break;
      case 'weeklyReview':
        openScreen({ type: 'weeklyQuiz' });
        break;
      case 'errors':
        openScreen({
          type: 'errorReview',
          mode: 'daily',
          taskKey: task.key,
          taskMinutes: task.minutes,
        });
        break;
    }
  };

  const taskMeta = (task: PlanTask) => {
    if (task.target.type === 'errors') {
      return dueErrors > 0 ? `待重做 ${dueErrors} 道` : '暂无错题';
    }
    if (task.target.type === 'weeklyReview') return '8 道题';
    if (task.target.type === 'readingDeep') return '2 篇';
    return `${task.minutes} 分钟`;
  };

  return (
    <Page withTabBar>
      <View style={styles.header}>
        <View style={styles.brand}>
          <View style={styles.brandMark}>
            <Icon name="school-outline" size={24} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandTitle}>小步学习</Text>
            <Text style={styles.brandSub}>四年级上册 · 期末复习</Text>
          </View>
        </View>
        <View style={styles.headerPills}>
          <Pill label={`${streak} 天`} tone="yellow" icon="flame" />
          <Pill label={`${state.points} 分`} tone="green" icon="star" />
        </View>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroOrb} />
        <Text style={styles.heroKicker}>今天 · {formatDateCN(today)}</Text>
        <View style={styles.heroTitleRow}>
          <Text style={styles.heroTitle}>Unit 1 复习</Text>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>{examLabel(today)}</Text>
          </View>
        </View>
        <Text style={styles.heroSub}>
          {allDone ? '今天全部完成，去休息或自由练习吧。' : '先完成今天的任务，再慢慢补弱项。'}
        </Text>
        <View style={styles.heroTrack}>
          <View style={[styles.heroFill, { width: `${Math.round(ratio * 100)}%` }]} />
        </View>
        <View style={styles.heroFooter}>
          <Text style={styles.heroFooterText}>
            今日完成 {doneCount} / {total}
          </Text>
          <Text style={styles.heroFooterText}>期末 1 月 18 日</Text>
        </View>
      </View>

      <SectionTitle title="今日任务" caption="按计划完成，不要求全对" />

      {allDone ? (
        <Card tone="green" style={styles.doneBanner}>
          <Icon name="sparkles" size={20} color={colors.green} />
          <Text style={styles.doneBannerText}>今天的任务全部完成了！给自己一个大大的赞。</Text>
        </Card>
      ) : null}

      <View style={{ gap: 12 }}>
        {tasks.map((task) => {
          const done = Boolean(state.progress[today]?.[task.key]);
          const tone = taskTone(task);
          return (
            <PressableCard key={task.key} onPress={() => openTask(task)} style={styles.taskCard}>
              <View style={styles.taskRow}>
                <IconBubble name={task.icon as IconName} tone={tone} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.taskTitle}>{task.title}</Text>
                  <View style={styles.taskMeta}>
                    <SubjectPill subject={task.subject} />
                    <Text style={styles.taskMetaText}>{taskMeta(task)}</Text>
                  </View>
                </View>
                {done ? (
                  <View style={styles.doneMark}>
                    <Icon name="checkmark-circle" size={24} color={colors.green} />
                    <Text style={styles.doneMarkText}>已完成</Text>
                  </View>
                ) : (
                  <View style={[styles.arrowCircle, { backgroundColor: toneMap[tone].bg }]}>
                    <Icon name="chevron-forward" size={19} color={toneMap[tone].fg} />
                  </View>
                )}
              </View>
            </PressableCard>
          );
        })}
      </View>

      <Card style={styles.tipCard}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconBubble name="bulb-outline" tone="yellow" size={38} />
          <View style={{ flex: 1 }}>
            <Text style={styles.tipTitle}>今天只要进步一点点</Text>
            <Text style={styles.tipText}>
              不会的题不用怕。先读题，再动笔；做错了，错题本会帮你记住它。
            </Text>
          </View>
        </View>
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: 6,
    paddingBottom: 14,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 220 },
  brandMark: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: { fontSize: 21, fontWeight: '900', color: colors.ink },
  brandSub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  headerPills: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  hero: {
    backgroundColor: colors.green,
    borderRadius: 28,
    padding: 22,
    overflow: 'hidden',
    marginTop: 4,
  },
  heroOrb: {
    position: 'absolute',
    right: -50,
    top: -70,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  heroKicker: { color: 'rgba(255,255,255,0.76)', fontSize: 13, fontWeight: '700' },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  heroTitle: { color: colors.white, fontSize: 29, fontWeight: '900' },
  heroBadge: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  heroBadgeText: { color: colors.white, fontSize: 12, fontWeight: '800' },
  heroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 22, marginTop: 6 },
  heroTrack: {
    height: 9,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 10,
    overflow: 'hidden',
    marginTop: 18,
  },
  heroFill: { height: 9, backgroundColor: colors.white, borderRadius: 10 },
  heroFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  heroFooterText: { color: 'rgba(255,255,255,0.82)', fontSize: 12, fontWeight: '700' },
  doneBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12, paddingVertical: 13 },
  doneBannerText: { flex: 1, color: colors.greenDark, fontSize: 14, fontWeight: '700', lineHeight: 21 },
  taskCard: { padding: 14 },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  taskTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, lineHeight: 23 },
  taskMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' },
  taskMetaText: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  doneMark: { alignItems: 'center', gap: 2, minWidth: 52 },
  doneMarkText: { fontSize: 11, color: colors.green, fontWeight: '700' },
  arrowCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  tipCard: { marginTop: 18, padding: 15 },
  tipTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  tipText: { fontSize: 13, color: colors.inkSoft, lineHeight: 21, marginTop: 4 },
});
