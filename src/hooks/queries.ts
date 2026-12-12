import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { vehiclesApi, garagesApi, serviceRequestsApi, quotesApi, reviewsApi } from '@/api/endpoints';
import type { Vehicle } from '@/types';
import { VEHICLES_QUERY_KEY } from './vehicle-mutations';
import { nearbyGaragesQueryKey, nearbyGarageApiParams, hasValidCoordinates, type NearbyGarageParams } from './garage-query';

export function useVehicles() {
  return useQuery<Vehicle[]>({
    queryKey: VEHICLES_QUERY_KEY,
    queryFn: vehiclesApi.list,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

/** Create a vehicle and refresh the cached list so it appears immediately. */
export function useCreateVehicle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: vehiclesApi.create,
    onSuccess: (created) => {
      queryClient.setQueryData<Vehicle[]>(VEHICLES_QUERY_KEY, (prev) => {
        const list = prev ?? [];
        if (list.some((v) => v.id === created.id)) return list;
        return [...list, created];
      });
      void queryClient.invalidateQueries({ queryKey: VEHICLES_QUERY_KEY });
    },
  });
}

export function useNearbyGarages(params: NearbyGarageParams) {
  return useQuery({
    queryKey: nearbyGaragesQueryKey(params),
    queryFn: () => garagesApi.searchNearby(nearbyGarageApiParams(params)),
    enabled: hasValidCoordinates(params),
    staleTime: 30_000,
  });
}

export function useGarage(garageId?: string) {
  return useQuery({
    queryKey: ['garages', garageId],
    queryFn: () => garagesApi.getGarage(garageId as string),
    enabled: !!garageId,
    staleTime: 60_000,
  });
}

export function useGarageServices(garageId?: string) {
  return useQuery({
    queryKey: ['garages', garageId, 'services'],
    queryFn: () => garagesApi.listServices(garageId as string),
    enabled: !!garageId,
    staleTime: 60_000,
  });
}

export function useServiceRequests() {
  return useQuery({
    queryKey: ['service-requests'],
    queryFn: () => serviceRequestsApi.list({ limit: 50 }),
    refetchInterval: (query) => {
      const data = query.state.data as { status: string }[] | undefined;
      if (!data) return 15_000;
      const hasActive = data.some((r) => r.status !== 'COMPLETED' && r.status !== 'CANCELLED');
      return hasActive ? 5_000 : false;
    },
  });
}

export function useServiceRequest(requestId?: string) {
  return useQuery({
    queryKey: ['service-requests', requestId],
    queryFn: () => serviceRequestsApi.get(requestId as string),
    enabled: !!requestId,
    refetchInterval: (query) => {
      const data = query.state.data as { status: string } | undefined;
      if (!data) return 5_000;
      if (['COMPLETED', 'CANCELLED'].includes(data.status)) return false;
      return 5_000;
    },
  });
}

export function useQuotes(requestId?: string) {
  return useQuery({
    queryKey: ['service-requests', requestId ?? '', 'quotes'],
    queryFn: () => quotesApi.getByRequest(requestId as string),
    enabled: !!requestId,
    refetchInterval: 4_000,
  });
}

export function useMessages(requestId?: string) {
  return useQuery({
    queryKey: ['service-requests', requestId ?? '', 'messages'],
    queryFn: () => serviceRequestsApi.listMessages(requestId as string),
    enabled: !!requestId,
    refetchInterval: 5_000,
  });
}

export function useGarageReviews(garageId?: string, page = 1) {
  return useQuery({
    queryKey: ['reviews', garageId, page],
    queryFn: () => reviewsApi.listByGarage(garageId as string, page),
    enabled: !!garageId,
    staleTime: 60_000,
  });
}
