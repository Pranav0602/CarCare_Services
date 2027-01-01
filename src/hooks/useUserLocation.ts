import { useCallback, useState } from 'react';
import * as Location from 'expo-location';
import { useMapStore } from '@/store/map.store';

export interface UserLocation {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude?: number;
}

export type LocationStatus =
  | 'idle' // not requested yet
  | 'loading' // requesting permission / acquiring GPS
  | 'granted' // permission granted + fix acquired
  | 'permission-denied' // user denied location permission
  | 'unavailable' // GPS/services unavailable or fix failed
  | 'manual'; // user provided a manual location

export interface UseUserLocationResult {
  location: UserLocation | null;
  /** Back-compat alias for `status === 'permission-denied' || 'unavailable'` message. */
  error: string | null;
  status: LocationStatus;
  requested: boolean;
  /** Request permission + acquire GPS. On success, writes coordinates into the map store. */
  fetch: () => Promise<UserLocation | null>;
  /** Retry the same acquisition. */
  retry: () => Promise<UserLocation | null>;
  /** Manually set a location (already-resolved coordinates). Writes into the map store. */
  setLocation: (loc: UserLocation) => void;
  /** Clear any error and return to idle. */
  clearError: () => void;
}

/**
 * Privacy-first location hook: never reads location until `fetch()` is invoked.
 * On success, coordinates are written to the shared map store (used by the
 * nearby-garage query) AND kept in local state for the map.
 */
export function useUserLocation(): UseUserLocationResult {
  const [location, setLocationState] = useState<UserLocation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [requested, setRequested] = useState(false);

  const applyLocation = useCallback((loc: UserLocation, s: LocationStatus) => {
    setLocationState(loc);
    setError(null);
    setStatus(s);
    // THE FIX: push successful coordinates into the store driving the garage query.
    useMapStore.getState().setLocation(loc.latitude, loc.longitude);
  }, []);

  const fetch = useCallback(async (): Promise<UserLocation | null> => {
    setRequested(true);
    setStatus('loading');
    setError(null);
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);
      if (!servicesEnabled) {
        setError('Location services are turned off');
        setStatus('unavailable');
        return null;
      }
      const { status: perm } = await Location.requestForegroundPermissionsAsync();
      if (perm !== 'granted') {
        setError('Location permission denied');
        setStatus('permission-denied');
        return null;
      }
      let coords: Location.LocationObjectCoords | null = null;
      try {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        coords = pos.coords;
      } catch {
        const last = await Location.getLastKnownPositionAsync().catch(() => null);
        coords = last?.coords ?? null;
      }
      if (
        !coords ||
        !Number.isFinite(coords.latitude) ||
        !Number.isFinite(coords.longitude) ||
        coords.latitude < -90 ||
        coords.latitude > 90 ||
        coords.longitude < -180 ||
        coords.longitude > 180
      ) {
        throw new Error('Location unavailable');
      }
      const loc: UserLocation = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy ?? 0,
        altitude: coords.altitude ?? undefined,
      };
      applyLocation(loc, 'granted');
      return loc;
    } catch (err) {
      setError((err as Error)?.message || 'Location unavailable');
      setStatus('unavailable');
      return null;
    }
  }, [applyLocation]);

  const setLocation = useCallback(
    (loc: UserLocation) => {
      setRequested(true);
      applyLocation(loc, 'manual');
    },
    [applyLocation],
  );

  return {
    location,
    error,
    status,
    requested,
    fetch,
    retry: fetch,
    setLocation,
    clearError: () => {
      setError(null);
      setStatus(location ? (status === 'manual' ? 'manual' : 'granted') : 'idle');
    },
  };
}
