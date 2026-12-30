/**
 * Onboarding + role routing — pure, testable logic shared by the root route,
 * OTP verification, and onboarding screens.
 *
 * Backward-compatible completeness rule (mirrors server `isOnboardingComplete`):
 * onboarding is complete when the customer has a non-empty display name.
 */

import type { GarageSummary, UserRole } from '@/types';

export type OnboardingStep = 'name' | 'vehicle' | 'address' | 'done';

export interface OnboardingProfile {
  fullName?: string | null;
  onboardingComplete?: boolean;
}

export interface OnboardingStatus {
  complete: boolean;
  hasName: boolean;
  hasVehicle: boolean;
  hasAddress: boolean;
  nextStep: OnboardingStep;
  missingOptional: OnboardingStep[];
}

export function hasName(profile: OnboardingProfile | null | undefined): boolean {
  return typeof profile?.fullName === 'string' && profile.fullName.trim().length > 0;
}

export function isOnboardingComplete(profile: OnboardingProfile | null | undefined): boolean {
  if (profile && typeof profile.onboardingComplete === 'boolean') return profile.onboardingComplete;
  return hasName(profile);
}

export function evaluateOnboarding(input: {
  profile: OnboardingProfile | null | undefined;
  vehicleCount?: number;
  addressCount?: number;
}): OnboardingStatus {
  const nameOk = hasName(input.profile);
  const hasVehicle = (input.vehicleCount ?? 0) > 0;
  const hasAddress = (input.addressCount ?? 0) > 0;
  const complete = isOnboardingComplete(input.profile);
  const nextStep: OnboardingStep = !nameOk ? 'name' : 'done';
  const missingOptional: OnboardingStep[] = [];
  if (!hasVehicle) missingOptional.push('vehicle');
  if (!hasAddress) missingOptional.push('address');
  return { complete, hasName: nameOk, hasVehicle, hasAddress, nextStep, missingOptional };
}

export type AppRoute =
  | '/(tabs)'
  | '/(garage)'
  | '/(admin)'
  | '/(auth)/sign-in'
  | '/(auth)/change-password'
  | '/garage/setup'
  | '/garage/pending-approval'
  | '/onboarding/name'
  | '/onboarding/vehicle'
  | '/onboarding/address';

export interface RouteInput {
  hydrated: boolean;
  isAuthenticated: boolean;
  profileLoaded: boolean;
  profile: OnboardingProfile | null | undefined;
  resumeStep?: OnboardingStep;
  /** Role-aware routing (defaults to CUSTOMER for backward compatibility). */
  role?: UserRole | string | null;
  mustChangePassword?: boolean;
  accountStatus?: string | null;
  garages?: GarageSummary[] | null;
}

/**
 * Decide the start route. Returns `null` while unknown (not hydrated, or
 * authenticated profile still loading).
 */
export function resolvePostAuthRoute(input: RouteInput): AppRoute | null {
  if (!input.hydrated) return null;
  if (!input.isAuthenticated) return '/(auth)/sign-in';
  if (!input.profileLoaded) return null;
  if (input.mustChangePassword) return '/(auth)/change-password';

  const role = (input.role ?? 'CUSTOMER') as string;

  if (role === 'ADMIN') return '/(admin)';

  if (role === 'GARAGE_OWNER') {
    const garages = input.garages ?? [];
    if (!garages.length) return '/garage/setup';
    const approved = garages.some((g) => g.verificationStatus === 'APPROVED' || g.isVerified === true);
    if (!approved) return '/garage/pending-approval';
    return '/(garage)';
  }

  // CUSTOMER (default, backward compatible)
  if (isOnboardingComplete(input.profile)) return '/(tabs)';
  const step = input.resumeStep ?? evaluateOnboarding({ profile: input.profile }).nextStep;
  return onboardingRouteForStep(step === 'done' ? 'name' : step);
}

export function onboardingRouteForStep(step: OnboardingStep): AppRoute {
  switch (step) {
    case 'vehicle':
      return '/onboarding/vehicle';
    case 'address':
      return '/onboarding/address';
    case 'done':
      return '/(tabs)';
    case 'name':
    default:
      return '/onboarding/name';
  }
}
