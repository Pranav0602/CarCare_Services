import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthService, isOnboardingComplete } from '../src/auth/auth.service';
import { normalizePhone, isValidPhone } from '../src/common/utils/phone';

function makeRedis(stored: string | null) {
  const deleted: string[] = [];
  let attempts = 0;
  return {
    deleted,
    redis: {
      get: async () => stored,
      incr: async () => ++attempts,
      expire: async () => {},
      del: async (k: string) => { deleted.push(k); return 1; },
      delAll: async () => 1,
      setEx: async () => 'OK',
      sadd: async () => 1,
      srem: async () => 1,
      smembers: async () => [],
    },
  };
}

function makeDb() {
  const chain: any = {
    select: () => chain,
    from: () => chain,
    where: () => chain,
    limit: () => chain,
    orderBy: () => chain,
    then: (res: (v: any[]) => void) => res([]),
    insert: () => chain,
    values: () => chain,
    returning: () => Promise.resolve([{ id: 'u1', phone: '+919876543210', fullName: '', role: 'CUSTOMER', isVerified: true }]),
    update: () => chain,
    set: () => chain,
  };
  return { db: chain };
}

function makeService(redis: any, db: any, queues?: any, push?: any, twilio?: any) {
  const config = { get: (k: string, d?: string) => (k === 'OTP_MAX_ATTEMPTS' ? '5' : d) };
  return new AuthService(
    config as any,
    db as any,
    redis as any,
    queues ?? { enqueueSms: async () => {} } as any,
    push ?? { sendOtpByPhone: async () => {} } as any,
    twilio ?? { sendMessage: async () => null } as any,
  );
}

const PHONE = '+919876543210';
const OTP_KEY = `auth:otp:${PHONE}`;
const ATTEMPTS_KEY = `auth:otp_attempts:${PHONE}`;

test('wrong OTP does NOT consume the stored code; can be retried while valid', async () => {
  const { redis, deleted } = makeRedis('123456');
  const svc = makeService(redis, makeDb());
  await assert.rejects(() => svc.verifyOtp(PHONE, '000000'), /Invalid code/);
  assert.ok(!deleted.includes(OTP_KEY), 'stored code not deleted on mistyped code');
  // retry with correct code still works
  await svc.verifyOtp(PHONE, '123456');
});

test('correct OTP consumes the code', async () => {
  const { redis, deleted } = makeRedis('123456');
  const svc = makeService(redis, makeDb());
  const pair = await svc.verifyOtp(PHONE, '123456');
  assert.ok(deleted.includes(OTP_KEY), 'code consumed on success');
  assert.ok(deleted.includes(ATTEMPTS_KEY), 'attempts reset on success');
  assert.equal(pair.userId, 'u1');
  assert.equal(typeof pair.isNewUser, 'boolean');
  assert.equal(typeof pair.onboardingComplete, 'boolean');
});

test('no active code → Invalid or expired code', async () => {
  const { redis } = makeRedis(null);
  const svc = makeService(redis, makeDb());
  await assert.rejects(() => svc.verifyOtp(PHONE, '123456'), /Invalid or expired code/);
});

test('attempt limit preserved; exhausted attempts consume code', async () => {
  const { redis, deleted } = makeRedis('123456');
  // incr returns increasing; simulate 6th attempt (max 5)
  let n = 0;
  redis.incr = async () => ++n;
  const svc = makeService(redis, makeDb());
  for (let i = 0; i < 5; i++) await assert.rejects(() => svc.verifyOtp(PHONE, '000000'), /Invalid code/);
  await assert.rejects(() => svc.verifyOtp(PHONE, '000000'), /Too many attempts/);
  assert.ok(deleted.includes(OTP_KEY), 'code consumed after exhausting attempts');
});

test('isOnboardingComplete server rule (backward compatible)', () => {
  assert.equal(isOnboardingComplete({ fullName: 'Ada' }), true);
  assert.equal(isOnboardingComplete({ fullName: '' }), false);
  assert.equal(isOnboardingComplete({ fullName: '   ' }), false);
  assert.equal(isOnboardingComplete(null), false);
  assert.equal(isOnboardingComplete(undefined), false);
});

test('phone normalization + supported India +91 format (server)', () => {
  assert.equal(normalizePhone('98765 43210'), '+919876543210');
  assert.equal(normalizePhone('9876543210'), '+919876543210');
  assert.equal(normalizePhone('09876543210'), '+919876543210');
  assert.equal(normalizePhone('919876543210'), '+919876543210');
  assert.equal(normalizePhone('+91 98765 43210'), '+919876543210');
  assert.equal(normalizePhone('00919876543210'), '+919876543210');
  assert.equal(isValidPhone('+919876543210'), true);
  assert.equal(isValidPhone('9876543210'), true);
  assert.equal(isValidPhone('09876543210'), true);
  assert.equal(isValidPhone('919876543210'), true);
  assert.equal(isValidPhone('+916123456789'), true);
  assert.equal(isValidPhone('+91987654321'), false); // 9 digits
  assert.equal(isValidPhone('+915876543210'), false); // national starts with 5
  assert.equal(isValidPhone('+15551234567'), false); // +1 unsupported
  assert.equal(isValidPhone('+442079460958'), false); // +44 unsupported
  assert.equal(isValidPhone(''), false);
});

test('sendOtp stores OTP + clears attempts; resilient when SMS queue fails', async () => {
  const setExCalls: any[] = [];
  const delCalls: string[] = [];
  const redis = {
    setEx: async (k: string, v: string, ttl: number) => { setExCalls.push([k, v, ttl]); return 'OK'; },
    del: async (k: string) => { delCalls.push(k); return 1; },
  };
  let twilioSent: any = null;
  const twilio = { sendMessage: async (to: string, body: string) => { twilioSent = { to, body }; return null; } };
  let pushCalled = false;
  const push = { sendOtpByPhone: async () => { pushCalled = true; } };
  const queues = { enqueueSms: async () => { throw new Error('BullMQ Redis unavailable'); } };
  const svc = makeService(redis, makeDb(), queues, push, twilio);

  await svc.sendOtp('98765 43210'); // normalizes to +919876543210

  assert.equal(setExCalls.length, 1);
  assert.equal(setExCalls[0][0], `auth:otp:${PHONE}`);
  assert.match(setExCalls[0][1], /^\d{6}$/);
  assert.equal(setExCalls[0][2], 300);
  assert.ok(delCalls.includes(`auth:otp_attempts:${PHONE}`));
  assert.ok(twilioSent);
  assert.equal(twilioSent.to, PHONE);
  assert.match(twilioSent.body, /Your verification code is \d{6}/);
  assert.ok(pushCalled);
});

test('sendOtp does not hang when SMS queue times out', async () => {
  const redis = { setEx: async () => 'OK', del: async () => 1 };
  const queues = { enqueueSms: () => new Promise(() => {}) }; // never resolves
  const twilio = { sendMessage: async () => null };
  const svc = makeService(redis, makeDb(), queues, { sendOtpByPhone: async () => {} }, twilio);
  const started = Date.now();
  await svc.sendOtp(PHONE);
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 5000, `sendOtp should return promptly, took ${elapsed}ms`);
});

test('sendOtp push failure does not reject', async () => {
  const redis = { setEx: async () => 'OK', del: async () => 1 };
  const push = { sendOtpByPhone: async () => { throw new Error('expo push down'); } };
  const svc = makeService(redis, makeDb(), { enqueueSms: async () => {} }, push, { sendMessage: async () => null });
  await svc.sendOtp(PHONE);
});
