import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import type { AuthTokens } from '@/types';

const TOKENS_KEY = 'auth.tokens';

interface AuthUser {
  id: string;
  role: string;
  fullName?: string;
  phone?: string;
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  userId: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;

  setTokens: (tokens: AuthTokens) => void;
  clearTokens: () => void;
  hydrate: () => Promise<void>;
  requestOtp: (phone: string) => Promise<void>;
  verifyOtp: (phone: string, code: string) => Promise<void>;
  login: (phone: string, password?: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  accessToken: null,
  refreshToken: null,
  userId: null,
  user: null,
  isAuthenticated: false,
  isLoading: false,
  error: null,

  setTokens: (tokens: AuthTokens) => {
    const user: AuthUser = { id: tokens.userId, role: tokens.role, fullName: tokens.fullName };
    set({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      userId: tokens.userId,
      user,
      isAuthenticated: true,
      error: null,
      isLoading: false,
    });
    void SecureStore.setItemAsync(TOKENS_KEY, JSON.stringify(tokens)).catch(() => undefined);
  },

  clearTokens: async () => {
    await SecureStore.deleteItemAsync(TOKENS_KEY);
    set({ accessToken: null, refreshToken: null, userId: null, user: null, isAuthenticated: false, isLoading: false });
  },

  hydrate: async () => {
    set((s) => ({ ...s, isLoading: true }));
    try {
      const raw = await SecureStore.getItemAsync(TOKENS_KEY);
      if (raw) {
        const tokens = JSON.parse(raw) as AuthTokens;
        set({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          userId: tokens.userId,
          user: { id: tokens.userId, role: tokens.role, fullName: tokens.fullName },
          isAuthenticated: true,
          isLoading: false,
        });
      } else {
        set((s) => ({ ...s, isLoading: false }));
      }
    } catch {
      set((s) => ({ ...s, isLoading: false }));
    }
  },

  requestOtp: async (phone: string) => {
    const { authApi } = await import('@/api/endpoints');
    await authApi.requestOtp(phone);
  },

  verifyOtp: async (phone: string, code: string) => {
    const { authApi } = await import('@/api/endpoints');
    const tokens = await authApi.verifyOtp(phone, code);
    useAuthStore.getState().setTokens(tokens);
    router.replace('/(tabs)');
  },

  login: async (phone: string, password?: string) => {
    const { authApi } = await import('@/api/endpoints');
    const tokens = await authApi.login(phone, password);
    useAuthStore.getState().setTokens(tokens);
    router.replace('/(tabs)');
  },

  logout: async () => {
    try {
      const { authApi } = await import('@/api/endpoints');
      await authApi.revoke();
    } catch {
      /* proceed with local logout */
    }
    await useAuthStore.getState().clearTokens();
    router.replace('/(auth)');
  },
}));
