import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
// 本文件已从 ./types 导入了 AppState 类型，RN 的同名模块必须起别名。
import { AppState as RNAppState } from 'react-native';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import {
  applySessionToState,
  createQuestionError,
  dailyErrorLimit,
  examCountdown,
  getBadges,
  getErrorTask,
  getStats,
  getStreak,
  getTasksForDate,
  markTaskDone,
  todayKey,
  type Badge,
  type FlowSessionInput,
  type Stats,
} from './logic';
import { loadApiConfig, loginApi, logoutApi, setServerUrl } from './api/client';
import {
  bindLocalState,
  cachedStats,
  enqueueFromError,
  getSyncStatus,
  logoutSync,
  onStatsUpdate,
  onSyncStatus,
  refreshStats,
  runSync,
  scheduleSync,
  type SyncStatus,
} from './sync/engine';
import {
  enqueue,
  errorCreatePayload,
  loadOutbox,
  pendingCount,
  type RedeemPayload,
} from './sync/outbox';
import type {
  AppState,
  ErrorCause,
  ErrorItem,
  FlowQuestion,
  PhotoDraft,
  PhotoError,
  Reward,
  Screen,
  Tab,
} from './types';

const STATE_KEY = 'xiaobu:state:v1';
const ERRORS_KEY = 'xiaobu:errors:v1';
const PHOTO_DIR = 'photos';

const DEFAULT_REWARDS: Reward[] = [
  { id: 'reward-snack', name: '一次喜欢的小点心', cost: 60 },
  { id: 'reward-game', name: '周末亲子游戏 30 分钟', cost: 80 },
  { id: 'reward-book', name: '挑一本喜欢的课外书', cost: 150 },
];

function freshState(): AppState {
  return {
    version: 1,
    progress: {},
    sessions: [],
    points: 0,
    bonusDates: [],
    rewards: DEFAULT_REWARDS,
    redemptions: [],
    settings: { autoCollectErrors: true, ttsSlow: false },
    startDate: todayKey(),
  };
}

export interface LearningContextValue {
  hydrated: boolean;
  state: AppState;
  errors: ErrorItem[];
  today: string;
  todayTasks: ReturnType<typeof getTasksForDate>;
  countdown: number;
  tab: Tab;
  screen: Screen | null;
  toast: string | null;
  stats: Stats;
  badges: Badge[];
  streak: number;
  setTab: (tab: Tab) => void;
  openScreen: (screen: Screen) => void;
  goBack: () => void;
  showToast: (message: string) => void;
  finishSession: (input: FlowSessionInput) => void;
  markTaskComplete: (taskKey: string, date?: string) => void;
  addQuestionError: (question: FlowQuestion) => void;
  reviewError: (id: string, correct: boolean) => void;
  addPhotoError: (draft: PhotoDraft) => Promise<void>;
  updateErrorCause: (id: string, cause: ErrorCause) => void;
  deleteError: (id: string) => Promise<void>;
  setAutoCollect: (value: boolean) => void;
  setTtsSlow: (value: boolean) => void;
  addReward: (name: string, cost: number) => void;
  removeReward: (id: string) => void;
  redeemReward: (reward: Reward) => void;
  dailyErrorTask: ReturnType<typeof getErrorTask>;
  /** 云端同步状态与登录态，供家长页的「云端同步」区使用。 */
  sync: SyncStatus;
  cloudUser: string | null;
  cloudStats: { stats: Stats; badges: Badge[]; at: number } | null;
  statsSource: 'cloud' | 'local';
  loginCloud: (
    baseUrl: string,
    username: string,
    password: string,
  ) => Promise<void>;
  logoutCloud: () => Promise<void>;
  syncNow: () => Promise<void>;
  uploadPendingErrors: () => Promise<void>;
}

const LearningContext = createContext<LearningContextValue | null>(null);

export function useLearning(): LearningContextValue {
  const ctx = useContext(LearningContext);
  if (!ctx) throw new Error('useLearning must be used inside LearningProvider');
  return ctx;
}

