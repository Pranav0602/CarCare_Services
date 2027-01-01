import { useCallback, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { geoApi } from '@/api/endpoints';
import {
  geoResultAddressLine,
  isValidCoordinatePair,
  type GeoAddressResult,
  type LatLng,
} from '@/utils/geo';

export type PickSource = 'gps' | 'map' | 'search' | 'manual';

export interface PickedLocation extends LatLng {
  /** Display street line (best-effort; empty when geocoding unavailable). */
  address: string;
  city: string;
  source: PickSource;
  accuracy?: number;
}

export type PickerStatus = 'idle' | 'locating' | 'denied' | 'unavailable' | 'ready';

function fromGeoResult(result: GeoAddressResult, source: PickSource): PickedLocation {
  return {
    latitude: result.latitude,
    longitude: result.longitude,
    address: geoResultAddressLine(result),
    city: result.city ?? '',
    source,
  };
}

function fromExpoAddress(
  place: Location.LocationGeocodedAddress,
  coords: LatLng,
  source: PickSource,
): PickedLocation {
  const line = [place.name, place.streetNumber, place.street, place.district].filter(Boolean).join(', ');
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    address: line || place.formattedAddress || '',
    city: place.city ?? place.subregion ?? '',
    source,
  };
}

/**
 * Location picking for the garage picker + address form.
 * Order of geocoding: server proxy (works on web, consistent) →
 * expo-location on-device (native only) → manual coordinates (caller UI).
 */
export function useLocationPicker() {
  const [status, setStatus] = useState<PickerStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const reverseGeocode = useCallback(async (coords: LatLng, source: PickSource): Promise<PickedLocation> => {
    try {
      const results = await geoApi.reverse(coords.latitude, coords.longitude);
      const first = results?.[0];
      if (first) return fromGeoResult(first, source);
    } catch {
      /* proxy unavailable (no key / offline) — fall through to on-device */
    }
    if (Platform.OS !== 'web') {
      try {
        const places = await Location.reverseGeocodeAsync(coords);
        const place = places?.[0];
        if (place) return fromExpoAddress(place, coords, source);
      } catch {
        /* ignore — caller still gets raw coordinates */
      }
    }
    return { latitude: coords.latitude, longitude: coords.longitude, address: '', city: '', source };
  }, []);

  const search = useCallback(async (query: string): Promise<GeoAddressResult[]> => {
    const q = query.trim();
    if (q.length < 3) return [];
    try {
      const results = await geoApi.geocode(q);
      if (results?.length) return results;
    } catch {
      /* fall through */
    }
    if (Platform.OS !== 'web') {
      try {
        const places = await Location.geocodeAsync(q);
        return places.map((p) => ({
          latitude: p.latitude,
          longitude: p.longitude,
          formattedAddress: null,
          street: null,
          streetNumber: null,
          district: null,
          city: null,
          region: null,
          postalCode: null,
          country: null,
          isoCountryCode: null,
          name: p.accuracy != null ? null : null,
        }));
      } catch {
        return [];
      }
    }
    return [];
  }, []);

  /**
   * Acquire the device location. Returns null and sets status
   * 'denied' | 'unavailable' on failure (caller shows Open Settings / manual).
   */
  const useCurrentLocation = useCallback(async (): Promise<PickedLocation | null> => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setStatus('locating');
    setError(null);
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);
      if (!servicesEnabled) {
        setStatus('unavailable');
        setError('Location services are turned off. Turn them on or pick a place on the map.');
        return null;
      }
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setStatus('denied');
        setError('Location permission denied. You can still pick a place on the map, or enable permission in Settings.');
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
      if (!coords || !isValidCoordinatePair(coords.latitude, coords.longitude)) {
        setStatus('unavailable');
        setError('Could not get a GPS fix. Pick a place on the map instead.');
        return null;
      }
      const picked = await reverseGeocode({ latitude: coords.latitude, longitude: coords.longitude }, 'gps');
      setStatus('ready');
      return { ...picked, accuracy: coords.accuracy ?? undefined };
    } catch (err) {
      setStatus('unavailable');
      setError((err as Error)?.message || 'Location unavailable. Pick a place on the map instead.');
      return null;
    } finally {
      busyRef.current = false;
    }
  }, [reverseGeocode]);

  // Named `locateCurrent` (not `useCurrentLocation`) so the rules-of-hooks
  // linter doesn't mistake this callback for a hook that must run at top level.
  return { status, error, reverseGeocode, search, locateCurrent: useCurrentLocation };
}
