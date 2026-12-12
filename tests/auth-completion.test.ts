import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOnboardingComplete, evaluateOnboarding } from '../src/utils/onboarding.ts';
import { normalizePhone, isValidPhone } from '../src/utils/phone.ts';

test('auth completion: name required', () => {
  assert.equal(isOnboardingComplete({ fullName: 'Ada' }), true);
  assert.equal(isOnboardingComplete({ fullName: '' }), false);
  assert.equal(isOnboardingComplete({ fullName: '   ' }), false);
});

test('auth completion: server flag wins, backward compatible', () => {
  // Existing complete customers (name set, no new column) are not forced through onboarding.
  assert.equal(isOnboardingComplete({ fullName: 'Existing User' }), true);
  assert.equal(isOnboardingComplete({ fullName: 'Existing User', onboardingComplete: true }), true);
  // Incomplete accounts resume.
  assert.equal(isOnboardingComplete({ fullName: '', onboardingComplete: false }), false);
  assert.equal(isOnboardingComplete({ fullName: 'x', onboardingComplete: false }), false);
});

test('auth completion: not inferred from access token presence', () => {
  // No token/profile info at all → not complete.
  assert.equal(isOnboardingComplete(null), false);
  assert.equal(isOnboardingComplete(undefined), false);
  assert.equal(isOnboardingComplete({}), false);
});

test('evaluateOnboarding surfaces optional vehicle/address gaps', () => {
  const s = evaluateOnboarding({ profile: { fullName: 'Ada' }, vehicleCount: 0, addressCount: 0 });
  assert.equal(s.complete, true);
  assert.equal(s.nextStep, 'done');
  assert.deepEqual(s.missingOptional.sort(), ['address', 'vehicle']);
  const incomplete = evaluateOnboarding({ profile: { fullName: '' } });
  assert.equal(incomplete.nextStep, 'name');
});

test('phone normalization + validation aligned with supported India +91 format', () => {
  // 10-digit -> +91...
  assert.equal(normalizePhone('9876543210'), '+919876543210');
  assert.equal(normalizePhone('98765 43210'), '+919876543210');
  assert.equal(normalizePhone('98765-43210'), '+919876543210');
  // 11-digit starting with 0 (trunk prefix) -> +91...
  assert.equal(normalizePhone('09876543210'), '+919876543210');
  // 12-digit starting with 91 -> +91...
  assert.equal(normalizePhone('919876543210'), '+919876543210');
  // +91... passthrough
  assert.equal(normalizePhone('+919876543210'), '+919876543210');
  assert.equal(normalizePhone('+91 98765 43210'), '+919876543210');
  // 0091... international access prefix -> +91...
  assert.equal(normalizePhone('00919876543210'), '+919876543210');

  // valid Indian mobiles: +91[6-9]\d{9}
  assert.equal(isValidPhone('+919876543210'), true);
  assert.equal(isValidPhone('9876543210'), true);
  assert.equal(isValidPhone('09876543210'), true);
  assert.equal(isValidPhone('919876543210'), true);
  assert.equal(isValidPhone('+91 98765 43210'), true);
  assert.equal(isValidPhone('+916123456789'), true); // starts with 6
  assert.equal(isValidPhone('+917123456789'), true); // starts with 7
  assert.equal(isValidPhone('+918123456789'), true); // starts with 8
  // invalid
  assert.equal(isValidPhone('987654321'), false); // 9 digits
  assert.equal(isValidPhone('98765432101'), false); // 11 digits
  assert.equal(isValidPhone('+915876543210'), false); // national number starts with 5
  assert.equal(isValidPhone('+15551234567'), false); // unsupported country +1
  assert.equal(isValidPhone('+442079460958'), false); // unsupported country +44
  assert.equal(isValidPhone('+44 20 7946 0958'), false); // unsupported country
  assert.equal(isValidPhone('abc'), false);
  assert.equal(isValidPhone(''), false);
});
