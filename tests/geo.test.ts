import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  distanceMetersBetween,
  formatAddressLine,
  isValidCoordinatePair,
  parseCoordinatePair,
  regionFromRadiusMeters,
} from '../src/utils/geo.ts';
import { newIdempotencyKey } from '../src/utils/idempotency.ts';

test('coordinate validation accepts 0 and range edges, rejects out-of-range', () => {
  assert.equal(isValidCoordinatePair(0, 0), true);
  assert.equal(isValidCoordinatePair(90, 180), true);
  assert.equal(isValidCoordinatePair(-90, -180), true);
  assert.equal(isValidCoordinatePair(90.1, 0), false);
  assert.equal(isValidCoordinatePair(0, 180.1), false);
  assert.equal(isValidCoordinatePair(NaN, 0), false);
  assert.equal(isValidCoordinatePair('28.6', '77.2'), true);
});

test('parseCoordinatePair: empty pair is null, half pair throws, zeros parse', () => {
  assert.equal(parseCoordinatePair('', ''), null);
  assert.equal(parseCoordinatePair('  ', ' '), null);
  assert.deepEqual(parseCoordinatePair('28.6139', '77.209'), { latitude: 28.6139, longitude: 77.209 });
  assert.deepEqual(parseCoordinatePair('0', '0'), { latitude: 0, longitude: 0 });
  assert.throws(() => parseCoordinatePair('28.6', ''), /Longitude is required/);
  assert.throws(() => parseCoordinatePair('', '77.2'), /Latitude is required/);
  assert.throws(() => parseCoordinatePair('abc', '77.2'), /Latitude must be/);
  assert.throws(() => parseCoordinatePair('28.6', '999'), /Longitude must be/);
});

test('regionFromRadiusMeters grows with radius and widens longitude away from equator', () => {
  const delhi = { latitude: 28.6139, longitude: 77.209 };
  const small = regionFromRadiusMeters(2500, delhi);
  const large = regionFromRadiusMeters(25000, delhi);
  assert.ok(large.latitudeDelta > small.latitudeDelta);
  assert.ok(small.longitudeDelta >= small.latitudeDelta);
  // 5km radius ≈ 10km span ≈ 0.0898 degrees latitude
  const fiveKm = regionFromRadiusMeters(5000, { latitude: 0, longitude: 0 });
  assert.ok(Math.abs(fiveKm.latitudeDelta - 10000 / 111320) < 1e-9);
});

test('distanceMetersBetween matches known city distance (Delhi–Mumbai ≈ 1150 km)', () => {
  const delhi = { latitude: 28.6139, longitude: 77.209 };
  const mumbai = { latitude: 19.076, longitude: 72.8777 };
  const d = distanceMetersBetween(delhi, mumbai);
  assert.ok(d > 1_100_000 && d < 1_200_000, `got ${d}`);
  assert.equal(distanceMetersBetween(delhi, delhi), 0);
});

test('formatAddressLine skips blanks', () => {
  assert.equal(formatAddressLine([' MG Road ', null, '', 'Pune']), 'MG Road, Pune');
  assert.equal(formatAddressLine([null, undefined]), '');
});

test('idempotency keys are unique uuid-shaped strings', () => {
  const a = newIdempotencyKey();
  const b = newIdempotencyKey();
  assert.notEqual(a, b);
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/);
});
