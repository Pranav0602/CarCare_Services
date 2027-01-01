/**
 * Scripted end-to-end lifecycle smoke test against a running API.
 *
 * Drives the full Zomato/Uber-style flow with the demo seed accounts:
 *   pending garage hidden + unbookable → admin approves → discovery shows it →
 *   customer books → garage accepts → quote → customer approves (idempotent) →
 *   garage progresses to COMPLETED with proof → review → admin dashboard;
 *   plus a reject-quote secondary flow and cross-role checks.
 *
 * Prerequisites: migrations applied (001–004), `npm run seed:demo`,
 * `npm run seed:admin`, API running (default http://127.0.0.1:3000).
 *
 * Run: npm run e2e:smoke      (env overrides: API_BASE, DEMO_*_PHONE, DEMO_PASSWORD)
 * Exits non-zero if any step fails.
 */
const fs = require('fs');
const path = require('path');

const API_BASE = (process.env.API_BASE || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const CUSTOMER_PHONE = process.env.DEMO_CUSTOMER_PHONE || '+919876543210';
const GARAGE_PHONE = process.env.DEMO_GARAGE_PHONE || '+919876543211';
const PASSWORD = process.env.DEMO_PASSWORD || 'DemoPass123';
const CUSTOMER_COORDS = { latitude: 28.6315, longitude: 77.2167 };

function loadDotEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#')) out[m[1]] = m[2].replace(/^"|"$/g, '');
  }
  return out;
}
const DOTENV = loadDotEnv();

let failures = 0;
function check(label, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
  return ok;
}

