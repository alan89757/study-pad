import AsyncStorage from '@react-native-async-storage/async-storage';

import type {
  PaperAnswerDraft,
  PaperGrade,
  PaperMeta,
  PaperQuestionType,
  PaperQuestionView,
  StoredAnswer,
} from '../types';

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

// ---------------------------------------------------------------- 题库契约
//
// 服务端的 JSON 是宽松形状（可能缺字段），这里统一做一次收敛再交给界面，
// 免得某个字段变成 undefined 之后在渲染处崩掉——内置题那批数据是 TS 字面量，
// 从来没有这种不确定性，云端数据有。

export interface SubjectEntry {
  code: string;
  label: string;
  enabled: boolean;
}

export interface PaperDrawRequest {
  course: string;
  grade: number;
  volume: number;
  unit?: string;
  limit?: number;
  excludeDays?: number;
  minQuestions?: number;
  redraw?: boolean;
  mix?: Record<string, number>;
}

export interface PaperSubmitRequest {
  submissionId: string;
  answers: {
    code: string;
    answer?: PaperAnswerDraft | null;
    self?: { passed: boolean } | null;
  }[];
}

export interface PaperResponse {
  paper: PaperMeta;
  view: string;
  items: PaperQuestionView[];
  reused?: boolean;
}

/**
 * App 侧显式钉死的题型配比。
 * 服务端默认已经是 multi:0，但那是「默认值」而不是「承诺」——
 * 后端哪天把多选加进默认配比，App 会静默收到判不了的题（多选在
 * QuestionFlow 里只有一个 answerIndex）。写在这里等于把「本期不做多选」
 * 记进请求本身。
 */
export const PAPER_MIX: Record<PaperQuestionType, number> = {
  single: 0.45,
  judge: 0.25,
  fill: 0.2,
  essay: 0.1,
  multi: 0,
};

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toPaperMeta(raw: unknown): PaperMeta {
  const row = (raw ?? {}) as Record<string, unknown>;
  return {
    code: asString(row.code),
    course: asString(row.course, 'math'),
    grade: asNumber(row.grade, 4),
    volume: asNumber(row.volume, 1),
    unit: asString(row.unit),
    questionCount: asNumber(row.questionCount),
    status: asString(row.status, 'active'),
    drawnDate: asString(row.drawnDate),
  };
}

function toPaperQuestion(raw: unknown): PaperQuestionView {
  const row = (raw ?? {}) as Record<string, unknown>;
  const options = Array.isArray(row.options)
    ? (row.options as unknown[]).map((item) => {
        const option = (item ?? {}) as Record<string, unknown>;
        return { key: asString(option.key), text: asString(option.text) };
      })
    : null;
  return {
    code: asString(row.code),
    type: (asString(row.type, 'single') as PaperQuestionType) ?? 'single',
    stem: asString(row.stem),
    options,
    material: typeof row.material === 'string' ? row.material : null,
    unit: asString(row.unit),
    knowledge: asString(row.knowledge),
    sortOrder: asNumber(row.sortOrder),
  };
}

function mapPaperResponse(data: Record<string, unknown>): PaperResponse {
  const items = Array.isArray(data.items) ? data.items : [];
  return {
    paper: toPaperMeta(data.paper),
    view: asString(data.view, 'answer'),
    items: items.map(toPaperQuestion),
    reused: typeof data.reused === 'boolean' ? data.reused : undefined,
  };
}

function mapSubmitResponse(data: Record<string, unknown>): PaperGrade {
  const results = Array.isArray(data.results) ? data.results : [];
  return {
    submissionId: asString(data.submissionId),
    reused: Boolean(data.reused),
    correct: asNumber(data.correct),
    total: asNumber(data.total),
    skipped: asNumber(data.skipped),
    gradedDate: asString(data.gradedDate),
    results: results.map((raw) => {
      const row = (raw ?? {}) as Record<string, unknown>;
      return {
        code: asString(row.code),
        type: asString(row.type, 'single') as PaperQuestionType,
        given: (row.given as PaperAnswerDraft) ?? null,
        self: typeof row.self === 'boolean' ? row.self : null,
        gradable: Boolean(row.gradable),
        correct: Boolean(row.correct),
        answer: (row.answer as StoredAnswer) ?? null,
        answerRaw: typeof row.answerRaw === 'string' ? row.answerRaw : null,
        explanation: typeof row.explanation === 'string' ? row.explanation : null,
      };
    }),
  };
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

  // ------------------------------------------------------------ 题库 / 抽卷

  subjects: async (): Promise<SubjectEntry[]> => {
    const { data } = await request('/subjects');
    const items = (data as { items?: unknown[] }).items ?? [];
    return items.map((raw) => {
      const item = raw as { code?: string; label?: string; enabled?: boolean };
      return {
        code: String(item.code ?? ''),
        label: String(item.label ?? item.code ?? ''),
        enabled: Boolean(item.enabled),
      };
    });
  },

  me: async (): Promise<{ id: number; username: string; grade: number; volume: number }> => {
    const { data } = await request('/auth/me');
    const row = data as {
      id?: number;
      username?: string;
      grade?: number;
      volume?: number;
    };
    return {
      id: Number(row.id ?? 0),
      username: String(row.username ?? ''),
      // 后端 NOT NULL DEFAULT 4 / 1，缺字段时退回同一默认值。
      grade: Number(row.grade ?? 4),
      volume: Number(row.volume ?? 1),
    };
  },

  /** 家长页改教材册次；服务端只接受 grade / volume 两个字段。 */
  patchMe: async (patch: { grade?: number; volume?: number }) => {
    const { data } = await request('/auth/me', { method: 'PATCH', body: patch });
    const row = data as { grade?: number; volume?: number };
    return { grade: Number(row.grade ?? 4), volume: Number(row.volume ?? 1) };
  },

  /**
   * 抽今日一卷。同一天同一作用域服务端幂等（reused:true 返回同一张卷），
   * 所以进 tab 就调用是安全的。响应是答题视图，不含答案与解析。
   *
   * 注意 request() 返回的是 { data, etag }，映射前必须先取 data——
   * 漏掉这一步不会报错，只会得到一张「共 0 题」的空卷（真机上踩过）。
   */
  drawPaper: (input: PaperDrawRequest) =>
    request('/papers/draw', { method: 'POST', body: input }).then(
      (r) => mapPaperResponse(r.data),
    ),

  paper: (code: string, view: 'answer' | 'manage' = 'answer') =>
    request(`/papers/${encodeURIComponent(code)}?view=${view}`).then((r) =>
      mapPaperResponse(r.data),
    ),

  /** 交卷：服务端判分。返回逐题对错 + 正确答案 + 解析（答案此刻才下发）。 */
  submitPaper: (code: string, body: PaperSubmitRequest) =>
    request(`/papers/${encodeURIComponent(code)}/submit`, {
      method: 'POST',
      body,
    }).then((r) => mapSubmitResponse(r.data)),
};

export { CONFIG_KEY };
