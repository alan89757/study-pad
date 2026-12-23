import AsyncStorage from '@react-native-async-storage/async-storage';

import { api } from './api/client';
import type { CloudScope } from './types';

/**
 * 服务端能力探测（DESIGN.md §12.4 里提到的 SERVER_SUPPORTS_MATH 开关）。
 *
 * 为什么做成运行期探测而不是编译期常量：APK 的服务地址是运行期可改的
 * （家长页「云端同步」，见 api/client.ts 的注释），同一份安装包可能指向
 * 旧后端、指向另一台机器、或者指向还没录题的新库。写死在构建里就意味着
 * 换后端要重打包，而探测一次 `/api/subjects` 就能把「这台服务端到底有没有
 * 数学题库」问清楚，问不出来时数学 tab 显示空态而不是崩在 404 上。
 */

const CAPS_KEY = 'xiaobu:caps:v1';

export interface ServerCaps {
  /** 服务端 subjects 表里有 math 且 enabled。 */
  serverSupportsMath: boolean;
  /** 题目总数（来自抽卷失败时的提示语，不作为判据，只用于空态文案）。 */
  subjects: { code: string; label: string; enabled: boolean }[];
  scope: CloudScope;
  checkedAt: number | null;
}

const DEFAULT_CAPS: ServerCaps = {
  serverSupportsMath: false,
  subjects: [],
  // 与后端 users.grade / volume 的默认值一致（四年级上册）。
  scope: { grade: 4, volume: 1 },
  checkedAt: null,
};

let current: ServerCaps = DEFAULT_CAPS;
const listeners = new Set<(caps: ServerCaps) => void>();

export function capabilities(): ServerCaps {
  return current;
}

export function onCapabilitiesChange(listener: (caps: ServerCaps) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function persist(next: ServerCaps) {
  current = next;
  for (const listener of listeners) listener(next);
  await AsyncStorage.setItem(CAPS_KEY, JSON.stringify(next)).catch(() => undefined);
}

/** 冷启动先读上次的探测结果，保证数学 tab 首屏不用等网络。 */
export async function loadCapabilities(): Promise<ServerCaps> {
  try {
    const raw = await AsyncStorage.getItem(CAPS_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<ServerCaps>;
      await persist({
        ...DEFAULT_CAPS,
        ...saved,
        scope: { ...DEFAULT_CAPS.scope, ...(saved.scope ?? {}) },
        subjects: saved.subjects ?? [],
      });
    }
  } catch {
    current = DEFAULT_CAPS;
  }
  return current;
}

/**
 * 探测服务端能力。任何失败都保留上一次的结论（可能是空默认值），
 * 只把错误抛给调用方显示文案，不让数学 tab 变成白屏。
 */
export async function refreshCapabilities(): Promise<ServerCaps> {
  const [subjects, me] = await Promise.all([api.subjects(), api.me()]);
  await persist({
    serverSupportsMath: subjects.some(
      (item) => item.code === 'math' && item.enabled,
    ),
    subjects,
    scope: { grade: me.grade, volume: me.volume },
    checkedAt: Date.now(),
  });
  return current;
}

/** 家长页改完册次后本地同步一下，避免还要等下一次探测。 */
export async function applyScope(scope: CloudScope) {
  await persist({ ...current, scope: { ...current.scope, ...scope } });
}

export { CAPS_KEY, DEFAULT_CAPS };
