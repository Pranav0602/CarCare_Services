/**
 * Pure query-key + params helpers for nearby-garage discovery.
 * Kept dependency-free so it can be unit tested without React Native.
 */

export interface NearbyGarageParams {
  latitude: number | null;
  longitude: number | null;
  radiusMeters?: number;
  limit?: number;
  offset?: number;
  category?: string;
  available?: boolean;
  minRating?: number;
}

/** Query key for nearby garages; updates whenever location or filters change. */
export function nearbyGaragesQueryKey(params: NearbyGarageParams) {
  return [
    'garages',
    'nearby',
    params.latitude ?? null,
    params.longitude ?? null,
    params.radiusMeters ?? null,
    params.limit ?? null,
    params.offset ?? null,
    params.category ?? null,
    params.available ?? null,
    params.minRating ?? null,
  ] as const;
}

/** Whether coordinates are present + finite (query can run). */
export function hasValidCoordinates(params: { latitude: number | null; longitude: number | null }): boolean {
  return (
    params.latitude != null &&
    params.longitude != null &&
    Number.isFinite(params.latitude) &&
    Number.isFinite(params.longitude)
  );
}

/** Build the API params from map store state + acquired location. */
export function nearbyGarageApiParams(params: NearbyGarageParams): {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  limit?: number;
  offset?: number;
  category?: string;
  available?: boolean;
  minRating?: number;
} {
  return {
    latitude: params.latitude as number,
    longitude: params.longitude as number,
    radiusMeters: params.radiusMeters,
    limit: params.limit,
    offset: params.offset,
    category: params.category,
    available: params.available,
    minRating: params.minRating,
  };
}
