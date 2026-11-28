import Constants from 'expo-constants';
import { useAuthStore } from '@/store/auth.store';
import type { AuthTokens } from '@/types';

const API_BASE = (Constants.expoConfig?.extra?.API_URL as string) || 'http://10.0.2.2:3000';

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

export async function apiFetch<T = any>(
  path: string,
  init?: RequestInit & { token?: string; skipAuth?: boolean },
): Promise<T> {
  const opts = init ?? {};
  const token = opts.token ?? useAuthStore.getState().accessToken ?? undefined;
  const headers = new Headers(opts.headers);
  if (token && !opts.skipAuth) headers.set('Authorization', `Bearer ${token}`);
  headers.set('Content-Type', 'application/json');

  const request = async (): Promise<Response> =>
    fetch(`${API_BASE}${path}`, { ...opts, headers });

  let res = await request();

  if (res.status === 401 && !opts.skipAuth) {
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

export async function apiGet<T = any>(path: string, init?: RequestInit & { token?: string; skipAuth?: boolean }): Promise<T> {
  return apiFetch<T>(path, init);
}

export async function apiPost<T = any>(
  path: string,
  body?: unknown,
  init?: RequestInit & { token?: string; skipAuth?: boolean },
): Promise<T> {
  return apiFetch<T>(path, { ...init, method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
}

export async function apiPut<T = any>(
  path: string,
  body?: unknown,
  init?: RequestInit & { token?: string; skipAuth?: boolean },
): Promise<T> {
  return apiFetch<T>(path, { ...init, method: 'PUT', body: body === undefined ? undefined : JSON.stringify(body) });
}

export async function apiPatch<T = any>(
  path: string,
  body?: unknown,
  init?: RequestInit & { token?: string; skipAuth?: boolean },
): Promise<T> {
  return apiFetch<T>(path, { ...init, method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) });
}

export async function apiDelete<T = any>(path: string, init?: RequestInit & { token?: string; skipAuth?: boolean }): Promise<T> {
  return apiFetch<T>(path, { ...init, method: 'DELETE' });
}

export function apiBase(): string {
  return API_BASE;
}
