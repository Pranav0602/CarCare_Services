import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthService } from '../src/auth/auth.service';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { JwtAuthGuard } from '../src/common/guards/jwt.guard';
import { GaragesService } from '../src/garages/garages.service';
import { ServicesService } from '../src/services/services.service';
import { QuotesService } from '../src/quotes/quotes.service';
import { ServiceRequestsService, computeQuoteTotal } from '../src/service-requests/service-requests.service';
import { ServiceStatusGateway } from '../src/infra/sockets/service-status.gateway';
import { ReviewsService } from '../src/reviews/reviews.service';

/** Generic thenable drizzle-ish chain resolving to `rows` at limit()/await. */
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

function makeRedis() {
  let attempts = 0;
  return {
    get: async () => '123456',
    incr: async () => ++attempts,
    expire: async () => {},
    del: async () => 1,
    delAll: async () => 1,
    setEx: async () => 'OK',
    sadd: async () => 1,
    srem: async () => 1,
    smembers: async () => [],
  };
}

function makeAuthService(dbRows: any[][]) {
  const rowsQueue = [...dbRows];
  const db: any = {
    db: {
      select: () => chain(rowsQueue.length ? rowsQueue.shift() : []),
      insert: () => chain([{ id: 'u1', phone: '+919876543210', fullName: '', role: 'CUSTOMER', isVerified: true, accountStatus: 'ACTIVE' }]),
      update: () => chain([]),
    },
  };
  // insert chain needs values().returning()
  const insertChain: any = chain([{ id: 'u1', phone: '+919876543210', fullName: '', role: 'CUSTOMER', isVerified: true, accountStatus: 'ACTIVE' }]);
  insertChain.values = () => insertChain;
  insertChain.returning = () => Promise.resolve([{ id: 'u1', phone: '+919876543210', fullName: '', role: 'CUSTOMER', isVerified: true, accountStatus: 'ACTIVE' }]);
  db.db.insert = () => insertChain;
  const updateChain: any = chain([]);
  updateChain.set = () => updateChain;
  updateChain.where = () => updateChain;
  db.db.update = () => updateChain;

  const config: any = { get: (k: string, d?: string) => (k === 'OTP_MAX_ATTEMPTS' ? '5' : d) };
  return new AuthService(
    config,
    db,
    makeRedis() as any,
    { enqueueSms: async () => {} } as any,
    { sendOtpByPhone: async () => {} } as any,
    { sendMessage: async () => null } as any,
  );
}

const PHONE = '+919876543210';

test('public OTP cannot create ADMIN or GARAGE_OWNER accounts', async () => {
  const svc = makeAuthService([]);
  await assert.rejects(() => svc.verifyOtp(PHONE, '123456', 'ADMIN'), /Admin accounts cannot be created/);
  await assert.rejects(() => svc.verifyOtp(PHONE, '123456', 'GARAGE_OWNER'), /garage partner sign-in/);
});

test('garage OTP cannot silently escalate an existing CUSTOMER phone', async () => {
  const customer = { id: 'u1', phone: PHONE, fullName: 'Ada', role: 'CUSTOMER', isVerified: true, accountStatus: 'ACTIVE' };
  const svc = makeAuthService([[customer]]);
  await assert.rejects(() => svc.verifyGarageOtp(PHONE, '123456'), /already registered as a customer/);
});

test('suspended account cannot password-login', async () => {
  const suspended = { id: 'u1', phone: PHONE, fullName: 'Ada', role: 'CUSTOMER', passwordHash: '$2a$10$abcdefghijklmnopqrstuuV7F9mPp0p0p0p0p0p0p0p0p0p0p0p', accountStatus: 'SUSPENDED' };
  const svc = makeAuthService([[suspended]]);
  await assert.rejects(() => svc.login(PHONE, 'secret123'), /Account is SUSPENDED/);
});

