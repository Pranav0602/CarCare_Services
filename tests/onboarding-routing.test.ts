import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolvePostAuthRoute, onboardingRouteForStep } from '../src/utils/onboarding.ts';

test('no route until secure-store hydration resolves', () => {
  const base = { isAuthenticated: true, profileLoaded: true, profile: { fullName: 'Ada', onboardingComplete: true } };
  assert.equal(resolvePostAuthRoute({ ...base, hydrated: false }), null);
});

test('unauthenticated after hydration → sign-in', () => {
  assert.equal(resolvePostAuthRoute({ hydrated: true, isAuthenticated: false, profileLoaded: false, profile: null }), '/(auth)/sign-in');
});

test('authenticated but profile not loaded → wait (no token-only inference)', () => {
  assert.equal(resolvePostAuthRoute({ hydrated: true, isAuthenticated: true, profileLoaded: false, profile: null }), null);
});

test('returning customer with complete account → home', () => {
  assert.equal(
    resolvePostAuthRoute({ hydrated: true, isAuthenticated: true, profileLoaded: true, profile: { fullName: 'Ada', onboardingComplete: true } }),
    '/(tabs)',
  );
  // backward-compatible: name set, no new server field
  assert.equal(
    resolvePostAuthRoute({ hydrated: true, isAuthenticated: true, profileLoaded: true, profile: { fullName: 'Ada' } }),
    '/(tabs)',
  );
});

test('incomplete customer → resume missing onboarding step', () => {
  const incomplete = { hydrated: true, isAuthenticated: true, profileLoaded: true, profile: { fullName: '', onboardingComplete: false } };
  assert.equal(resolvePostAuthRoute(incomplete), '/onboarding/name');
  assert.equal(resolvePostAuthRoute({ ...incomplete, resumeStep: 'vehicle' }), '/onboarding/vehicle');
  assert.equal(resolvePostAuthRoute({ ...incomplete, resumeStep: 'address' }), '/onboarding/address');
});

test('onboardingRouteForStep mapping', () => {
  assert.equal(onboardingRouteForStep('name'), '/onboarding/name');
  assert.equal(onboardingRouteForStep('vehicle'), '/onboarding/vehicle');
  assert.equal(onboardingRouteForStep('address'), '/onboarding/address');
  assert.equal(onboardingRouteForStep('done'), '/(tabs)');
});
