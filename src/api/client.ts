import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { useAuthStore } from '@/store/auth.store';
import type { AuthTokens } from '@/types';

/** Configurable request timeout (ms). Override with `EXPO_PUBLIC_API_TIMEOUT_MS`. */
export const DEFAULT_REQUEST_TIMEOUT_MS = Number(process.env.EXPO_PUBLIC_API_TIMEOUT_MS ?? 15000);

/** Backend origin. Precedence: EXPO_PUBLIC_API_URL > app.json extra.API_URL > derived dev default. */
export const API_BASE = resolveApiBase();

function resolveApiBase(): string {
  const envUrl = (process.env.EXPO_PUBLIC_API_URL ?? '').trim();
  const extraUrl = ((Constants.expoConfig?.extra?.API_URL as string | undefined) ?? '').trim();
  const configured = (envUrl || extraUrl || deriveDefaultApiBase()).replace(/\/+$/, '');
  return configured;
}

/**
 * Clean dev defaults per target:
 *  - web → http://localhost:3000
 *  - Android emulator → http://10.0.2.2:3000 (host loopback alias)
 *  - iOS simulator → http://localhost:3000
 *  - physical device → derive host from Metro `hostUri` on the same LAN
 *
 * For anything non-local set `EXPO_PUBLIC_API_URL` (or app.json `extra.API_URL`).
 */
function deriveDefaultApiBase(): string {
  const port = (process.env.EXPO_PUBLIC_API_PORT ?? '3000').trim() || '3000';
  if (Platform.OS === 'web') return `http://localhost:${port}`;

  const hostUri =
    (Constants.expoConfig as { hostUri?: string } | null | undefined)?.hostUri ??
    (Constants as { manifest2?: { extra?: { expoGo?: { debuggerHost?: string } } } }).manifest2?.extra?.expoGo?.debuggerHost;
  const metroHost = hostUri?.split(':')[0]?.trim();
  const localHosts = new Set(['', 'localhost', '127.0.0.1']);
  // Physical device / simulator reaching Metro over LAN: reuse that host for the API.
  if (metroHost && !localHosts.has(metroHost) && metroHost !== '10.0.2.2') {
    return `http://${metroHost}:${port}`;
  }
  // Android emulator maps host loopback to 10.0.2.2.
  if (Platform.OS === 'android') return `http://10.0.2.2:${port}`;
  // iOS simulator shares the host network.
  return `http://localhost:${port}`;
}

export interface ApiErrorLike {
  statusCode: number;
  message: string;
  error?: string;
  path?: string;
}

export class ApiError extends Error implements ApiErrorLike {
  statusCode: number;
  error?: string;
  path?: string;

  constructor(message: string, statusCode: number, extra?: { error?: string; path?: string }) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.error = extra?.error;
    this.path = extra?.path;
  }
}

const TIMED_OUT_MESSAGE = 'Request timed out. Check your server connection.';
const UNREACHABLE_MESSAGE = 'Unable to reach the server. Check your connection and server address.';

type ApiFetchInit = RequestInit & { token?: string; skipAuth?: boolean; timeoutMs?: number };

export async function apiFetch<T = any>(path: string, init?: ApiFetchInit): Promise<T> {
  const opts = init ?? {};
  const { token: tokenOpt, skipAuth, timeoutMs, ...fetchOpts } = opts;
  const token = tokenOpt ?? useAuthStore.getState().accessToken ?? undefined;
  const headers = new Headers(fetchOpts.headers);
  if (token && !skipAuth) headers.set('Authorization', `Bearer ${token}`);
  headers.set('Content-Type', 'application/json');
  const requestTimeoutMs = timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;

  const request = async (): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
    try {
      return await fetch(`${API_BASE}${path}`, { ...fetchOpts, headers, signal: controller.signal });
    } catch {
      if (controller.signal.aborted) {
        throw new ApiError(TIMED_OUT_MESSAGE, 408, { path: `${API_BASE}${path}` });
      }
      throw new ApiError(UNREACHABLE_MESSAGE, 0, { path: `${API_BASE}${path}` });
    } finally {
      clearTimeout(timer);
    }
  };

  let res = await request();

  if (res.status === 401 && !skipAuth) {
    const store = useAuthStore;
    const refreshToken = store.getState().refreshToken;
    let refreshed = false;
    if (refreshToken) {
      try {
        const { authApi } = await import('@/api/endpoints');
        const tokens: AuthTokens = await authApi.refresh(refreshToken);
        store.getState().setTokens(tokens);
        refreshed = true;
      } catch {
        store.getState().clearTokens();
      }
    }
    if (refreshed) {
      headers.set('Authorization', `Bearer ${store.getState().accessToken}`);
      res = await request();
    } else {
      res = new Response(JSON.stringify({ statusCode: 401, message: 'Unauthorized' }), { status: 401 });
    }
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = body?.message ?? `HTTP ${res.status}`;
    throw new ApiError(err, res.status, { error: body?.error, path: res.url });
  }
  const data = body?.data !== undefined ? body.data : body;
  return data as T;
}

export async function apiGet<T = any>(path: string, init?: ApiFetchInit): Promise<T> {
  return apiFetch<T>(path, init);
}

export async function apiPost<T = any>(path: string, body?: unknown, init?: ApiFetchInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
}

export async function apiPut<T = any>(path: string, body?: unknown, init?: ApiFetchInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: 'PUT', body: body === undefined ? undefined : JSON.stringify(body) });
}

export async function apiPatch<T = any>(path: string, body?: unknown, init?: ApiFetchInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) });
}

export async function apiDelete<T = any>(path: string, init?: ApiFetchInit): Promise<T> {
  return apiFetch<T>(path, { ...init, method: 'DELETE' });
}

export function apiBase(): string {
  return API_BASE;
}