test('RolesGuard honors controller-level @Roles via getAllAndOverride (handler + class)', () => {
  const calls: any[] = [];
  const reflector: any = {
    getAllAndOverride: (_key: string, contexts: unknown[]) => {
      calls.push(contexts);
      // Simulate metadata only on the class (second context).
      return contexts.length === 2 ? ['ADMIN'] : undefined;
    },
    get: () => { throw new Error('legacy get() must not be used'); },
  };
  const guard = new RolesGuard(reflector);
  const ctx: any = {
    getHandler: () => 'handler',
    getClass: () => 'controller',
    switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u1', role: 'CUSTOMER' } }) }),
  };
  assert.throws(() => guard.canActivate(ctx), /Insufficient privileges/);
  assert.equal(calls[0].length, 2);
  assert.equal(calls[0][0], 'handler');
  assert.equal(calls[0][1], 'controller');

  const adminCtx: any = { ...ctx, switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'a1', role: 'ADMIN' } }) }) };
  assert.equal(guard.canActivate(adminCtx), true);
});

test('JwtAuthGuard rejects suspended accounts', async () => {
  const authStub: any = {
    verifyAccessToken: () => ({ sub: 'u1', role: 'CUSTOMER', iat: 0, exp: 0 }),
    findUserById: async () => ({ id: 'u1', accountStatus: 'SUSPENDED' }),
  };
  const guard = new JwtAuthGuard(authStub);
  const ctx: any = { switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: 'Bearer x.y.z' } }) }) };
  await assert.rejects(() => guard.canActivate(ctx), /Account is SUSPENDED/);
});

test('garage creation strips self-verification fields and forces PENDING', async () => {
  let captured: any = null;
  const insertChain: any = chain([]);
  insertChain.values = (v: any) => { captured = v; return insertChain; };
  insertChain.returning = () => Promise.resolve([{ id: 'g1', ...captured }]);
  const db: any = { db: { insert: () => insertChain } };
  const svc = new GaragesService(db);
  await svc.createGarage('owner1', { name: 'X Garage', isVerified: true, verificationStatus: 'APPROVED', commissionRate: 0, ratingAvg: 5 } as any);
  assert.equal(captured.isVerified, false);
  assert.equal(captured.verificationStatus, 'PENDING');
  assert.equal(captured.commissionRate, undefined);
});

test('services ownership: non-owner GARAGE_OWNER is forbidden, ADMIN bypasses', async () => {
  const db: any = { db: { select: () => chain([{ ownerId: 'someone-else' }]) } };
  const svc = new ServicesService(db);
  await assert.rejects(() => svc.assertGarageOwner('g1', { userId: 'me', role: 'GARAGE_OWNER' }), /Not the garage owner/);
  await svc.assertGarageOwner('g1', { userId: 'admin1', role: 'ADMIN' }); // resolves without DB assertion
});

test('quote total recomputation includes tax', () => {
  assert.equal(computeQuoteTotal([{ qty: 2, unit_price: 500 }, { qty: 1, unit_price: 250 }], 100), 1350);
  assert.equal(computeQuoteTotal([], 0), 0);
});

test('updateQuoteItems recalculates total, tax and revisionCount', async () => {
  const request = { id: 'r1', customerId: 'c1', garageId: 'g1', vehicleId: 'v1', status: 'QUOTED' };
  const quote = { id: 'q1', serviceRequestId: 'r1', garageId: 'g1', items: [], tax: '0', total: '0', status: 'PENDING', revisionCount: 2, notes: null, validUntil: null };
  const selectQueue = [[request], [quote]];
  let capturedSet: any = null;
  const updateChain: any = chain([]);
  updateChain.set = (v: any) => { capturedSet = v; return updateChain; };
  updateChain.where = () => updateChain;
  updateChain.returning = () => Promise.resolve([{ ...quote, ...capturedSet }]);
  const db: any = {
    db: {
      select: () => chain(selectQueue.length ? selectQueue.shift() : []),
      update: () => updateChain,
      insert: () => chain([]),
      // Lifecycle mutations now run in transactions; run the callback against
      // the same mock handle.
      transaction: async (fn: (tx: any) => Promise<unknown>) => fn({
        select: () => chain(selectQueue.length ? selectQueue.shift() : []),
        update: () => updateChain,
        insert: () => chain([]),
      }),
    },
  };
  const gateway: any = { emitQuoteUpdated: () => {}, emitQuoteUpdatedToGarage: () => {}, emitQuoteSubmitted: () => {}, emitServiceStatus: () => {}, emitGarageStatus: () => {}, emitMessageNew: () => {} };
  const push: any = { sendToUser: async () => true };
  const svc = new ServiceRequestsService(db, { get: (_k: string, d?: string) => d } as any, gateway, push, { enqueueServiceRequestExpiry: async () => {} } as any);
  const updated: any = await svc.updateQuoteItems('g1', 'r1', [{ description: 'Oil', qty: 1, unitPrice: 1000 }, { description: 'Filter', qty: 2, unitPrice: 100 }], { tax: 50 });
  assert.equal(capturedSet.total, '1250');
  assert.equal(capturedSet.tax, '50');
  assert.equal(capturedSet.revisionCount, 3);
  assert.equal(updated.total, '1250');
});

