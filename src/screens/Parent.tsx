import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { formatPercent, subjectLabel } from '../logic';
import { useLearning } from '../store';
import { colors, toneMap } from '../theme';
import type { PlanTask } from '../types';
import {
  Card,
  FilterChip,
  Icon,
  IconBubble,
  Page,
  Pill,
  PrimaryButton,
  SectionTitle,
  SecondaryButton,
  type IconName,
} from '../ui';

function talkPrompt(tasks: PlanTask[], progress: Record<string, boolean> | undefined) {
  const done = tasks.filter((task) => progress?.[task.key]);
  if (done.some((task) => task.skill === 'reading')) return '今天读课文时，哪一处画面让你印象最深？';
  if (done.some((task) => task.skill === 'listening')) {
    return '今天听的英语里，你记住了哪个场所？能用 This is... 说一句吗？';
  }
  if (done.some((task) => task.skill === 'speaking')) return '今天能不能当小老师，教我说一句英语？';
  if (done.some((task) => task.skill === 'writing')) return '今天写的推荐理由，你最想推荐哪一个？';
  if (done.some((task) => task.skill === 'review')) return '今天哪道错题现在弄明白了？';
  return '今天最想夸自己什么？';
}

function CloudSyncCard() {
  const {
    sync,
    cloudUser,
    cloudStats,
    statsSource,
    loginCloud,
    logoutCloud,
    syncNow,
    uploadPendingErrors,
    serverUrl,
    updateServerUrl,
  } = useLearning();
  const [open, setOpen] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [urlDraft, setUrlDraft] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connected = Boolean(cloudUser);
  const phaseLabel: Record<typeof sync.phase, string> = {
    idle: sync.pending > 0 ? `${sync.pending} 条待同步` : '已同步',
    running: '正在同步…',
    offline: '网络不可达，稍后自动重试',
    unauthorized: '登录已过期，请重新登录',
    error: sync.message ?? '同步未完成',
  };
  const dotColor =
    sync.phase === 'unauthorized' || sync.phase === 'error'
      ? '#D9534F'
      : sync.phase === 'offline'
        ? colors.orange
        : colors.green;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await loginCloud(baseUrl || defaultUrl(), username, password);
      setPassword('');
      setUsername('');
    } catch (cause) {
      setError((cause as Error).message || '登录失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ marginTop: 16 }}>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        style={styles.cloudHeader}
      >
        <View style={[styles.cloudDot, { backgroundColor: dotColor }]} />
        <View style={{ flex: 1 }}>
          <Text style={styles.settingTitle}>云端同步</Text>
          <Text style={styles.settingSub}>
            {connected
              ? `${cloudUser} · ${phaseLabel[sync.phase]}`
              : '未连接 · 数据只在这台平板上'}
          </Text>
        </View>
        <Text style={styles.cloudChevron}>{open ? '收起' : '展开'}</Text>
      </Pressable>

      {open ? (
        <View style={{ marginTop: 12 }}>
          {statsSource === 'cloud' && cloudStats ? (
            <Text style={styles.cloudNote}>
              看板数字来自云端，截至{' '}
              {new Date(cloudStats.at).toLocaleString('zh-CN', { hour12: false })}
            </Text>
          ) : (
            <Text style={styles.cloudNote}>
              当前数字由本机计算，连接云端后改按服务端统计口径。
            </Text>
          )}

          {!connected ? (
            <View style={{ gap: 8, marginTop: 10 }}>
              <TextInput
                value={baseUrl}
                onChangeText={setBaseUrl}
                placeholder={defaultUrl() || '服务地址，如 http://IP:3001/api'}
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                keyboardType="url"
                style={styles.cloudInput}
              />
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="账号"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                style={[styles.cloudInput, { flex: 1 }]}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="密码"
                placeholderTextColor={colors.muted}
                secureTextEntry
                style={[styles.cloudInput, { flex: 1 }]}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <PrimaryButton
                  label={busy ? '连接中…' : '连接'}
                  icon="cloud-upload-outline"
                  compact
                  onPress={submit}
                />
              </View>
              {error ? <Text style={styles.cloudError}>{error}</Text> : null}
            </View>
          ) : (
            <View style={{ gap: 12, marginTop: 10 }}>
              {/* 地址要能在已登录时改：家里 IP 变了（DHCP 重新分配）或日后切 https 域名，
                  不该逼着家长退出登录——退出会清空本机待同步队列以外的状态。 */}
              <View style={{ gap: 6 }}>
                <Text style={styles.settingSub}>服务地址</Text>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TextInput
                    value={urlDraft ?? serverUrl}
                    onChangeText={setUrlDraft}
                    placeholder={defaultUrl() || 'http://IP:3001/api'}
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    keyboardType="url"
                    style={[styles.cloudInput, { flex: 1, marginTop: 0 }]}
                  />
                  <SecondaryButton
                    label="保存"
                    icon="checkmark"
                    compact
                    disabled={!urlDraft || urlDraft.trim() === serverUrl}
                    onPress={() =>
                      void (async () => {
                        try {
                          await updateServerUrl(urlDraft ?? serverUrl);
                          setUrlDraft(null);
                        } catch (cause) {
                          setError((cause as Error).message || '保存失败');
                        }
                      })()
                    }
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <SecondaryButton label="立即同步" icon="refresh" compact onPress={() => void syncNow()} />
                <SecondaryButton
                  label="重新上传全部"
                  icon="cloud-upload-outline"
                  compact
                  onPress={() => void uploadPendingErrors()}
                />
                <SecondaryButton label="退出登录" icon="log-out-outline" compact onPress={() => void logoutCloud()} />
              </View>
              <MathBankPicker />
            </View>
          )}

          {sync.message && connected ? (
            <Text style={styles.cloudNote}>{sync.message}</Text>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

/**
 * 教材册次 + 数学卷重抽。
 *
 * 放在家长页而不是数学页：册次是家长的决定（改一次影响之后每天抽的卷），
 * 重抽会把当天那张卷作废，孩子能点到就会拿它当「换个简单卷」的出口。
 * 值存在服务端的 users 表里（PATCH /auth/me），换设备登录同一个账号就跟着走。
 */
function MathBankPicker() {
  const { caps, setCloudScope, refreshPaper, paperBusy, paper } = useLearning();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const pick = async (patch: { grade?: number; volume?: number }) => {
    setBusy(true);
    setMessage(null);
    try {
      await setCloudScope(patch);
    } catch (error) {
      setMessage((error as Error).message || '保存失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.bankBox}>
      <Text style={styles.settingTitle}>数学题库作用域</Text>
      <Text style={styles.settingSub}>
        抽卷按这里的年级册次取题，与电脑端网页的「当前册次」是同一个值。
      </Text>
      <View style={styles.filterRow}>
        {[1, 2, 3, 4, 5, 6].map((grade) => (
          <FilterChip
            key={grade}
            label={`${['一', '二', '三', '四', '五', '六'][grade - 1]}年级`}
            active={caps.scope.grade === grade}
            disabled={busy}
            onPress={() => void pick({ grade })}
          />
        ))}
      </View>
      <View style={styles.filterRow}>
        <FilterChip
          label="上册"
          active={caps.scope.volume === 1}
          disabled={busy}
          onPress={() => void pick({ volume: 1 })}
        />
        <FilterChip
          label="下册"
          active={caps.scope.volume === 2}
          disabled={busy}
          onPress={() => void pick({ volume: 2 })}
        />
      </View>
      {!caps.serverSupportsMath ? (
        <Text style={styles.cloudNote}>
          {caps.checkedAt
            ? '这台服务端没有启用数学题库，数学页会显示空态。'
            : '还没有成功探测过服务端题库，进一次「数学」页即可。'}
        </Text>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
          <SecondaryButton
            label={
              confirming
                ? '确认作废并重抽'
                : paper?.grade
                  ? '重新抽今日数学卷'
                  : '重新取今日数学卷'
            }
            icon="shuffle-outline"
            compact
            disabled={paperBusy}
            onPress={() => {
              if (!confirming) {
                setConfirming(true);
                return;
              }
              setConfirming(false);
              void refreshPaper(true);
            }}
          />
          {confirming ? (
            <Text style={styles.cloudNote}>
              {paper?.grade
                ? '今天的卷子已判分，重抽会把它作废（成绩记录仍保留）。'
                : '会作废今天这张卷，换一张新的。'}
            </Text>
          ) : null}
        </View>
      )}
      {message ? <Text style={styles.cloudError}>{message}</Text> : null}
    </View>
  );
}

function defaultUrl() {
  return process.env.EXPO_PUBLIC_API_URL ?? '';
}

export function ParentScreen() {
  const {
    state,
    today,
    todayTasks,
    stats,
    badges,
    setAutoCollect,
    setTtsSlow,
    addReward,
    removeReward,
    redeemReward,
  } = useLearning();
  const { width } = useWindowDimensions();
  const threeCol = width >= 760;
  const [rewardName, setRewardName] = useState('');
  const [rewardCost, setRewardCost] = useState('');

  const doneCount = todayTasks.filter((task) => state.progress[today]?.[task.key]).length;
  const progress = state.progress[today];
  const allDone = todayTasks.length > 0 && doneCount >= todayTasks.length;
  const prompt = talkPrompt(todayTasks, progress);
  const points = state.points;

  const submitReward = () => {
    const cost = Number.parseInt(rewardCost, 10);
    if (!rewardName.trim() || !Number.isFinite(cost) || cost < 1) return;
    addReward(rewardName, cost);
    setRewardName('');
    setRewardCost('');
  };

  return (
    <Page withTabBar>
      <Text style={styles.pageTitle}>家长看板</Text>
      <Text style={styles.pageSub}>每天 5 分钟：看完成、听孩子说一句、夸一个具体进步。</Text>

      <SectionTitle title="今日验收" caption={`${today} · 完成 ${doneCount}/${todayTasks.length}`} />
      <Card>
        <View style={{ gap: 2 }}>
          {todayTasks.map((task) => {
            const done = Boolean(progress?.[task.key]);
            return (
              <View key={task.key} style={styles.taskLine}>
                <Icon
                  name={done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={19}
                  color={done ? colors.green : colors.muted}
                />
                <Text style={[styles.taskLineText, done && { color: colors.ink }]}>{task.title}</Text>
                {done ? <Text style={styles.taskDone}>已完成</Text> : null}
              </View>
            );
          })}
        </View>

        <View style={styles.softDivider} />

        <View style={styles.askBox}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Icon name="chatbubble-ellipses-outline" size={18} color={colors.orange} />
            <Text style={styles.askLabel}>今天可以问孩子</Text>
          </View>
          <Text style={styles.askText}>{prompt}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <View style={styles.verifyStep}>
            <Text style={styles.verifyNum}>1</Text>
            <Text style={styles.verifyText}>看：{allDone ? '今天全部完成' : '还差几项'}</Text>
          </View>
          <View style={styles.verifyStep}>
            <Text style={styles.verifyNum}>2</Text>
            <Text style={styles.verifyText}>听：让孩子讲一题</Text>
          </View>
          <View style={styles.verifyStep}>
            <Text style={styles.verifyNum}>3</Text>
            <Text style={styles.verifyText}>夸：一个具体进步</Text>
          </View>
        </View>
      </Card>

      <SectionTitle title="本周学习" caption="看趋势，不盯每一道题" />
      <Card>
        <View style={styles.statGrid}>
          <View style={styles.statTile}>
            <Text style={styles.statValue}>{stats.daysStudied}</Text>
            <Text style={styles.statLabel}>学习天数</Text>
          </View>
          <View style={styles.statTile}>
            <Text style={styles.statValue}>{stats.tasksDone}</Text>
            <Text style={styles.statLabel}>完成任务</Text>
          </View>
          <View style={styles.statTile}>
            <Text style={[styles.statValue, { color: colors.orange }]}>
              {stats.readingAccuracy === null ? '—' : formatPercent(stats.readingAccuracy)}
            </Text>
            <Text style={styles.statLabel}>阅读正确率</Text>
          </View>
          <View style={styles.statTile}>
            <Text style={[styles.statValue, { color: colors.blue }]}>
              {stats.listeningAccuracy === null ? '—' : formatPercent(stats.listeningAccuracy)}
            </Text>
            <Text style={styles.statLabel}>听力正确率</Text>
          </View>
        </View>
        <View style={styles.softDivider} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Pill label={`本周小测 ${stats.quizAccuracy === null ? '—' : formatPercent(stats.quizAccuracy)}`} tone="yellow" />
          <Pill label={`错题掌握 ${stats.errorsMastered}/${stats.errorsTotal}`} tone="green" />
          <Pill label={`连续 ${stats.streak} 天`} tone="orange" icon="flame" />
        </View>
      </Card>

      <SectionTitle title="小成就" caption="不排名，只和自己比" />
      <View style={styles.badgeGrid}>
        {badges.map((badge) => (
          <View
            key={badge.id}
            style={[
              styles.badgeCard,
              { width: threeCol ? '31.5%' : '48.5%' },
              !badge.earned && styles.badgeLocked,
            ]}
          >
            <IconBubble name={badge.icon as IconName} tone={badge.earned ? 'yellow' : 'neutral'} size={40} />
            <Text style={[styles.badgeLabel, !badge.earned && { color: colors.muted }]}>{badge.label}</Text>
            <Text style={styles.badgeHint}>{badge.earned ? '已获得' : badge.hint}</Text>
          </View>
        ))}
      </View>

      <SectionTitle title="奖励约定" caption="积分只奖完成和改错，不奖分数高低" />
      <Card>
        <View style={styles.pointsRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <IconBubble name="star" tone="yellow" size={40} />
            <View>
              <Text style={styles.pointsLabel}>当前积分</Text>
              <Text style={styles.pointsValue}>{points} 分</Text>
            </View>
          </View>
          <Text style={styles.pointsHint}>和家长一起约定奖励</Text>
        </View>

        <View style={{ gap: 8, marginTop: 12 }}>
          {state.rewards.map((reward) => {
            const canRedeem = points >= reward.cost;
            return (
              <View key={reward.id} style={styles.rewardRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rewardName}>{reward.name}</Text>
                  <Text style={styles.rewardCost}>{reward.cost} 分</Text>
                </View>
                {canRedeem ? (
                  <SecondaryButton
                    label="兑换"
                    icon="gift-outline"
                    compact
                    onPress={() => redeemReward(reward)}
                  />
                ) : (
                  <Text style={styles.rewardLocked}>还差 {reward.cost - points} 分</Text>
                )}
                {reward.custom ? (
                  <Pressable
                    onPress={() => removeReward(reward.id)}
                    accessibilityLabel="删除这个奖励"
                    style={({ pressed }) => [styles.trashButton, pressed && styles.pressed]}
                  >
                    <Icon name="trash-outline" size={17} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>

        <View style={styles.softDivider} />
        <Text style={styles.formLabel}>添加一个家庭奖励</Text>
        <View style={styles.rewardForm}>
          <TextInput
            value={rewardName}
            onChangeText={setRewardName}
            placeholder="奖励名称"
            placeholderTextColor={colors.muted}
            style={[styles.rewardInput, { flex: 1.5 }]}
          />
          <TextInput
            value={rewardCost}
            onChangeText={setRewardCost}
            placeholder="积分"
            placeholderTextColor={colors.muted}
            keyboardType="number-pad"
            style={[styles.rewardInput, { flex: 0.7 }]}
          />
          <PrimaryButton label="添加" icon="add" compact onPress={submitReward} />
        </View>
      </Card>

      <SectionTitle title="设置" caption="按孩子的状态调整" />
      <Card>
        <View style={styles.settingRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.settingTitle}>自动收错题</Text>
            <Text style={styles.settingSub}>App 里做错的客观题自动进入错题本</Text>
          </View>
          <Switch
            value={state.settings.autoCollectErrors}
            onValueChange={setAutoCollect}
            trackColor={{ false: '#DDD4C6', true: colors.green }}
            thumbColor={colors.white}
          />
        </View>
        <View style={styles.softDivider} />
        <View style={styles.settingRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.settingTitle}>英语慢速发音</Text>
            <Text style={styles.settingSub}>听不清时打开，示范音会更慢一些</Text>
          </View>
          <Switch
            value={state.settings.ttsSlow}
            onValueChange={setTtsSlow}
            trackColor={{ false: '#DDD4C6', true: colors.green }}
            thumbColor={colors.white}
          />
        </View>
      </Card>

      <CloudSyncCard />

      <Card tone="yellow" style={{ marginTop: 16 }}>
        <Text style={styles.footerNote}>
          登录云端后，打卡、练习记录与错题（含照片）会同步到服务器，换平板不丢数据；
          英语录音仍只保存在这台平板上。未登录时一切照常可用，数据留在本机。
          建议每天固定一个时间打开，比周末一次做很多更容易坚持。
        </Text>
      </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  pageTitle: { fontSize: 28, fontWeight: '900', color: colors.ink, marginTop: 6 },
  pageSub: { fontSize: 13, color: colors.muted, lineHeight: 20, marginTop: 4 },
  taskLine: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 6 },
  taskLineText: { flex: 1, fontSize: 14, color: colors.inkSoft, lineHeight: 21 },
  taskDone: { fontSize: 12, color: colors.green, fontWeight: '700' },
  softDivider: { height: 1, backgroundColor: colors.line, marginVertical: 14 },
  askBox: { backgroundColor: '#FBF7EF', borderRadius: 14, padding: 13 },
  askLabel: { fontSize: 12, color: colors.orange, fontWeight: '800' },
  askText: { fontSize: 16, color: colors.ink, fontWeight: '700', lineHeight: 25 },
  verifyStep: { flex: 1, gap: 5 },
  verifyNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.greenSoft,
    color: colors.green,
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 22,
    overflow: 'hidden',
  },
  verifyText: { fontSize: 12, color: colors.inkSoft, lineHeight: 18 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  statTile: { width: '50%', alignItems: 'flex-start' },
  statValue: { fontSize: 27, fontWeight: '900', color: colors.green },
  statLabel: { fontSize: 12, color: colors.muted, marginTop: 2 },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  badgeCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F0E8DC',
  },
  badgeLocked: { opacity: 0.68 },
  badgeLabel: { fontSize: 13, fontWeight: '800', color: colors.ink, marginTop: 7, textAlign: 'center' },
  badgeHint: { fontSize: 11, color: colors.muted, marginTop: 3, textAlign: 'center', lineHeight: 16 },
  pointsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  pointsLabel: { fontSize: 12, color: colors.muted },
  pointsValue: { fontSize: 24, fontWeight: '900', color: colors.ink },
  pointsHint: { fontSize: 12, color: colors.muted },
  rewardRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  rewardName: { fontSize: 14, fontWeight: '700', color: colors.ink, lineHeight: 21 },
  rewardCost: { fontSize: 12, color: colors.muted, marginTop: 2 },
  rewardLocked: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  trashButton: { padding: 6 },
  formLabel: { fontSize: 13, color: colors.inkSoft, fontWeight: '800', marginBottom: 8 },
  rewardForm: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rewardInput: {
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: '#FBF8F2',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
    color: colors.ink,
  },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cloudHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cloudDot: { width: 10, height: 10, borderRadius: 5 },
  cloudChevron: { fontSize: 12, color: colors.muted, fontWeight: '700' },
  cloudInput: {
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: '#FBF8F2',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
    color: colors.ink,
  },
  cloudNote: { fontSize: 12, color: colors.muted, lineHeight: 19, marginTop: 8 },
  bankBox: {
    gap: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cloudError: { fontSize: 13, color: '#D9534F', fontWeight: '700', marginTop: 6 },
  settingTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  settingSub: { fontSize: 12, color: colors.muted, lineHeight: 18, marginTop: 3 },
  footerNote: { fontSize: 13, color: colors.inkSoft, lineHeight: 21 },
});
