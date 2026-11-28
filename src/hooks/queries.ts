import { useQuery } from '@tanstack/react-query';
import { vehiclesApi, garagesApi, serviceRequestsApi, quotesApi, reviewsApi } from '@/api/endpoints';
import type { Vehicle } from '@/types';

export function useVehicles() {
  return useQuery<Vehicle[]>({
    queryKey: ['vehicles'],
    queryFn: vehiclesApi.list,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

export function useNearbyGarages(params: {
  latitude: number | null;
  longitude: number | null;
  radiusMeters?: number;
  limit?: number;
  offset?: number;
  category?: string;
  available?: boolean;
  minRating?: number;
}) {
  return useQuery({
    queryKey: ['garages', 'nearby', params.latitude, params.longitude, params.radiusMeters, params.limit, params.offset, params.category, params.available, params.minRating],
    queryFn: () =>
      garagesApi.searchNearby({
        latitude: params.latitude as number,
        longitude: params.longitude as number,
        radiusMeters: params.radiusMeters,
        limit: params.limit,
        offset: params.offset,
        category: params.category,
        available: params.available,
        minRating: params.minRating,
      }),
    enabled: params.latitude != null && params.longitude != null,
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