test('garageCancel requires a reason', async () => {
  const request = { id: 'r1', customerId: 'c1', garageId: 'g1', vehicleId: 'v1', status: 'PENDING' };
  const db: any = { db: { select: () => chain([request]), update: () => chain([]), insert: () => chain([]) } };
  const gateway: any = { emitServiceStatus: () => {}, emitGarageStatus: () => {} };
  const svc = new ServiceRequestsService(db, { get: (_k: string, d?: string) => d } as any, gateway, { sendToUser: async () => true } as any, {} as any);
  await assert.rejects(() => svc.garageCancel('g1', 'r1', '  '), /reason is required/);
});

test('quotes viewer: GARAGE_OWNER who does not own the garage is forbidden', async () => {
  const db: any = { db: { select: () => chain([{ ownerId: 'other-owner' }]) } };
  const svcStub: any = { getRequestById: async () => ({ id: 'r1', garageId: 'g1', customerId: 'c1' }) };
  const quotes = new QuotesService(db, svcStub, {} as any, { sendToUser: async () => true } as any);
  await assert.rejects(() => quotes.getQuotesForViewer('r1', 'me', 'GARAGE_OWNER'), /Not the garage owner/);
});

test('socket gateway rejects unauthenticated connections and unauthorized room joins', async () => {
  const config: any = { get: (k: string, d?: string) => (k === 'JWT_ACCESS_SECRET' ? 'test-secret' : d) };
  const db: any = { db: { select: () => chain([{ ownerId: 'owner1' }]) } };
  const gateway = new ServiceStatusGateway(config, db);

  let disconnected = false;
  const anon: any = { handshake: { auth: {}, headers: {} }, join: () => {}, disconnect: () => { disconnected = true; } };
  gateway.handleConnection(anon);
  assert.equal(disconnected, true);
  assert.equal(anon.user, undefined);

  const joined: string[] = [];
  const customerSocket: any = { user: { sub: 'cust1', role: 'CUSTOMER' }, join: (r: string) => joined.push(r), handshake: {} };
  await gateway.onJoinCustomer(customerSocket, { customerId: 'someone-else' });
  assert.deepEqual(joined, []);

  const garageSocket: any = { user: { sub: 'intruder', role: 'GARAGE_OWNER' }, join: (r: string) => (joined as string[]).push(r), handshake: {} };
  await gateway.onJoinGarage(garageSocket, { garageId: 'g1' });
  assert.deepEqual(joined, []);

  const adminSocket: any = { user: { sub: 'c1', role: 'CUSTOMER' }, join: (r: string) => (joined as string[]).push(r), handshake: {} };
  gateway.onJoinAdmin(adminSocket);
  assert.deepEqual(joined, []);
});

test('review reply by non-owning garage is forbidden', async () => {
  const review = { id: 'rev1', garageId: 'g1', customerId: 'c1', rating: 5 };
  const selectQueue = [[review], [{ ownerId: 'other' }]];
  const db: any = { db: { select: () => chain(selectQueue.length ? selectQueue.shift() : []), update: () => chain([]) } };
  const svc = new ReviewsService(db);
  await assert.rejects(() => svc.reply('rev1', 'me', 'Thanks!', 'GARAGE_OWNER'), /Not the garage owner/);
});