async function api(method, pathName, { token, body, headers } = {}) {
  const res = await fetch(`${API_BASE}${pathName}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers || {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, data: json && json.data !== undefined ? json.data : json, raw: json };
}

const ok2xx = (s) => s >= 200 && s < 300;

async function adminToken() {
  const identifier = process.env.ADMIN_EMAIL || DOTENV.ADMIN_EMAIL || 'admin@carcare.in';
  const password = process.env.ADMIN_PASSWORD || DOTENV.ADMIN_PASSWORD;
  if (!password) throw new Error('ADMIN_PASSWORD not set (server/.env or env) — run npm run seed:admin first');
  let r = await api('POST', '/auth/admin/login', { body: { identifier, password } });
  if (!ok2xx(r.status)) throw new Error(`admin login failed (${r.status}): ${JSON.stringify(r.raw)}`);
  if (r.data.mustChangePassword) {
    const set = await api('POST', '/auth/set-password', { token: r.data.accessToken, body: { password } });
    if (!ok2xx(set.status)) throw new Error(`admin set-password failed (${set.status})`);
    r = await api('POST', '/auth/admin/login', { body: { identifier, password } });
    if (!ok2xx(r.status)) throw new Error(`admin re-login failed (${r.status})`);
  }
  return r.data.accessToken;
}

async function main() {
  console.log(`E2E smoke against ${API_BASE}\n`);

  const admin = await adminToken();
  check('admin sign-in (seeded account, must-change handled)', !!admin);

  const custLogin = await api('POST', '/auth/login', { body: { identifier: CUSTOMER_PHONE, password: PASSWORD } });
  check('demo customer password sign-in', ok2xx(custLogin.status), `status=${custLogin.status}`);
  const customer = custLogin.data?.accessToken;

  const garageLogin = await api('POST', '/auth/login', { body: { identifier: GARAGE_PHONE, password: PASSWORD } });
  check('demo garage owner sign-in', ok2xx(garageLogin.status), `status=${garageLogin.status}`);
  const garageOwner = garageLogin.data?.accessToken;
  const me = garageOwner ? await api('GET', '/auth/me', { token: garageOwner }) : { data: null };
  const garageId = me.data?.garages?.[0]?.id || garageLogin.data?.garages?.[0]?.id;
  check('garage owner linked to demo garage (via /auth/me)', !!garageId, garageId || 'no garage in /auth/me');

  if (!customer || !garageOwner || !garageId) throw new Error('Missing demo tokens — run `npm run seed:demo` first');

  const vehicles = await api('GET', '/vehicles', { token: customer });
  const vehicleId = vehicles.data?.[0]?.id;
  check('customer vehicle present', !!vehicleId);

  const addresses = await api('GET', '/addresses', { token: customer });
  const addressId = (addresses.data || []).find((a) => a.isDefault)?.id || addresses.data?.[0]?.id;
  check('customer saved address has coordinates', !!addressId && addresses.data?.find((a) => a.id === addressId)?.latitude != null);

  const nearby = async () =>
    api('GET', `/garages?latitude=${CUSTOMER_COORDS.latitude}&longitude=${CUSTOMER_COORDS.longitude}&radius=10000&limit=20`);
  const beforeApprove = await nearby();
  check('pending garage hidden from nearby discovery', !(beforeApprove.data || []).some((g) => g.id === garageId));

  const blocked = await api('POST', '/service-requests', {
    token: customer,
    body: { vehicleId, garageId, serviceType: 'PACKAGE', servicePackage: 'General Service' },
  });
  check('booking a pending garage is rejected server-side', blocked.status === 400, `status=${blocked.status}`);

  const pendingList = await api('GET', '/admin/garages?verificationStatus=PENDING&limit=50', { token: admin });
  const pendingGarage = (pendingList.data?.garages || []).find((g) => g.id === garageId);
  check('demo garage in admin pending queue', !!pendingGarage);
  const approve = await api('POST', `/admin/garages/${garageId}/verify`, { token: admin, body: { action: 'APPROVE' } });
  check('admin approves demo garage', approve.status === 200 || approve.status === 201, `status=${approve.status}`);

  const afterApprove = await nearby();
  check('approved garage visible in nearby discovery', (afterApprove.data || []).some((g) => g.id === garageId));

  // --- happy lifecycle
  const created = await api('POST', '/service-requests', {
    token: customer,
    headers: { 'Idempotency-Key': 'smoke-create-1' },
    body: {
      vehicleId,
      garageId,
      serviceType: 'PACKAGE',
      servicePackage: 'General Service',
      notes: 'Demo booking from e2e smoke',
      addressId,
    },
  });
  const requestId = created.data?.id;
  check('customer creates service request', !!requestId && created.status < 300, `status=${created.status}`);

  const replay = await api('POST', '/service-requests', {
    token: customer,
    headers: { 'Idempotency-Key': 'smoke-create-1' },
    body: { vehicleId, garageId, serviceType: 'PACKAGE', servicePackage: 'General Service', addressId },
  });
  check('idempotent create replay returns same request', replay.data?.id === requestId);

  const accepted = await api('POST', `/service-requests/${requestId}/accept`, { token: garageOwner });
  check('garage accepts request (→QUOTED)', accepted.data?.status === 'QUOTED', `status=${accepted.data?.status}`);

  const quote = await api('POST', `/service-requests/${requestId}/send-quote`, {
    token: garageOwner,
    body: {
      items: [
        { description: 'General Service', qty: 1, unitPrice: 1499 },
        { description: 'Oil Change', qty: 1, unitPrice: 999 },
      ],
      tax: 0,
      notes: 'Includes pickup and drop',
      validUntil: new Date(Date.now() + 7 * 86400000).toISOString(),
    },
  });
  check('garage sends itemized quote', quote.status < 300 && Number(quote.data?.total) === 2498, `total=${quote.data?.total}`);

  const approved = await api('POST', `/service-requests/${requestId}/approve-quote`, {
    token: customer,
    headers: { 'Idempotency-Key': 'smoke-approve-1' },
  });
  check('customer approves quote (→ACCEPTED)', approved.data?.status === 'ACCEPTED', `status=${approved.data?.status}`);

  const approvedReplay = await api('POST', `/service-requests/${requestId}/approve-quote`, {
    token: customer,
    headers: { 'Idempotency-Key': 'smoke-approve-1' },
  });
  check('idempotent approve replay stays ACCEPTED', approvedReplay.data?.status === 'ACCEPTED');

  for (const [stage, body] of [
    ['IN_PROGRESS', { stage: 'IN_PROGRESS', remarks: 'Diagnosis started' }],
    ['READY', { stage: 'READY', remarks: 'Service done, ready for pickup' }],
    ['COMPLETED', { stage: 'COMPLETED', remarks: 'Handed over', mediaUrls: ['https://example.com/demo-proof.jpg'] }],
  ]) {
    const r = await api('POST', `/service-requests/${requestId}/stages`, { token: garageOwner, body });
    check(`garage marks ${stage}`, r.data?.status === stage, `status=${r.data?.status}`);
  }

  const review = await api('POST', '/reviews', {
    token: customer,
    body: { serviceRequestId: requestId, rating: 5, comment: 'Great demo service!' },
  });
  check('customer submits review after completion', review.status < 300, `status=${review.status}`);

  const reviews = await api('GET', `/reviews/garages/${garageId}`);
  check('rating aggregation updated on garage', (reviews.data?.totalReviews ?? 0) >= 1, `totalReviews=${reviews.data?.totalReviews}`);

  const dash = await api('GET', '/admin/dashboard', { token: admin });
  check('admin dashboard metrics respond', dash.status === 200 && dash.data && typeof dash.data === 'object');

  const logs = await api('GET', `/service-requests/${requestId}/tracking-logs`, { token: customer });
  check('timeline logs carry actors', (logs.data || []).some((l) => l.actorRole), `${(logs.data || []).length} entries`);

  // --- secondary flow: reject quote
  const created2 = await api('POST', '/service-requests', {
    token: customer,
    body: { vehicleId, garageId, serviceType: 'CUSTOM_DIAGNOSTIC', notes: 'Strange noise from the front wheel when braking' },
  });
  const request2 = created2.data?.id;
  check('secondary diagnostic request created', !!request2);
  await api('POST', `/service-requests/${request2}/accept`, { token: garageOwner });
  await api('POST', `/service-requests/${request2}/send-quote`, {
    token: garageOwner,
    body: { items: [{ description: 'Diagnostic', qty: 1, unitPrice: 499 }] },
  });
  const rejected = await api('POST', `/service-requests/${request2}/reject-quote`, {
    token: customer,
    body: { reason: 'Too expensive right now' },
  });
  check('customer rejects quote with reason (→CANCELLED)', rejected.data?.status === 'CANCELLED' && rejected.data?.cancellationReason?.includes('Too expensive'));

  // --- cross-role authorization
  const forbiddenAdmin = await api('GET', '/admin/garages', { token: customer });
  check('customer blocked from admin endpoints', forbiddenAdmin.status === 403, `status=${forbiddenAdmin.status}`);
  const forbiddenGarageList = await api('GET', '/service-requests/garage', { token: customer });
  check('customer blocked from garage workspace', forbiddenGarageList.status === 403, `status=${forbiddenGarageList.status}`);

  console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('SMOKE ERROR:', (err && err.message) || err);
  process.exit(1);
});
