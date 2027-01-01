import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { AuthService } from '../src/auth/auth.service';
import { JwtAuthGuard } from '../src/common/guards/jwt.guard';
import { ServiceRequestsService, ALLOWED_TRANSITIONS, canTransition } from '../src/service-requests/service-requests.service';

function chain(rows: any[] = []) {
  const c: any = {
    from: () => c,
    where: () => c,
    limit: () => Promise.resolve(rows),
    orderBy: () => c,
    then: (res: any) => res(rows),
  };
  return c;
}

function makeAuthService(dbRows: any[][]) {
  const rowsQueue = [...dbRows];
  const db: any = {
    db: {
      select: () => chain(rowsQueue.length ? rowsQueue.shift() : []),
      insert: () => chain([]),
      update: () => chain([]),
    },
  };
  const config: any = { get: (_k: string, d?: string) => d };
  const redis: any = { get: async () => '123456', incr: async () => 1, expire: async () => {}, del: async () => 1 };
  return new AuthService(
    config,
    db,
    redis,
    { enqueueSms: async () => {} } as any,
    { sendOtpByPhone: async () => {} } as any,
    { sendMessage: async () => null } as any,
  );
}

// ------------------------------------------------------------------ DSL

test('transition DSL allows only the forward chain and cancellation', () => {
  assert.deepEqual(ALLOWED_TRANSITIONS.PENDING, ['QUOTED', 'CANCELLED']);
  assert.deepEqual(ALLOWED_TRANSITIONS.QUOTED, ['ACCEPTED', 'CANCELLED']);
  assert.deepEqual(ALLOWED_TRANSITIONS.ACCEPTED, ['IN_PROGRESS', 'CANCELLED']);
  assert.deepEqual(ALLOWED_TRANSITIONS.IN_PROGRESS, ['READY', 'CANCELLED']);
  assert.deepEqual(ALLOWED_TRANSITIONS.READY, ['COMPLETED', 'CANCELLED']);
  assert.deepEqual(ALLOWED_TRANSITIONS.COMPLETED, []);
  assert.deepEqual(ALLOWED_TRANSITIONS.CANCELLED, []);
});

test('transition DSL forbids skips, backwards moves and terminal resurrection', () => {
  assert.equal(canTransition('PENDING', 'COMPLETED'), false);
  assert.equal(canTransition('PENDING', 'IN_PROGRESS'), false);
  assert.equal(canTransition('QUOTED', 'IN_PROGRESS'), false);
  assert.equal(canTransition('ACCEPTED', 'READY'), false);
  assert.equal(canTransition('IN_PROGRESS', 'ACCEPTED'), false);
  assert.equal(canTransition('COMPLETED', 'PENDING'), false);
  assert.equal(canTransition('CANCELLED', 'PENDING'), false);
  assert.equal(canTransition('READY', 'READY'), false);
});

// ------------------------------------------------------------------ JwtGuard

function guardCtx(path: string, requestExtra: Record<string, unknown> = {}) {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization: 'Bearer x.y.z' }, path, ...requestExtra }),
    }),
  } as any;
}

test('JwtAuthGuard blocks must-change-password accounts outside the allowlist', async () => {
  const authStub: any = {
    verifyAccessToken: () => ({ sub: 'a1', role: 'ADMIN', iat: 0, exp: 0 }),
    findUserById: async () => ({ id: 'a1', accountStatus: 'ACTIVE', mustChangePassword: true }),
  };
  const guard = new JwtAuthGuard(authStub);
  await assert.rejects(() => guard.canActivate(guardCtx('/admin/garages')), /Password change required/);
  await assert.rejects(() => guard.canActivate(guardCtx('/service-requests')), /Password change required/);
  assert.equal(await guard.canActivate(guardCtx('/auth/me')), true);
  assert.equal(await guard.canActivate(guardCtx('/auth/set-password')), true);
});

test('JwtAuthGuard fails closed when the account row is gone', async () => {
  const authStub: any = {
    verifyAccessToken: () => ({ sub: 'gone', role: 'CUSTOMER', iat: 0, exp: 0 }),
    findUserById: async () => undefined,
  };
  const guard = new JwtAuthGuard(authStub);
  await assert.rejects(() => guard.canActivate(guardCtx('/service-requests')), /Account not found/);
});

// ------------------------------------------------------------------ Auth