export function LearningProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(freshState);
  const [errors, setErrors] = useState<ErrorItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [today, setToday] = useState(todayKey);
  const [tab, setTabState] = useState<Tab>('home');
  const [screen, setScreen] = useState<Screen | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rawState, rawErrors] = await Promise.all([
          AsyncStorage.getItem(STATE_KEY),
          AsyncStorage.getItem(ERRORS_KEY),
        ]);
        if (rawState) {
          const parsed = JSON.parse(rawState) as AppState;
          if (alive && parsed && parsed.version === 1) {
            setState({
              ...freshState(),
              ...parsed,
              settings: { ...freshState().settings, ...(parsed.settings ?? {}) },
            });
          }
        }
        if (rawErrors) {
          const parsed = JSON.parse(rawErrors) as ErrorItem[];
          if (alive && Array.isArray(parsed)) setErrors(parsed);
        }
      } catch (error) {
        console.warn('load state failed', error);
      } finally {
        if (alive) setHydrated(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STATE_KEY, JSON.stringify(state)).catch((error) =>
      console.warn('save state failed', error),
    );
  }, [state, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(ERRORS_KEY, JSON.stringify(errors)).catch((error) =>
      console.warn('save errors failed', error),
    );
  }, [errors, hydrated]);

  useEffect(() => {
    const timer = setInterval(() => {
      const next = todayKey();
      setToday((current) => (current === next ? current : next));
    }, 60_000);
    return () => clearInterval(timer);
  }, []);

  // -------------------------------------------------------------- 云端同步
  const [sync, setSync] = useState<SyncStatus>(getSyncStatus);
  const [cloudUser, setCloudUser] = useState<string | null>(null);
  const [cloudStats, setCloudStats] = useState<{
    stats: Stats;
    badges: Badge[];
    at: number;
  } | null>(null);
  const stateRef = useRef(state);
  const errorsRef = useRef(errors);
  stateRef.current = state;
  errorsRef.current = errors;
  const seenSessions = useRef<Set<string> | null>(null);
  const seenRedeems = useRef<Set<string> | null>(null);
  const seenBonus = useRef<Set<string> | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const config = await loadApiConfig();
      await loadOutbox();
      bindLocalState({
        getState: () => stateRef.current,
        getErrors: () => errorsRef.current,
        saveState: setState,
        saveErrors: setErrors,
        setPoints: (points) =>
          setState((prev) => (prev.points === points ? prev : { ...prev, points })),
      });
      if (config.user?.username && alive) setCloudUser(config.user.username);
      const cached = await cachedStats();
      if (cached && alive)
        setCloudStats({
          stats: cached.stats as unknown as Stats,
          badges: cached.badges as Badge[],
          at: cached.at,
        });
      // 基线：已在本地的只追加数据不再重复上行。
      const snapshot = stateRef.current;
      seenSessions.current = new Set(snapshot.sessions.map((item) => item.id));
      seenRedeems.current = new Set(snapshot.redemptions.map((item) => item.id));
      seenBonus.current = new Set(snapshot.bonusDates);
      if (config.token) {
        await runSync();
        if (alive) setSync(getSyncStatus());
      }
    })().catch((error) => console.warn('sync bootstrap failed', error));
    const offStatus = onSyncStatus((next) => {
      if (alive) setSync(next);
    });
    // 后台同步刷新统计后要立刻回推界面，否则家长页会停在旧数字。
    const offStats = onStatsUpdate((payload) => {
      if (!alive) return;
      setCloudStats({
        stats: payload.stats as unknown as Stats,
        badges: payload.badges as Badge[],
        at: payload.at,
      });
    });
    const subscription = RNAppState.addEventListener('change', (next) => {
      if (next === 'active') void runSync();
    });
    return () => {
      alive = false;
      offStatus();
      offStats();
      subscription.remove();
    };
  }, []);

  // 只追加的数据用声明式差量入队，避免漏在某个动作里。
  useEffect(() => {
    if (!hydrated || !seenSessions.current) return;
    const fresh = state.sessions.filter(
      (item) => !seenSessions.current!.has(item.id),
    );
    if (fresh.length === 0) return;
    for (const item of fresh) seenSessions.current!.add(item.id);
    void enqueue({ kind: 'sessions', items: fresh }).then(() => scheduleSync());
  }, [state.sessions, hydrated]);

  useEffect(() => {
    if (!hydrated || !seenBonus.current) return;
    const fresh = state.bonusDates.filter((date) => !seenBonus.current!.has(date));
    if (fresh.length === 0) return;
    for (const date of fresh) seenBonus.current!.add(date);
    void (async () => {
      for (const date of fresh) await enqueue({ kind: 'day', date });
      scheduleSync();
    })();
  }, [state.bonusDates, hydrated]);

  useEffect(() => {
    if (!hydrated || !seenRedeems.current) return;
    const fresh = state.redemptions.filter(
      (item) => !seenRedeems.current!.has(item.id),
    );
    if (fresh.length === 0) return;
    for (const item of fresh) seenRedeems.current!.add(item.id);
    void (async () => {
      for (const item of fresh) {
        const payload: RedeemPayload = {
          id: item.id,
          rewardName: item.rewardName,
          cost: item.cost,
          date: item.date,
        };
        await enqueue({ kind: 'redeem', payload });
      }
      scheduleSync();
    })();
  }, [state.redemptions, hydrated]);

  // 低频状态（设置 / 奖励 / 起始日 / 打卡）整包上行。
  useEffect(() => {
    if (!hydrated) return;
    void enqueue({ kind: 'snapshot' }).then(() => scheduleSync(6000));
  }, [
    hydrated,
    state.settings,
    state.rewards,
    state.startDate,
    state.progress,
  ]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  }, []);

  const loginCloud = useCallback(
    async (baseUrl: string, username: string, password: string) => {
      const clean = baseUrl.trim().replace(/\/$/, '');
      if (!clean) throw new Error('请填写服务地址');
      await AsyncStorage.setItem(
        'xiaobu:backup:v1',
        JSON.stringify({ state: stateRef.current, errors: errorsRef.current }),
      ).catch(() => undefined);
      await setServerUrl(clean);
      const session = await loginApi(username, password);
      setCloudUser(session.user.username);
      await enqueue({ kind: 'bootstrap' });
      seenSessions.current = new Set();
      seenRedeems.current = new Set();
      seenBonus.current = new Set();
      await runSync();
      const fresh = await refreshStats();
      if (fresh)
        setCloudStats({
          stats: fresh.stats as unknown as Stats,
          badges: fresh.badges as Badge[],
          at: fresh.at,
        });
      showToast('云端已连接');
    },
    [showToast],
  );

  const logoutCloud = useCallback(async () => {
    await logoutApi().catch(() => undefined);
    await logoutSync();
    setCloudUser(null);
    setCloudStats(null);
    showToast('已退出云端，数据仍在本机');
  }, [showToast]);

  const syncNow = useCallback(async () => {
    const next = await runSync();
    if (next.phase === 'idle') {
      const fresh = await refreshStats().catch(() => null);
      if (fresh)
        setCloudStats({
          stats: fresh.stats as unknown as Stats,
          badges: fresh.badges as Badge[],
          at: fresh.at,
        });
      showToast(pendingCount() > 0 ? `还有 ${pendingCount()} 条待同步` : '已同步到云端');
    } else {
      showToast(next.message ?? '同步未完成，稍后自动重试');
    }
  }, [showToast]);

  const uploadPendingErrors = useCallback(async () => {
    for (const error of errorsRef.current) await enqueueFromError(error);
    await enqueue({ kind: 'snapshot' });
    await runSync();
    showToast('已重新上传全部数据');
  }, [showToast]);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    setScreen(null);
  }, []);

  const openScreen = useCallback((next: Screen) => setScreen(next), []);
  const goBack = useCallback(() => setScreen(null), []);

  const finishSession = useCallback((input: FlowSessionInput) => {
    const date = todayKey();
    const session = {
      id: `${input.contentId}-${Date.now()}`,
      date,
      contentId: input.contentId,
      title: input.title,
      subject: input.subject,
      skill: input.skill,
      correct: input.correct,
      total: input.total,
      shortTotal: input.shortTotal,
      shortPassed: input.shortPassed,
      createdAt: Date.now(),
    };
    setState((prev) => applySessionToState(prev, session));
  }, []);

  const markTaskComplete = useCallback(
    (taskKey: string, date = todayKey()) => {
      setState((prev) => {
        if (prev.progress[date]?.[taskKey]) return prev;
        return markTaskDone(prev, date, taskKey);
      });
      showToast('已完成，+10 分');
    },
    [showToast],
  );

  const addQuestionError = useCallback(
    (question: FlowQuestion) => {
      if (!state.settings.autoCollectErrors) return;
      const id = `q:${question.id}`;
      const now = new Date().toISOString();
      setErrors((prev) => {
        const existing = prev.find((item) => item.id === id);
        if (existing) {
          return prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  correctStreak: 0,
                  mastered: false,
                  updatedAt: now,
                  cause: item.cause ?? '待分析',
                }
              : item,
          );
        }
        return [...prev, createQuestionError(question)];
      });
      // 服务端 upsert 同样实现"已存在则清零连对"，所以两个分支只需入队一次。
      void enqueue({
        kind: 'errorCreate',
        id,
        payload: errorCreatePayload(question, { createdAt: now }),
      }).then(() => scheduleSync());
      if (!errors.some((item) => item.id === id)) {
        showToast('已加入错题本');
      }
    },
    [errors, showToast, state.settings.autoCollectErrors],
  );

  const reviewError = useCallback(
    (id: string, correct: boolean) => {
      const item = errors.find((error) => error.id === id);
      if (!item) return;
      if (item.mastered) return;
      const now = new Date().toISOString();
      const nextStreak = correct ? item.correctStreak + 1 : 0;
      const mastered = correct && nextStreak >= 2;
      setErrors((prev) =>
        prev.map((error) =>
          error.id === id
            ? {
                ...error,
                reviewCount: error.reviewCount + 1,
                correctStreak: nextStreak,
                mastered,
                lastReviewedAt: now,
                updatedAt: now,
              }
            : error,
        ),
      );
      // 幂等键在入队时就固定：断网重放同一次重做不会二次发分。
      void enqueue({
        kind: 'review',
        errorId: id,
        payload: {
          id: `rv-${id}-${Date.now()}`,
          correct,
          reviewCount: item.reviewCount + 1,
          correctStreak: nextStreak,
          mastered,
          reviewedAt: now,
        },
      }).then(() => scheduleSync());
      if (correct) {
        setState((prev) => ({
          ...prev,
          points: prev.points + 5 + (mastered ? 10 : 0),
        }));
        showToast(mastered ? '太棒了，这道错题已掌握！' : '这次做对了，再对 1 次就掌握');
      } else {
        showToast('没关系，弄懂它，明天再来一次');
      }
    },
    [errors, showToast],
  );

  const addPhotoError = useCallback(
    async (draft: PhotoDraft) => {
      const now = new Date().toISOString();
      const id = `p:${Date.now()}`;
      let imageUri = draft.uri;
      try {
        const dir = new Directory(Paths.document, PHOTO_DIR);
        if (!dir.exists) {
          dir.create({ intermediates: true, idempotent: true });
        }
        const source = new File(draft.uri);
        const target = new File(dir, `${id.replace(':', '-')}.jpg`);
        await source.copy(target);
        imageUri = target.uri;
      } catch (error) {
        console.warn('copy photo failed, keeping original uri', error);
      }

      const item: PhotoError = {
        id,
        kind: 'photo',
        subject: draft.subject,
        unit: 'Unit 1',
        cause: draft.cause,
        sourceLabel: draft.sourceLabel.trim() || '旧卷拍照',
        note: draft.note.trim() || undefined,
        createdAt: now,
        updatedAt: now,
        reviewCount: 0,
        correctStreak: 0,
        mastered: false,
        imageUri,
      };
      setErrors((prev) => [item, ...prev]);
      void (async () => {
        await enqueue({
          kind: 'errorCreate',
          id,
          payload: {
            id,
            kind: 'photo',
            subject: item.subject,
            unit: item.unit,
            sourceLabel: item.sourceLabel,
            cause: item.cause,
            note: item.note ?? null,
            createdAt: now,
          },
        });
        await enqueue({ kind: 'photo', errorId: id, uri: imageUri });
        scheduleSync();
      })();
      showToast('已存入错题本');
    },
    [showToast],
  );

  const updateErrorCause = useCallback((id: string, cause: ErrorCause) => {
    const now = new Date().toISOString();
    setErrors((prev) =>
      prev.map((error) => (error.id === id ? { ...error, cause, updatedAt: now } : error)),
    );
    void enqueue({ kind: 'errorPatch', id, patch: { cause } }).then(() => scheduleSync());
  }, []);

  const deleteError = useCallback(async (id: string) => {
    const item = errors.find((error) => error.id === id);
    if (item?.kind === 'photo' && item.imageUri) {
      // 从云端恢复的错题没有本机文件，此时只清云端记录，不去开不存在的文件。
      try {
        const file = new File(item.imageUri);
        if (file.exists) file.delete();
      } catch (error) {
        console.warn('delete photo failed', error);
      }
    }
    setErrors((prev) => prev.filter((error) => error.id !== id));
    await enqueue({ kind: 'errorDelete', id });
    scheduleSync();
  }, [errors]);

  const setAutoCollect = useCallback((value: boolean) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, autoCollectErrors: value } }));
  }, []);

  const setTtsSlow = useCallback((value: boolean) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ttsSlow: value } }));
  }, []);

  const addReward = useCallback(
    (name: string, cost: number) => {
      const clean = name.trim();
      if (!clean || !Number.isFinite(cost) || cost < 1) return;
      setState((prev) => ({
        ...prev,
        rewards: [
          ...prev.rewards,
          { id: `reward-${Date.now()}`, name: clean, cost: Math.round(cost), custom: true },
        ],
      }));
      showToast('奖励已添加');
    },
    [showToast],
  );

  const removeReward = useCallback((id: string) => {
    setState((prev) => ({ ...prev, rewards: prev.rewards.filter((reward) => reward.id !== id) }));
  }, []);

  const redeemReward = useCallback(
    (reward: Reward) => {
      if (state.points < reward.cost) {
        showToast(`还差 ${reward.cost - state.points} 分`);
        return;
      }
      setState((prev) => {
        if (prev.points < reward.cost) return prev;
        return {
          ...prev,
          points: prev.points - reward.cost,
          redemptions: [
            {
              id: `redeem-${Date.now()}`,
              rewardName: reward.name,
              cost: reward.cost,
              date: todayKey(),
              createdAt: Date.now(),
            },
            ...prev.redemptions,
          ],
        };
      });
      showToast('兑换成功，请找爸爸妈妈兑现');
    },
    [showToast, state.points],
  );

  const tasks = useMemo(() => getTasksForDate(today), [today]);
  const countdown = useMemo(() => examCountdown(today), [today]);
  // 服务端为唯一统计口径；cloudStats 是最近一次成功同步的缓存，
  // 从未同步过（首次登录前）才退回本地计算。
  const localStats = useMemo(() => getStats(state, errors, today), [state, errors, today]);
  const localBadges = useMemo(() => getBadges(state, errors), [state, errors]);
  const stats = cloudStats?.stats ?? localStats;
  const badges = cloudStats?.badges ?? localBadges;
  const streak = useMemo(() => getStreak(state, today), [state, today]);
  const dailyErrorTask = useMemo(() => getErrorTask(today), [today]);

  const value: LearningContextValue = {
    hydrated,
    state,
    errors,
    today,
    todayTasks: tasks,
    countdown,
    tab,
    screen,
    toast,
    stats,
    badges,
    streak,
    setTab,
    openScreen,
    goBack,
    showToast,
    finishSession,
    markTaskComplete,
    addQuestionError,
    reviewError,
    addPhotoError,
    updateErrorCause,
    deleteError,
    setAutoCollect,
    setTtsSlow,
    addReward,
    removeReward,
    redeemReward,
    dailyErrorTask,
    sync,
    cloudUser,
    cloudStats,
    statsSource: cloudStats ? 'cloud' : 'local',
    loginCloud,
    logoutCloud,
    syncNow,
    uploadPendingErrors,
  };

  return <LearningContext.Provider value={value}>{children}</LearningContext.Provider>;
}

export { dailyErrorLimit };
