import { useCallback, useState } from 'react';
import * as Location from 'expo-location';

export interface UserLocation {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude?: number;
}

/**
 * Privacy-first location hook: it never reads location until `fetch()` is invoked
 * (Discovery screen open / service request submission).
 */
export function useUserLocation() {
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requested, setRequested] = useState(false);

  const fetch = useCallback(async () => {
    setRequested(true);
    setError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission denied');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      });
      const coords = pos.coords;
      if (!coords) throw new Error('Location unavailable');
      setLocation({
        latitude: coords.latitude as number,
        longitude: coords.longitude as number,
        accuracy: coords.accuracy ?? 0,
        altitude: coords.altitude ?? undefined,
      });
    } catch (err) {
      setError((err as Error).message ?? 'Failed to get location');
    }
  }, []);

  return { location, error, requested, fetch, setLocation };
}
