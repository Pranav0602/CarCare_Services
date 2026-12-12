import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createBookingSubmitter,
  buildServiceRequestPayload,
  validateBookingDraft,
  fulfillmentRequiresCustomerAddress,
  CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION,
  type BookingDraft,
} from '../src/utils/booking.ts';
import { validateSchedule, serializeSchedule } from '../src/utils/schedule.ts';

function draft(over: Partial<BookingDraft> = {}): BookingDraft {
  return {
    garageId: 'g1',
    vehicleId: 'v1',
    serviceType: 'PACKAGE',
    servicePackage: 'Oil & Filter Change',
    issueImages: [],
    scheduleDate: new Date(Date.now() + 3_600_000).toISOString(),
    ...over,
  };
}

test('missing package rejected', () => {
  const v = validateBookingDraft(draft({ servicePackage: undefined }));
  assert.equal(v.valid, false);
  assert.ok(v.errors.servicePackage);
});

test('custom diagnostic requires useful issue description', () => {
  const v = validateBookingDraft(draft({ serviceType: 'CUSTOM_DIAGNOSTIC', issueDescription: 'noise' }));
  assert.equal(v.valid, false);
  assert.ok(v.errors.issueDescription);
  const ok = validateBookingDraft(draft({ serviceType: 'CUSTOM_DIAGNOSTIC', issueDescription: 'engine knocking on cold start' }));
  assert.equal(ok.valid, true);
  assert.ok('engine knocking on cold start'.length >= CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION);
});

test('invalid schedule rejected; valid schedule serialized as ISO', () => {
  assert.equal(validateSchedule('not a date').valid, false);
  assert.equal(validateSchedule(new Date(Date.now() - 100000)).valid, false); // past
  const future = new Date(Date.now() + 3_600_000);
  const v = validateSchedule(future);
  assert.equal(v.valid, true);
  assert.equal(v.iso, future.toISOString());
  assert.equal(serializeSchedule(future), future.toISOString());
  assert.equal(new Date(serializeSchedule(future)).toISOString(), future.toISOString());
});

test('no vehicle → invalid; address required only for mobile service', () => {
  assert.equal(validateBookingDraft(draft({ vehicleId: undefined })).valid, false);
  assert.equal(fulfillmentRequiresCustomerAddress('GARAGE_DROPOFF'), false);
  assert.equal(fulfillmentRequiresCustomerAddress('MOBILE_SERVICE'), true);
  assert.equal(fulfillmentRequiresCustomerAddress(undefined), false);
  // garage drop-off doesn't require customer address
  assert.equal(validateBookingDraft(draft(), { fulfillmentType: 'GARAGE_DROPOFF' }).valid, true);
  // mobile service requires addressId
  assert.equal(validateBookingDraft(draft(), { fulfillmentType: 'MOBILE_SERVICE' }).valid, false);
  assert.equal(validateBookingDraft(draft({ addressId: 'a1' }), { fulfillmentType: 'MOBILE_SERVICE' }).valid, true);
});

test('payload shape', () => {
  const p = buildServiceRequestPayload(draft(), { fulfillmentType: 'GARAGE_DROPOFF' });
  assert.equal(p.vehicleId, 'v1');
  assert.equal(p.garageId, 'g1');
  assert.equal(p.serviceType, 'PACKAGE');
  assert.equal(p.servicePackage, 'Oil & Filter Change');
  assert.equal(p.addressId, undefined); // drop-off: no customer address
  const mobile = buildServiceRequestPayload(draft({ addressId: 'a1' }), { fulfillmentType: 'MOBILE_SERVICE' });
  assert.equal(mobile.addressId, 'a1');
});

test('booking submission: creates request once, duplicate prevented', async () => {
  let createCalls = 0;
  const submit = createBookingSubmitter({
    createRequest: async (payload) => {
      createCalls++;
      assert.equal(payload.vehicleId, 'v1');
      return { id: 'req-1' };
    },
  });
  const [a, b] = await Promise.all([submit(draft()), submit(draft())]);
  const ok = [a, b].filter((r) => r.ok);
  assert.equal(createCalls, 1, 'no duplicate submission');
  assert.ok(ok.length >= 1 && ok[0]!.ok && ok[0]!.requestId === 'req-1');
});

test('network error is recoverable; draft not lost; can retry', async () => {
  let attempts = 0;
  const submit = createBookingSubmitter({
    createRequest: async () => {
      attempts++;
      if (attempts === 1) throw new Error('network down');
      return { id: 'req-2' };
    },
  });
  const d = draft();
  const first = await submit(d);
  assert.equal(first.ok, false);
  // draft passed in untouched; retry with same draft
  const second = await submit(d);
  assert.equal(second.ok, true);
  assert.equal(attempts, 2);
});

test('invalid draft does not call createRequest', async () => {
  let createCalls = 0;
  const submit = createBookingSubmitter({ createRequest: async () => { createCalls++; return { id: 'x' }; } });
  const r = await submit(draft({ servicePackage: undefined }));
  assert.equal(r.ok, false);
  assert.equal(createCalls, 0);
});

test('photo upload failure is recoverable; create not called', async () => {
  let createCalls = 0;
  const submit = createBookingSubmitter({
    createRequest: async () => { createCalls++; return { id: 'x' }; },
    uploadPhotos: async () => { throw new Error('S3 not configured'); },
  });
  const r = await submit(draft({ issueImages: ['file://x'] }));
  assert.equal(r.ok, false);
  assert.equal(createCalls, 0);
  assert.match((r as { error: string }).error, /photo/i);
});
