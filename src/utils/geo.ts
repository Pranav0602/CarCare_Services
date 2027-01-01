/** Pure geo helpers — no RN/expo imports, so they are unit-testable under Node. */

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface MapRegion extends LatLng {
  latitudeDelta: number;
  longitudeDelta: number;
}

/** Shape returned by the server geo proxy (and normalized from expo-location). */
export interface GeoAddressResult {
  latitude: number;
  longitude: number;
  formattedAddress: string | null;
  street: string | null;
  streetNumber: string | null;
  district: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
  isoCountryCode: string | null;
  name: string | null;
}

export function isValidLatitude(value: unknown): boolean {
  const n = Number(value);
  return Number.isFinite(n) && n >= -90 && n <= 90;
}

export function isValidLongitude(value: unknown): boolean {
  const n = Number(value);
  return Number.isFinite(n) && n >= -180 && n <= 180;
}

export function isValidCoordinatePair(latitude: unknown, longitude: unknown): boolean {
  return isValidLatitude(latitude) && isValidLongitude(longitude);
}

/**
 * Parse a manual lat/lng pair of text inputs.
 * Returns null when both are empty (no coordinates), throws RangeError with a
 * user-facing message when exactly one is set or a value is out of range.
 */
export function parseCoordinatePair(latText: string, lngText: string): LatLng | null {
  const lat = latText.trim();
  const lng = lngText.trim();
  if (!lat && !lng) return null;
  if (!lat) throw new RangeError('Latitude is required when longitude is set');
  if (!lng) throw new RangeError('Longitude is required when latitude is set');
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new RangeError('Latitude must be between -90 and 90');
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new RangeError('Longitude must be between -180 and 180');
  }
  return { latitude, longitude };
}

/** Region covering roughly `radiusMeters` around `center` (diameter = 2× radius). */
export function regionFromRadiusMeters(radiusMeters: number, center: LatLng): MapRegion {
  const safeRadius = Number.isFinite(radiusMeters) && radiusMeters > 0 ? radiusMeters : 5000;
  const latitudeDelta = Math.min(180, (safeRadius * 2) / 111320);
  const cosLat = Math.max(0.01, Math.abs(Math.cos((center.latitude * Math.PI) / 180)));
  const longitudeDelta = Math.min(360, latitudeDelta / cosLat);
  return {
    latitude: center.latitude,
    longitude: center.longitude,
    latitudeDelta,
    longitudeDelta,
  };
}

/** Small street-level region around a point (picker default zoom). */
export function regionAround(center: LatLng, delta = 0.01): MapRegion {
  return { latitude: center.latitude, longitude: center.longitude, latitudeDelta: delta, longitudeDelta: delta };
}

/** Join non-empty address parts with ", ". */
export function formatAddressLine(parts: (string | null | undefined)[]): string {
  return parts.map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean).join(', ');
}

/** Best display line for a geocoded result. */
export function geoResultAddressLine(result: GeoAddressResult): string {
  if (result.formattedAddress) return result.formattedAddress;
  return formatAddressLine([result.name, result.streetNumber, result.street, result.district]);
}

/** Great-circle distance in meters (haversine). */
export function distanceMetersBetween(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}
