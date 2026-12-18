import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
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

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  }, []);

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
      showToast('已存入错题本');
    },
    [showToast],
  );

  const updateErrorCause = useCallback((id: string, cause: ErrorCause) => {
    const now = new Date().toISOString();
    setErrors((prev) =>
      prev.map((error) => (error.id === id ? { ...error, cause, updatedAt: now } : error)),
    );
  }, []);

  const deleteError = useCallback(async (id: string) => {
    const item = errors.find((error) => error.id === id);
    if (item?.kind === 'photo') {
      try {
        const file = new File(item.imageUri);
        if (file.exists) file.delete();
      } catch (error) {
        console.warn('delete photo failed', error);
      }
    }
    setErrors((prev) => prev.filter((error) => error.id !== id));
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
  const stats = useMemo(() => getStats(state, errors, today), [state, errors, today]);
  const badges = useMemo(() => getBadges(state, errors), [state, errors]);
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
  };

  return <LearningContext.Provider value={value}>{children}</LearningContext.Provider>;
}

export { dailyErrorLimit };
