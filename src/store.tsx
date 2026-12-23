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
  subjectLabel,
  todayKey,
  type Badge,
  type FlowSessionInput,
  type Stats,
} from './logic';
import {
  api,
  isLoggedIn,
  loadApiConfig,
  loginApi,
  logoutApi,
  setServerUrl,
  PAPER_MIX,
  type ApiError,
} from './api/client';
import {
  applyScope,
  capabilities,
  loadCapabilities,
  onCapabilitiesChange,
  refreshCapabilities,
  type ServerCaps,
} from './config';
import {
  buildSubmitAnswers,
  courseToSubject,
  summarizeGrade,
  submissionIdFor,
  wrongResults,
} from './papers/logic';
import {
  findLatestPaper,
  loadPaper,
  paperTitle,
  savePaper,
  scopeOfMeta,
  type PaperScope,
} from './papers/store';
import {
  bindLocalState,
  cachedStats,
  enqueueFromError,
  getSyncStatus,
  logoutSync,
  onPaperGrade,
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
  paperErrorPayload,
  pendingCount,
  type ErrorCreatePayload,
  type RedeemPayload,
} from './sync/outbox';
import type {
  AppState,
  ErrorCause,
  ErrorItem,
  FlowQuestion,
  PaperAnswerDraft,
  PaperGrade,
  PhotoDraft,
  PhotoError,
  QuestionError,
  Reward,
  Screen,
  StoredPaper,
  Tab,
} from './types';

const STATE_KEY = 'xiaobu:state:v1';
const ERRORS_KEY = 'xiaobu:errors:v1';
const PHOTO_DIR = 'photos';

/**
 * 数学页的状态机（对应第三轮确认的六种界面）：
 * needsLogin 未登录云端 / unsupported 服务端没有数学题库 /
 * ready 拿到当天的卷 / stale 只有往期的缓存卷 /
 * offline 没网且没缓存 / failed 服务端明确报错（如题库不足）
 */
