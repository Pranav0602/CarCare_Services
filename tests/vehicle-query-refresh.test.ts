import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QueryClient } from '@tanstack/react-query';
import { createVehicleAndRefresh, VEHICLES_QUERY_KEY } from '../src/hooks/vehicle-mutations.ts';
import type { Vehicle } from '../src/types/index.ts';

const created: Vehicle = { id: 'v-new', make: 'Tesla', model: 'Model 3', year: 2023 };

test('vehicle query cache is invalidated + updated after creation', async () => {
  const queryClient = new QueryClient();
  // Seed cached list WITHOUT the new vehicle (the bug: cached + not invalidated).
  queryClient.setQueryData<Vehicle[]>(VEHICLES_QUERY_KEY, [{ id: 'v-old', make: 'Ford', model: 'Focus', year: 2015 }]);

  let apiCalls = 0;
  const api = {
    create: async () => {
      apiCalls++;
      return created;
    },
  };

  let invalidateCalled = false;
  const origInvalidate = queryClient.invalidateQueries.bind(queryClient);
  queryClient.invalidateQueries = async (filters) => {
    invalidateCalled = true;
    assert.deepEqual(filters, { queryKey: VEHICLES_QUERY_KEY });
    return origInvalidate(filters);
  };

  const result = await createVehicleAndRefresh(queryClient, api, { make: 'Tesla', model: 'Model 3', year: 2023 });
  assert.equal(result.id, 'v-new');
  assert.equal(apiCalls, 1);
  assert.equal(invalidateCalled, true, 'vehicles query invalidated');

  const list = queryClient.getQueryData<Vehicle[]>(VEHICLES_QUERY_KEY) ?? [];
  assert.equal(list.length, 2, 'newly added vehicle appears immediately in the vehicle list');
  assert.ok(list.some((v) => v.id === 'v-new'));
  assert.ok(list.some((v) => v.id === 'v-old'));
});

test('does not duplicate if vehicle already in cache', async () => {
  const queryClient = new QueryClient();
  queryClient.setQueryData<Vehicle[]>(VEHICLES_QUERY_KEY, [created]);
  await createVehicleAndRefresh(queryClient, { create: async () => created }, { make: 'Tesla', model: 'Model 3', year: 2023 });
  const list = queryClient.getQueryData<Vehicle[]>(VEHICLES_QUERY_KEY) ?? [];
  assert.equal(list.filter((v) => v.id === 'v-new').length, 1);
});
