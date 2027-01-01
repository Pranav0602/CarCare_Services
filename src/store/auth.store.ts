import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import type { AuthTokens, CustomerProfile, GarageSummary } from '@/types';
import { normalizePhone } from '@/utils/phone';
import { isOnboardingComplete } from '@/utils/onboarding';
import { queryClient } from '@/query-client';
import { useCartStore } from './cart.store';
import { useBookingStore } from './booking.store';
import { useActiveVehicleStore } from './active-vehicle.store';
import { useMapStore } from './map.store';

const TOKENS_KEY = 'auth.tokens';
const ONBOARDING_STEP_KEY = 'onboarding.step';

export interface AuthUser {
  id: string;
  role: string;
  fullName?: string;
  phone?: string;
  email?: string | null;
}

export interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  userId: string | null;
  user: AuthUser | null;
  role: string | null;
  accountStatus: string | null;
  mustChangePassword: boolean;
  garages: GarageSummary[];
  isAuthenticated: boolean;
  hydrated: boolean;
  isLoading: boolean;
  error: string | null;
  profile: CustomerProfile | null;
  profileLoaded: boolean;
  profileLoading: boolean;
  onboardingComplete: boolean;

  setTokens: (tokens: AuthTokens) => void;
  clearTokens: () => Promise<void>;
  hydrate: () => Promise<void>;
  requestOtp: (phone: string) => Promise<void>;
  verifyOtp: (phone: string, code: string, portal?: 'CUSTOMER' | 'GARAGE_OWNER') => Promise<AuthTokens>;
  login: (identifier: string, password?: string) => Promise<AuthTokens>;
  adminLogin: (identifier: string, password: string) => Promise<AuthTokens>;
  setPassword: (password: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<AuthTokens>;
  logout: () => Promise<void>;
  loadProfile: () => Promise<CustomerProfile | null>;
  updateProfile: (data: { fullName?: string; email?: string; avatarUrl?: string }) => Promise<CustomerProfile>;
  setOnboardingStep: (step: string) => Promise<void>;
  getOnboardingStep: () => Promise<string | null>;
  clearOnboardingStep: () => Promise<void>;
}

function tokensToUser(tokens: AuthTokens): AuthUser {
  return { id: tokens.userId, role: tokens.role, fullName: tokens.fullName, phone: tokens.phone, email: tokens.email };
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  accessToken: null,
  refreshToken: null,
  userId: null,
  user: null,
  role: null,
  accountStatus: null,
  mustChangePassword: false,
  garages: [],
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
      role: tokens.role,
      accountStatus: tokens.accountStatus ?? 'ACTIVE',
      mustChangePassword: Boolean(tokens.mustChangePassword),
      garages: tokens.garages ?? [],
      isAuthenticated: true,
      error: null,
      isLoading: false,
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
      role: null,
      accountStatus: null,
      mustChangePassword: false,
      garages: [],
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
          role: tokens.role,
          accountStatus: tokens.accountStatus ?? 'ACTIVE',
          mustChangePassword: Boolean(tokens.mustChangePassword),
          garages: tokens.garages ?? [],
          isAuthenticated: true,
          onboardingComplete: tokens.onboardingComplete ?? isOnboardingComplete({ fullName: tokens.fullName }),
        });
        await get().loadProfile();
      }
    } catch {
      await get().clearTokens();
    } finally {
      set({ hydrated: true, isLoading: false });
    }
  },

  requestOtp: async (phone: string) => {
    const { authApi } = await import('@/api/endpoints');
    await authApi.requestOtp(normalizePhone(phone));
  },

  verifyOtp: async (phone: string, code: string, portal: 'CUSTOMER' | 'GARAGE_OWNER' = 'CUSTOMER') => {
    const { authApi } = await import('@/api/endpoints');
    const tokens =
      portal === 'GARAGE_OWNER'
        ? await authApi.garageRegisterOrLogin(normalizePhone(phone), code.trim())
        : await authApi.verifyOtp(normalizePhone(phone), code.trim());
    get().setTokens(tokens);
    await get().loadProfile();
    return tokens;
  },

  login: async (identifier: string, password?: string) => {
    const { authApi } = await import('@/api/endpoints');
    const normalizedIdentifier = identifier.includes('@') ? identifier.trim().toLowerCase() : normalizePhone(identifier);
    const tokens = await authApi.login(normalizedIdentifier, password);
    get().setTokens(tokens);
    await get().loadProfile();
    return tokens;
  },

  adminLogin: async (identifier: string, password: string) => {
    const { authApi } = await import('@/api/endpoints');
    const tokens = await authApi.adminLogin(identifier.trim(), password);
    get().setTokens(tokens);
    await get().loadProfile();
    return tokens;
  },

  setPassword: async (password: string) => {
    const { authApi } = await import('@/api/endpoints');
    await authApi.setPassword(password);
    set({ mustChangePassword: false });
  },

  changePassword: async (currentPassword: string, newPassword: string) => {
    const { authApi } = await import('@/api/endpoints');
    const tokens = await authApi.changePassword(currentPassword, newPassword);
    get().setTokens(tokens);
    set({ mustChangePassword: false });
    return tokens;
  },

  loadProfile: async () => {
    if (!get().accessToken) {
      set({ profileLoaded: true });
      return null;
    }
    set({ profileLoading: true });
    try {
      const { authApi, customersApi } = await import('@/api/endpoints');
      const me = await authApi.me();
      const role = me.role;
      let profile: CustomerProfile | null = me.user as CustomerProfile;
      // Customers also need addresses/full profile from /customers/me.
      if (role === 'CUSTOMER') {
        try {
          profile = await customersApi.me();
        } catch {
          /* keep /auth/me profile */
        }
      }
      if (!profile) throw new Error('Profile not found');
      const onboardingComplete = profile.onboardingComplete ?? me.onboardingComplete ?? isOnboardingComplete(profile);
      set((s) => ({
        profile,
        profileLoaded: true,
        profileLoading: false,
        onboardingComplete,
        role,
        accountStatus: me.accountStatus ?? s.accountStatus ?? 'ACTIVE',
        mustChangePassword: Boolean(me.mustChangePassword),
        garages: me.garages ?? s.garages ?? [],
        user: s.user ? { ...s.user, role, fullName: profile?.fullName ?? s.user.fullName, phone: profile?.phone ?? s.user.phone, email: profile?.email ?? s.user.email } : s.user,
      }));
      return profile;
    } catch (err) {
      if ((err as { statusCode?: number })?.statusCode === 401) {
        await get().clearTokens();
      }
      if ((err as { statusCode?: number })?.statusCode === 403) {
        const msg = (err as Error)?.message ?? '';
        if (/SUSPENDED/i.test(msg)) set({ accountStatus: 'SUSPENDED' });
        else if (/DEACTIVATED/i.test(msg)) set({ accountStatus: 'DEACTIVATED' });
      }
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
    queryClient.clear();
    useCartStore.getState().clear();
    useBookingStore.getState().reset();
    useActiveVehicleStore.getState().setActiveVehicleId(null);
    useMapStore.setState({ latitude: null, longitude: null, locationSource: null, addressLabel: null, category: undefined, minRating: null, availableOnly: true, showUnverified: false, radiusMeters: 5000 });
  },
}));
