import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * 后端接口客户端。
 *
 * 地址与密钥的来源优先级：本地配置（家长页「云端同步」里填的）> 构建常量
 * （EXPO_PUBLIC_*）。把地址做成运行期可改，是为了将来从明文 IP 切到
 * https 域名时不用重新打 APK。
 */

const CONFIG_KEY = 'xiaobu:api:v1';

export interface ApiConfig {
  baseUrl: string;
  apiKey: string;
  token: string | null;
  user: { id: number; username: string } | null;
  expiresAt: string | null;
}

export interface ApiError extends Error {
  status: number;
  issues?: { path: string; message: string }[];
}

const BUILD_DEFAULTS: ApiConfig = {
  baseUrl: (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, ''),
  apiKey: process.env.EXPO_PUBLIC_API_KEY ?? '',
  token: null,
  user: null,
  expiresAt: null,
};

let current: ApiConfig = { ...BUILD_DEFAULTS };
let loaded = false;

export async function loadApiConfig(): Promise<ApiConfig> {
  try {
    const raw = await AsyncStorage.getItem(CONFIG_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<ApiConfig>;
      current = {
        ...BUILD_DEFAULTS,
        ...saved,
        baseUrl: (saved.baseUrl ?? current.baseUrl ?? '').replace(/\/$/, ''),
      };
    }
  } catch {
    /* 读不到就用构建默认值 */
  }
  loaded = true;
  return current;
}

export function apiConfig(): ApiConfig {
  return current;
}

/** 未配置时也算「已登录」的判据：必须有地址 + 密钥 + token。 */
export function isConfigured(): boolean {
  return Boolean(current.baseUrl && current.apiKey && current.token);
}

export function isLoggedIn(): boolean {
  if (Date.parse(current.expiresAt ?? '0') <= Date.now()) return false;
  return isConfigured();
}

async function persist(next: ApiConfig) {
  current = next;
  await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(next)).catch(() => undefined);
}

export async function setServerUrl(baseUrl: string) {
  const clean = baseUrl.trim().replace(/\/$/, '');
  await persist({ ...current, baseUrl: clean });
  return clean;
}

export async function logoutApi() {
  const token = current.token;
  if (token) {
    await request('/auth/logout', { method: 'POST' }).catch(() => undefined);
  }
  await persist({ ...current, token: null, user: null, expiresAt: null });
}

export async function loginApi(username: string, password: string) {
  if (!current.baseUrl) throw new Error('请先填写服务地址');
  const { data: body } = await request('/auth/login', {
    method: 'POST',
    body: { username, password },
    auth: false,
  });
  const token = body.token as string;
  const expiresAt = body.expiresAt as string;
  const user = body.user as { id: number; username: string };
  await persist({ ...current, token, user, expiresAt });
  return { user, token, expiresAt };
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** multipart 用：直接传 FormData，不设 Content-Type，让 RN 带 boundary。 */
  form?: FormData;
  headers?: Record<string, string>;
  auth?: boolean;
  ifMatch?: string;
}

async function request(path: string, options: RequestOptions = {}) {
  if (!current.baseUrl) throw new Error('未配置服务地址');
  const headers: Record<string, string> = {
    'X-API-Key': current.apiKey,
    ...options.headers,
  };
  if (options.auth !== false && current.token) {
    headers.Authorization = `Bearer ${current.token}`;
  }
  if (options.ifMatch) headers['If-Match'] = options.ifMatch;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(current.baseUrl + path, {
      method: options.method ?? 'GET',
      headers,
      body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
    });
  } catch (error) {
    throw withStatus(error instanceof Error ? error.message : '网络不可达', 0);
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }
  if (!response.ok) {
    const message =
      (parsed as { message?: string | string[] } | null)?.message ??
      `HTTP ${response.status}`;
    throw withStatus(
      Array.isArray(message) ? message.join('；') : String(message),
      response.status,
      (parsed as { errors?: ApiError['issues'] })?.errors,
    );
  }
  return {
    data: parsed as Record<string, unknown>,
    etag: response.headers.get('etag') ?? undefined,
  };
}

function withStatus(message: string, status: number, issues?: ApiError['issues']): ApiError {
  const error = new Error(message) as ApiError;
  error.status = status;
  error.issues = issues;
  return error;
}

// ---------------------------------------------------------------- 业务调用

export const api = {
  health: () => request('/health', { auth: false }).then((r) => r.data),

  snapshot: () => request('/snapshot').then((r) => r as { data: Record<string, unknown>; etag?: string }),

  putSnapshot: (body: unknown, ifMatch?: string) =>
    request('/snapshot', { method: 'PUT', body, ifMatch }).then((r) => r.data),

  appendSessions: (sessions: unknown[]) =>
    request('/sessions/batch', { method: 'POST', body: { sessions } }).then((r) => r.data),

  completeDay: (date: string) =>
    request(`/days/${encodeURIComponent(date)}/complete`, { method: 'POST' }).then((r) => r.data),

  createError: (payload: unknown) =>
    request('/errors', { method: 'POST', body: payload }).then((r) => r.data),

  patchError: (id: string, payload: unknown) =>
    request(`/errors/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }).then((r) => r.data),

  deleteError: (id: string) =>
    request(`/errors/${encodeURIComponent(id)}`, { method: 'DELETE' }).then((r) => r.data),

  reviewError: (id: string, payload: unknown) =>
    request(`/errors/${encodeURIComponent(id)}/reviews`, { method: 'POST', body: payload }).then(
      (r) => r.data,
    ),

  redeem: (payload: unknown) =>
    request('/redemptions', { method: 'POST', body: payload }).then((r) => r.data),

  stats: (days = 366) =>
    request(`/stats?days=${days}`).then((r) => r.data as Record<string, unknown>),

  badges: () => request('/badges').then((r) => (r.data as { badges: unknown[] }).badges),

  /** 照片单独走 multipart：不进 JSON body，避免撞请求体上限。 */
  uploadPhoto: async (errorId: string, form: FormData) => {
    const { data } = await request(`/errors/${encodeURIComponent(errorId)}/photo`, {
      method: 'POST',
      form,
    });
    return data as { fileId: number; url: string; mime: string; reused: boolean };
  },

  /** 照片地址需要带 Bearer 才能取，交给 <Image> 用前先换成签名链接。 */
  fileUrl: (fileId: number) => `${current.baseUrl}/files/${fileId}`,

  /** 换取带签名的短期照片链接（<Image> 带不了请求头，只能靠签名）。 */
  photoHref: async (errorId: string) => {
    const { data } = await request(
      `/errors/${encodeURIComponent(errorId)}/photo-url`,
    );
    const href = (data as { url?: string }).url;
    return href ? current.baseUrl + href : null;
  },
};

export { CONFIG_KEY };
