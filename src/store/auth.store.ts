import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import type { AuthTokens, CustomerProfile } from '@/types';
import { normalizePhone } from '@/utils/phone';
import { isOnboardingComplete } from '@/utils/onboarding';

const TOKENS_KEY = 'auth.tokens';
const ONBOARDING_STEP_KEY = 'onboarding.step';

export interface AuthUser {
  id: string;
  role: string;
  fullName?: string;
  phone?: string;
}

export interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  userId: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  /** True once secure-store hydration has completed (successfully or not). */
  hydrated: boolean;
  /** Back-compat alias for in-flight state. */
  isLoading: boolean;
  error: string | null;

  /** Customer profile loaded from the server. */
  profile: CustomerProfile | null;
  profileLoaded: boolean;
  profileLoading: boolean;
  /** Server-derived onboarding completeness. */
  onboardingComplete: boolean;

  setTokens: (tokens: AuthTokens) => void;
  clearTokens: () => Promise<void>;
  hydrate: () => Promise<void>;
  requestOtp: (phone: string) => Promise<void>;
  /** Verify OTP. Does NOT navigate; resolves with tokens. Routing is decided by the caller. */
  verifyOtp: (phone: string, code: string) => Promise<AuthTokens>;
  login: (phone: string, password?: string) => Promise<AuthTokens>;
  logout: () => Promise<void>;
  /** Fetch `/customers/me`; updates `profile`, `onboardingComplete`. */
  loadProfile: () => Promise<CustomerProfile | null>;
  /** Patch profile (e.g. fullName) and refresh local state. */
  updateProfile: (data: { fullName?: string; email?: string; avatarUrl?: string }) => Promise<CustomerProfile>;
  /** Persist onboarding progress for resume-on-relaunch. */
  setOnboardingStep: (step: string) => Promise<void>;
  getOnboardingStep: () => Promise<string | null>;
  clearOnboardingStep: () => Promise<void>;
}

function tokensToUser(tokens: AuthTokens): AuthUser {
  return { id: tokens.userId, role: tokens.role, fullName: tokens.fullName, phone: tokens.phone };
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  accessToken: null,
  refreshToken: null,
  userId: null,
  user: null,
  isAuthenticated: false,
  hydrated: false,
  isLoading: false,
  error: null,
  profile: null,
  profileLoaded: false,
  profileLoading: false,
  onboardingComplete: false,

  setTokens: (tokens: AuthTokens) => {
    const user = tokensToUser(tokens);
    set({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      userId: tokens.userId,
      user,
      isAuthenticated: true,
      error: null,
      isLoading: false,
      // Seed from token payload, then loadProfile() refreshes from server.
      onboardingComplete: tokens.onboardingComplete ?? isOnboardingComplete({ fullName: tokens.fullName }),
    });
    void SecureStore.setItemAsync(TOKENS_KEY, JSON.stringify(tokens)).catch(() => undefined);
  },

  clearTokens: async () => {
    try {
      await SecureStore.deleteItemAsync(TOKENS_KEY);
    } catch {
      /* ignore */
    }
    set({
      accessToken: null,
      refreshToken: null,
      userId: null,
      user: null,
      isAuthenticated: false,
      isLoading: false,
      profile: null,
      profileLoaded: false,
      profileLoading: false,
      onboardingComplete: false,
    });
  },

  hydrate: async () => {
    set({ isLoading: true });
    try {
      const raw = await SecureStore.getItemAsync(TOKENS_KEY);
      if (raw) {
        const tokens = JSON.parse(raw) as AuthTokens;
        set({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          userId: tokens.userId,
          user: tokensToUser(tokens),
          isAuthenticated: true,
          onboardingComplete: tokens.onboardingComplete ?? isOnboardingComplete({ fullName: tokens.fullName }),
        });
        // Best-effort: restore full profile + verify session is still valid
        // BEFORE marking hydration complete (root routing waits on this).
        await get().loadProfile();
      }
    } catch {
      // Corrupt storage → treat as unauthenticated.
      await get().clearTokens();
    } finally {
      // Hydration has resolved either way; root routing may now proceed.
      set({ hydrated: true, isLoading: false });
    }
  },

  requestOtp: async (phone: string) => {
    const { authApi } = await import('@/api/endpoints');
    await authApi.requestOtp(normalizePhone(phone));
  },

  verifyOtp: async (phone: string, code: string) => {
    const { authApi } = await import('@/api/endpoints');
    const tokens = await authApi.verifyOtp(normalizePhone(phone), code.trim());
    get().setTokens(tokens);
    // Load profile to determine onboarding completion before routing.
    await get().loadProfile();
    return tokens;
  },

  login: async (phone: string, password?: string) => {
    const { authApi } = await import('@/api/endpoints');
    const tokens = await authApi.login(normalizePhone(phone), password);
    get().setTokens(tokens);
    await get().loadProfile();
    return tokens;
  },

  loadProfile: async () => {
    const { customersApi } = await import('@/api/endpoints');
    if (!get().accessToken) {
      set({ profileLoaded: true });
      return null;
    }
    set({ profileLoading: true });
    try {
      const profile = await customersApi.me();
      const onboardingComplete = profile.onboardingComplete ?? isOnboardingComplete(profile);
      set((s) => ({
        profile,
        profileLoaded: true,
        profileLoading: false,
        onboardingComplete,
        user: s.user ? { ...s.user, fullName: profile.fullName, phone: profile.phone ?? s.user.phone } : s.user,
      }));
      return profile;
    } catch (err) {
      // Expired/invalid session → apiFetch already attempted refresh; clear local state.
      if ((err as { statusCode?: number })?.statusCode === 401) {
        await get().clearTokens();
      }
      // Don't hang routing; mark profile as loaded (best-effort) and let
      // onboarding/auth guards react to current state.
      set({ profileLoading: false, profileLoaded: true });
      return null;
    }
  },

  updateProfile: async (data) => {
    const { customersApi } = await import('@/api/endpoints');
    const profile = await customersApi.update(data);
    const onboardingComplete = profile.onboardingComplete ?? isOnboardingComplete(profile);
    set((s) => ({
      profile,
      onboardingComplete,
      user: s.user ? { ...s.user, fullName: profile.fullName, phone: profile.phone ?? s.user.phone } : s.user,
    }));
    return profile;
  },

  setOnboardingStep: async (step: string) => {
    await SecureStore.setItemAsync(ONBOARDING_STEP_KEY, step).catch(() => undefined);
  },
  getOnboardingStep: async () => {
    try {
      return await SecureStore.getItemAsync(ONBOARDING_STEP_KEY);
    } catch {
      return null;
    }
  },
  clearOnboardingStep: async () => {
    await SecureStore.deleteItemAsync(ONBOARDING_STEP_KEY).catch(() => undefined);
  },

  logout: async () => {
    try {
      const { authApi } = await import('@/api/endpoints');
      await authApi.revoke();
    } catch {
      /* proceed with local logout */
    }
    await get().clearTokens();
    await get().clearOnboardingStep();
    // Navigation handled by root guards reacting to isAuthenticated=false.
  },
}));
