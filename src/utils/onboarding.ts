/**
 * Onboarding routing — pure, testable logic shared by the root route,
 * OTP verification, and onboarding screens.
 *
 * Backward-compatible completeness rule (mirrors server `isOnboardingComplete`):
 * onboarding is complete when the customer has a non-empty display name.
 * Vehicle + saved-address setup is optional; it is surfaced as "missing" so we
 * can guide customers, but it does not block reaching home, nor does it force
 * already-complete existing customers back through onboarding.
 */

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
  /** First step that is still missing for required onboarding. */
  nextStep: OnboardingStep;
  /** Optional steps the customer may still add. */
  missingOptional: OnboardingStep[];
}

export function hasName(profile: OnboardingProfile | null | undefined): boolean {
  return typeof profile?.fullName === 'string' && profile.fullName.trim().length > 0;
}

export function isOnboardingComplete(profile: OnboardingProfile | null | undefined): boolean {
  // Server-derived flag wins when present; fall back to the name rule for
  // backward compatibility with older API responses / locally cached profiles.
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
  | '/(auth)/sign-in'
  | '/onboarding/name'
  | '/onboarding/vehicle'
  | '/onboarding/address';

export interface RouteInput {
  /** Whether secure-store hydration has resolved. */
  hydrated: boolean;
  isAuthenticated: boolean;
  /** Whether profile has been fetched from the server after auth. */
  profileLoaded: boolean;
  profile: OnboardingProfile | null | undefined;
  /** Resume target for an incomplete onboarding wizard (e.g. last saved step). */
  resumeStep?: OnboardingStep;
}

/**
 * Decide the start route.
 * Returns `null` while the answer is not yet known (not hydrated, or
 * authenticated profile still loading) — callers must render a startup loading
 * state and route only once a non-null route is returned.
 */
export function resolvePostAuthRoute(input: RouteInput): AppRoute | null {
  if (!input.hydrated) return null;
  if (!input.isAuthenticated) return '/(auth)/sign-in';
  if (!input.profileLoaded) return null;
  if (isOnboardingComplete(input.profile)) return '/(tabs)';
  const step = input.resumeStep ?? evaluateOnboarding({ profile: input.profile }).nextStep;
  return onboardingRouteForStep(step === 'done' ? 'name' : step);
}

/** Route within the onboarding wizard. */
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
