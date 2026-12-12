/**
 * Vehicle creation + TanStack Query cache refresh.
 *
 * Fixes: the cached `['vehicles']` query was not invalidated after a vehicle
 * was created, so newly added vehicles didn't appear in lists/selectors.
 * Kept dependency-injected for testing.
 */
import type { QueryClient } from '@tanstack/react-query';
import type { Vehicle } from '@/types';

export const VEHICLES_QUERY_KEY = ['vehicles'] as const;

export interface VehicleCreator {
  create: (data: VehicleCreateInput) => Promise<Vehicle>;
}

export interface VehicleCreateInput {
  make: string;
  model: string;
  year: number;
  licensePlate?: string;
  fuelType?: string;
  vin?: string;
  mileage?: number;
}

/** Create a vehicle then invalidate + refetch the cached vehicle list. */
export async function createVehicleAndRefresh(
  queryClient: QueryClient,
  api: VehicleCreator,
  data: VehicleCreateInput,
): Promise<Vehicle> {
  const created = await api.create(data);
  await queryClient.invalidateQueries({ queryKey: VEHICLES_QUERY_KEY });
  // Optimistically reflect immediately even before refetch resolves.
  queryClient.setQueryData<Vehicle[]>(VEHICLES_QUERY_KEY, (prev) => {
    const list = prev ?? [];
    if (list.some((v) => v.id === created.id)) return list;
    return [...list, created];
  });
  return created;
}

/** React Query mutation hook. */
export function useCreateVehicle(queryClient: QueryClient, api: VehicleCreator) {
  return (data: VehicleCreateInput) => createVehicleAndRefresh(queryClient, api, data);
}