export type PaperStatus =
  | 'idle'
  | 'needsLogin'
  | 'unsupported'
  | 'ready'
  | 'stale'
  | 'offline'
  | 'failed';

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
  /** 当前生效的服务地址（本地配置优先于构建常量）。 */
  serverUrl: string;
  updateServerUrl: (url: string) => Promise<void>;
  /** 服务端能力探测（subjects / 账号册次），数学 tab 的显示判据。 */
  caps: ServerCaps;
  /** 当前缓存的卷（题面 + 作答草稿 + 判分结果）。 */
  paper: StoredPaper | null;
  /** 数学页的六种状态，见 MathScreen 的空态文案表。 */
  paperStatus: PaperStatus;
  paperMessage: string | null;
  paperBusy: boolean;
  refreshPaper: (force?: boolean) => Promise<void>;
  savePaperDraft: (code: string, draft: Record<string, PaperAnswerDraft>) => void;
  submitPaper: (code: string) => Promise<void>;
  setCloudScope: (scope: { grade?: number; volume?: number }) => Promise<void>;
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
  const [serverUrl, setServerUrlState] = useState('');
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
      if (config.baseUrl) setServerUrlState(config.baseUrl);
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
      setServerUrlState(clean);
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
      // 顺手把「这台服务端有没有数学题库」探出来，数学页首屏就不用等。
      void refreshCapabilities().catch(() => undefined);
      showToast('云端已连接');
    },
    [showToast],
  );

  /**
   * 已登录状态下改服务地址。
   * 不做「先退出再重登」的强制流程：地址是环境信息，账号是身份信息，
   * 换 IP / 从明文切 https 域名都不该把孩子攒的学习记录清掉。
   */
  const updateServerUrl = useCallback(
    async (url: string) => {
      const clean = url.trim().replace(/\/$/, '');
      if (!clean) throw new Error('请填写服务地址');
      const saved = await setServerUrl(clean);
      setServerUrlState(saved);
      await runSync();
      void refreshCapabilities().catch(() => undefined);
      showToast('服务地址已更新');
    },
    [showToast],
  );

  const logoutCloud = useCallback(async () => {
    await logoutApi().catch(() => undefined);
    await logoutSync();
    setCloudUser(null);
    setCloudStats(null);
    // 云端题库的卷里可能带着答案，退出登录就不再留在界面上（缓存本身按 14 天清理）。
    setPaper(null);
    setPaperStatus('idle');
    setPaperMessage(null);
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

  // ------------------------------------------------------------ 云端题库（数学）
  const [caps, setCaps] = useState<ServerCaps>(capabilities);
  const [paper, setPaper] = useState<StoredPaper | null>(null);
  const [paperStatus, setPaperStatus] = useState<PaperStatus>('idle');
  const [paperMessage, setPaperMessage] = useState<string | null>(null);
  const [paperBusy, setPaperBusy] = useState(false);
  const capsRef = useRef(caps);
  const paperRef = useRef<StoredPaper | null>(null);
  /** 作用域 → 上一次成功抽卷的时间，用来给切页抖动做节流。 */
  const paperFetchedAt = useRef<Record<string, number>>({});
  capsRef.current = caps;
  paperRef.current = paper;

  useEffect(() => {
    void loadCapabilities().then(setCaps);
    return onCapabilitiesChange(setCaps);
  }, []);

  /**
   * 进数学页时调用。服务端抽卷同日幂等，所以"每次进页都抽一次"是安全的；
   * 本机已有当天的卷就直接用，避免来回切页刷请求。
   */
  const refreshPaper = useCallback(async (force = false) => {
    if (!isLoggedIn()) {
      setPaper(null);
      setPaperStatus('needsLogin');
      setPaperMessage(null);
      return;
    }
    setPaperBusy(true);
    setPaperMessage(null);
    let next = capsRef.current;
    let probeError: string | null = null;
    try {
      next = await refreshCapabilities();
    } catch (error) {
      const status = (error as ApiError).status ?? 0;
      if (status === 401) {
        setPaperStatus('needsLogin');
        setPaperMessage('登录已过期，请在家长页重新登录');
        setPaperBusy(false);
        return;
      }
      probeError = status === 0 ? '连不上服务端，稍后再试' : (error as Error).message;
    }
    if (probeError) {
      // 探测本身没成功时**不能**说成「服务端未开启数学题库」——
      // 那是完全不同的两件事（实测踩过：地址失效时界面谎报服务端不支持）。
      const fallback = await findLatestPaper({
        course: 'math',
        grade: next.scope.grade,
        volume: next.scope.volume,
      });
      if (fallback) {
        setPaper(fallback);
        setPaperStatus('stale');
      } else {
        setPaper(null);
        setPaperStatus('offline');
      }
      setPaperMessage(probeError);
      setPaperBusy(false);
      return;
    }
    if (!next.serverSupportsMath) {
      setPaperStatus('unsupported');
      setPaperBusy(false);
      return;
    }
    const scope: PaperScope = {
      course: 'math',
      grade: next.scope.grade,
      volume: next.scope.volume,
    };
    const scopeName = `${scope.course}-${scope.grade}-${scope.volume}`;
    const fetchedAt = paperFetchedAt.current[scopeName] ?? 0;
    // 60 秒内已经拿到过同作用域的卷就不重复请求（切 tab 来回点不该刷网络）。
    // 不能只看本机缓存：家长在别处重抽过，服务端那张 active 卷已经换了号
    // （实测踩过：缓存里是已作废的 p2，服务端 active 的是 p3）。
    if (!force && paperRef.current && Date.now() - fetchedAt < 60_000) {
      setPaperStatus('ready');
      setPaperBusy(false);
      return;
    }
    try {
      const result = await api.drawPaper({
        course: scope.course,
        grade: scope.grade,
        volume: scope.volume,
        // 配比由 App 钉死（本期不做多选），不依赖服务端默认值哪天被改。
        mix: PAPER_MIX,
        redraw: force,
      });
      const existing = await loadPaper(result.paper.code);
      if (result.items.length === 0) {
        // 空卷一律当成失败处理：界面显示「共 0 题」比报错更难排查，
        // 而且它只可能来自契约错位（映射漏字段）而不是服务端真给了空卷。
        setPaper(existing ?? null);
        setPaperStatus(existing ? 'stale' : 'failed');
        setPaperMessage('这张卷没有取到题目，请重试');
        return;
      }
      const stored: StoredPaper = existing
        ? { ...existing, paper: result.paper, questions: result.items }
        : {
            paper: result.paper,
            questions: result.items,
            answers: {},
            grade: null,
            submittedAt: null,
            submitting: null,
            updatedAt: new Date().toISOString(),
          };
      await savePaper(stored, scope);
      paperFetchedAt.current[scopeName] = Date.now();
      setPaper(stored);
      setPaperStatus('ready');
    } catch (error) {
      const apiError = error as ApiError;
      const latest = await findLatestPaper(scope);
      if (latest) {
        // 有旧卷就先能练：界面会标注这是哪一天的卷（Q7 的离线兜底）。
        setPaper(latest);
        setPaperStatus('stale');
      } else {
        setPaper(null);
        setPaperStatus(apiError.status === 0 ? 'offline' : 'failed');
      }
      setPaperMessage(apiError.status === 0 ? '网络不可达，稍后再试' : apiError.message);
    } finally {
      setPaperBusy(false);
    }
  }, []);

  /** 逐题写答案都先落本机再考虑上传，所以这里只写缓存。 */
  const savePaperDraft = useCallback(
    (code: string, draft: Record<string, PaperAnswerDraft>) => {
      const current = paperRef.current;
      if (!current || current.paper.code !== code) return;
      const next: StoredPaper = {
        ...current,
        answers: { ...current.answers, ...draft },
      };
      setPaper(next);
      void savePaper(next, scopeOfMeta(next.paper));
    },
    [],
  );

  /** 错题回填：与内置题走同一条 upsert 语义（已存在则清零连对）。 */
  const collectPaperError = useCallback((payload: ErrorCreatePayload) => {
    const now = new Date().toISOString();
    setErrors((prev) => {
      const existing = prev.find((item) => item.id === payload.id);
      if (existing) {
        return prev.map((item) =>
          item.id === payload.id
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
      const item: QuestionError = {
        id: payload.id,
        kind: 'question',
        subject: payload.subject,
        unit: payload.unit,
        cause: '待分析',
        sourceLabel: payload.sourceLabel,
        createdAt: now,
        updatedAt: now,
        reviewCount: 0,
        correctStreak: 0,
        mastered: false,
        questionKind: payload.questionKind ?? 'choice',
        prompt: payload.prompt ?? '',
        options: payload.options,
        answerIndex: payload.answerIndex,
        acceptable: payload.acceptable,
        explanation: payload.explanation ?? '',
        skill: payload.skill ?? 'practice',
        questionCode: payload.questionCode,
      };
      return [...prev, item];
    });
    void enqueue({ kind: 'errorCreate', id: payload.id, payload }).then(() =>
      scheduleSync(),
    );
  }, []);

  /**
   * 交卷结果落地。同步层重放成功时也会调到这里，
   * 所以"离线交卷 → 回网自动出分"不需要界面在场。
   */
  const applyPaperGrade = useCallback(
    async (paperCode: string, grade: PaperGrade) => {
      const stored = await loadPaper(paperCode);
      if (!stored) return;
      const next: StoredPaper = { ...stored, grade, submitting: null };
      await savePaper(next, scopeOfMeta(next.paper));
      setPaper((prev) => (prev && prev.paper.code === paperCode ? next : prev));
      if (grade.reused) return;
      // 重做不再产生记录：一张卷只有一份成绩（服务端同样只存第一份）。
      const subject = courseToSubject(stored.paper.course);
      if (!subject) return;
      const title = paperTitle(stored.paper, subjectLabel(subject)).slice(0, 120);
      const summary = summarizeGrade(grade, stored.answers);
      finishSession({
        contentId: stored.paper.code,
        title,
        subject,
        // 数学练习记成 quiz：服务端 stats 只有 quiz 这一格看正确率，
        // 且不会污染"语文阅读 / 英语听力"两个既有口径。
        skill: 'quiz',
        correct: summary.correct,
        total: summary.total,
        shortTotal: summary.shortTotal,
        shortPassed: summary.shortPassed,
      });
      if (stateRef.current.settings.autoCollectErrors) {
        for (const result of wrongResults(grade)) {
          const question = stored.questions.find(
            (item) => item.code === result.code,
          );
          if (!question) continue;
          const payload = paperErrorPayload(result, question, {
            subject,
            sourceLabel: title,
            unit: stored.paper.unit,
            createdAt: new Date().toISOString(),
          });
          if (payload) collectPaperError(payload);
        }
      }
      showToast(
        grade.total > 0
          ? `数学判完成绩：对 ${grade.correct} / 共 ${grade.total}`
          : '数学卷已判分（本卷没有可自动判分的题）',
      );
    },
    [collectPaperError, finishSession, showToast],
  );

  useEffect(
    () =>
      onPaperGrade((code, grade) => {
        void applyPaperGrade(code, grade).catch((error) =>
          console.warn('apply paper grade failed', error),
        );
      }),
    [applyPaperGrade],
  );

  const submitPaper = useCallback(async (code: string) => {
    const current = paperRef.current;
    if (!current || current.paper.code !== code) return;
    if (current.grade) return;
    const submitting =
      current.submitting ?? {
        submissionId: submissionIdFor(code),
        at: Date.now(),
      };
    const pending: StoredPaper = { ...current, submitting, submittedAt: Date.now() };
    await savePaper(pending, scopeOfMeta(pending.paper));
    setPaper(pending);
    await enqueue({
      kind: 'paperSubmit',
      paperCode: code,
      payload: {
        submissionId: submitting.submissionId,
        answers: buildSubmitAnswers(current.questions, current.answers),
      },
    });
    await runSync();
    const stored = await loadPaper(code);
    if (stored?.grade) {
      setPaper(stored);
      setPaperMessage(null);
    } else {
      // 没出分不代表丢了：答卷已在队列里，回网会自动重放。
      setPaperMessage('已交卷，等待联网出分');
    }
  }, []);

  const setCloudScope = useCallback(
    async (patch: { grade?: number; volume?: number }) => {
      const next = await api.patchMe(patch);
      await applyScope(next);
      showToast(
        `已切到 ${next.grade} 年级${next.volume === 2 ? '下' : '上'}册`,
      );
      void refreshPaper(false);
    },
    [refreshPaper, showToast],
  );

  // 路由带着卷号进来时（含从旧通知/回看入口进），本机有缓存就直接用。
  useEffect(() => {
    if (screen?.type !== 'paper') return;
    const code = screen.code;
    if (paperRef.current?.paper.code === code) return;
    void loadPaper(code).then((found) => {
      if (found) setPaper(found);
      else void refreshPaper(false);
    });
  }, [refreshPaper, screen]);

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
    serverUrl,
    updateServerUrl,
    caps,
    paper,
    paperStatus,
    paperMessage,
    paperBusy,
    refreshPaper,
    savePaperDraft,
    submitPaper,
    setCloudScope,
  };

  return <LearningContext.Provider value={value}>{children}</LearningContext.Provider>;
}

export { dailyErrorLimit };
