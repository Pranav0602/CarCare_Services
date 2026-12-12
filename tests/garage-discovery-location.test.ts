import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearbyGaragesQueryKey, hasValidCoordinates, nearbyGarageApiParams } from '../src/hooks/garage-query.ts';
import { useMapStore } from '../src/store/map.store.ts';

test('successful GPS coordinates are wired into the map store used by the garage query', () => {
  const before = useMapStore.getState();
  assert.equal(before.latitude, null);
  assert.equal(before.longitude, null);

  // Simulate useUserLocation applying a fix.
  useMapStore.getState().setLocation(37.7749, -122.4194);

  const s = useMapStore.getState();
  assert.equal(s.latitude, 37.7749);
  assert.equal(s.longitude, -122.4194);
  assert.equal(hasValidCoordinates(s), true);

  // query params derived from the store now include acquired coordinates
  const params = nearbyGarageApiParams({
    latitude: s.latitude,
    longitude: s.longitude,
    radiusMeters: s.radiusMeters,
    category: s.category,
    available: s.availableOnly ? true : undefined,
    minRating: s.minRating ?? undefined,
  });
  assert.equal(params.latitude, 37.7749);
  assert.equal(params.longitude, -122.4194);
});

test('query is disabled without valid coordinates', () => {
  assert.equal(hasValidCoordinates({ latitude: null, longitude: null }), false);
  assert.equal(hasValidCoordinates({ latitude: 1, longitude: null }), false);
  assert.equal(hasValidCoordinates({ latitude: NaN, longitude: 2 }), false);
  assert.equal(hasValidCoordinates({ latitude: 1, longitude: 2 }), true);
});

test('query key updates when location or filters change', () => {
  const k1 = nearbyGaragesQueryKey({ latitude: 1, longitude: 2, radiusMeters: 5000, category: 'engine', available: true, minRating: 4 });
  const k2 = nearbyGaragesQueryKey({ latitude: 3, longitude: 4, radiusMeters: 5000, category: 'engine', available: true, minRating: 4 });
  assert.notDeepEqual(k1, k2); // location change
  const k3 = nearbyGaragesQueryKey({ latitude: 1, longitude: 2, radiusMeters: 10000, category: 'engine', available: true, minRating: 4 });
  assert.notDeepEqual(k1, k3); // filter change
  const k4 = nearbyGaragesQueryKey({ latitude: 1, longitude: 2, radiusMeters: 5000, category: 'engine', available: true, minRating: 4 });
  assert.deepEqual(k1, k4); // stable
});

test('map store filters update', () => {
  useMapStore.getState().setRadius(10000);
  assert.equal(useMapStore.getState().radiusMeters, 10000);
  useMapStore.getState().setCategory('brakes');
  assert.equal(useMapStore.getState().category, 'brakes');
  useMapStore.getState().setAvailableOnly(false);
  assert.equal(useMapStore.getState().availableOnly, false);
});
