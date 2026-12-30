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

test('mustChangePassword forces change-password screen for every role', () => {
  const base = { hydrated: true, isAuthenticated: true, profileLoaded: true, profile: { fullName: 'Ada', onboardingComplete: true }, mustChangePassword: true };
  assert.equal(resolvePostAuthRoute({ ...base, role: 'ADMIN' }), '/(auth)/change-password');
  assert.equal(resolvePostAuthRoute({ ...base, role: 'GARAGE_OWNER', garages: [{ id: 'g1', name: 'G', verificationStatus: 'APPROVED' }] }), '/(auth)/change-password');
  assert.equal(resolvePostAuthRoute({ ...base, role: 'CUSTOMER' }), '/(auth)/change-password');
});

test('ADMIN always lands on the admin portal', () => {
  assert.equal(
    resolvePostAuthRoute({ hydrated: true, isAuthenticated: true, profileLoaded: true, profile: { fullName: '', onboardingComplete: false }, role: 'ADMIN' }),
    '/(admin)',
  );
});

test('GARAGE_OWNER routing: none -> setup, pending/rejected/suspended -> pending-approval, approved -> garage portal', () => {
  const base = { hydrated: true, isAuthenticated: true, profileLoaded: true, profile: { fullName: 'Partner', onboardingComplete: true }, role: 'GARAGE_OWNER' as const };
  assert.equal(resolvePostAuthRoute({ ...base, garages: [] }), '/garage/setup');
  assert.equal(resolvePostAuthRoute({ ...base, garages: undefined }), '/garage/setup');
  assert.equal(resolvePostAuthRoute({ ...base, garages: [{ id: 'g1', name: 'G', verificationStatus: 'PENDING' }] }), '/garage/pending-approval');
  assert.equal(resolvePostAuthRoute({ ...base, garages: [{ id: 'g1', name: 'G', verificationStatus: 'REJECTED' }] }), '/garage/pending-approval');
  assert.equal(resolvePostAuthRoute({ ...base, garages: [{ id: 'g1', name: 'G', verificationStatus: 'SUSPENDED' }] }), '/garage/pending-approval');
  assert.equal(resolvePostAuthRoute({ ...base, garages: [{ id: 'g1', name: 'G', verificationStatus: 'APPROVED' }] }), '/(garage)');
  assert.equal(resolvePostAuthRoute({ ...base, garages: [{ id: 'g1', name: 'G', isVerified: true }] }), '/(garage)');
  // One approved garage among others is enough to enter the portal.
  assert.equal(
    resolvePostAuthRoute({ ...base, garages: [{ id: 'g1', name: 'A', verificationStatus: 'PENDING' }, { id: 'g2', name: 'B', verificationStatus: 'APPROVED' }] }),
    '/(garage)',
  );
});

test('CUSTOMER routing unchanged when role is omitted (backward compatible)', () => {
  assert.equal(
    resolvePostAuthRoute({ hydrated: true, isAuthenticated: true, profileLoaded: true, profile: { fullName: 'Ada', onboardingComplete: true } }),
    '/(tabs)',
  );
  assert.equal(
    resolvePostAuthRoute({ hydrated: true, isAuthenticated: true, profileLoaded: true, profile: { fullName: '', onboardingComplete: false }, role: 'CUSTOMER' }),
    '/onboarding/name',
  );
});

test('onboardingRouteForStep mapping', () => {
  assert.equal(onboardingRouteForStep('name'), '/onboarding/name');
  assert.equal(onboardingRouteForStep('vehicle'), '/onboarding/vehicle');
  assert.equal(onboardingRouteForStep('address'), '/onboarding/address');
  assert.equal(onboardingRouteForStep('done'), '/(tabs)');
});