test('generic password login refuses ADMIN accounts (must use admin sign-in)', async () => {
  const hash = await bcrypt.hash('secret123', 10);
  const admin = { id: 'a1', phone: '+919876543210', fullName: 'Admin', role: 'ADMIN', passwordHash: hash, accountStatus: 'ACTIVE' };
  const svc = makeAuthService([[admin]]);
  await assert.rejects(() => svc.login('+919876543210', 'secret123'), /admin sign-in/);
});

test('setPassword without must-change flag is refused (must prove current password)', async () => {
  const user = { id: 'u1', phone: '+919876543210', role: 'CUSTOMER', accountStatus: 'ACTIVE', mustChangePassword: false };
  const svc = makeAuthService([[user]]);
  await assert.rejects(() => svc.setPassword('u1', 'newsecret123'), /current password/);
});

// ------------------------------------------------------------------ Lifecycle

function makeLifecycleSvc(rows: any[][]) {
  const queue = [...rows];
  const select = () => chain(queue.length ? queue.shift() : []);
  const updateChain: any = chain([]);
  updateChain.set = () => updateChain;
  updateChain.where = () => updateChain;
  updateChain.returning = () => Promise.resolve([{}]);
  const insertChain: any = chain([]);
  insertChain.values = () => insertChain;
  insertChain.returning = () => Promise.resolve([{}]);
  const db: any = {
    db: {
      select,
      update: () => updateChain,
      insert: () => insertChain,
      transaction: async (fn: (tx: any) => Promise<unknown>) =>
        fn({ select, update: () => updateChain, insert: () => insertChain }),
    },
  };
  const gateway: any = {
    emitServiceStatus: () => {},
    emitGarageStatus: () => {},
    emitQuoteSubmitted: () => {},
    emitQuoteUpdated: () => {},
    emitQuoteUpdatedToGarage: () => {},
    emitMessageNew: () => {},
  };
  const push: any = { sendToUser: async () => true };
  return new ServiceRequestsService(
    db,
    { get: (_k: string, d?: string) => d } as any,
    gateway,
    push,
    { enqueueServiceRequestExpiry: async () => {} } as any,
  );
}

test('create rejects bookings to pending/unverified garages', async () => {
  const vehicle = { id: 'v1', userId: 'c1' };
  const garage = { id: 'g1', name: 'Pending Garage', verificationStatus: 'PENDING', isVerified: false, isAcceptingOrders: true, fulfillmentType: 'GARAGE_DROPOFF' };
  const svc = makeLifecycleSvc([[vehicle], [garage]]);
  await assert.rejects(
    () => svc.create('c1', { vehicleId: 'v1', garageId: 'g1', serviceType: 'PACKAGE', servicePackage: 'Oil Service' }, { role: 'CUSTOMER' }),
    /not accepting service requests/,
  );
});

test('create rejects non-customer actors', async () => {
  const svc = makeLifecycleSvc([]);
  await assert.rejects(
    () => svc.create('g-owner', { vehicleId: 'v1', garageId: 'g1', serviceType: 'PACKAGE', servicePackage: 'Oil Service' }, { role: 'GARAGE_OWNER' }),
    /Only customers/,
  );
});

test('approveQuote from PENDING (legacy quote-first flow) still lands in ACCEPTED, never strands', async () => {
  const request = { id: 'r1', customerId: 'c1', garageId: 'g1', vehicleId: 'v1', status: 'PENDING' };
  const quote = { id: 'q1', serviceRequestId: 'r1', garageId: 'g1', items: [], tax: '0', total: '1000', status: 'PENDING', revisionCount: 0, notes: null, validUntil: null };
  const accepted = { ...request, status: 'ACCEPTED' };
  const garageRow = { id: 'g1', ownerId: 'owner1' };
  // select order: participant, quote, getRequestById (after tx), garageOwnerId (push)
  const svc = makeLifecycleSvc([[request], [quote], [accepted], [garageRow]]);
  const result: any = await svc.approveQuote('c1', 'r1');
  assert.equal(result.status, 'ACCEPTED');
});

test('approveQuote rejects expired quotes', async () => {
  const request = { id: 'r1', customerId: 'c1', garageId: 'g1', vehicleId: 'v1', status: 'QUOTED' };
  const quote = { id: 'q1', serviceRequestId: 'r1', garageId: 'g1', items: [], tax: '0', total: '1000', status: 'PENDING', revisionCount: 0, notes: null, validUntil: new Date(Date.now() - 1000).toISOString() };
  const svc = makeLifecycleSvc([[request], [quote]]);
  await assert.rejects(() => svc.approveQuote('c1', 'r1'), /expired/);
});
