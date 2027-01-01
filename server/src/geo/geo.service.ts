import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../infra/redis/redis.service';

export interface GeoAddress {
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

interface GoogleAddressComponent {
  long_name?: string;
  short_name?: string;
  types?: string[];
}

interface GoogleGeocodeResult {
  formatted_address?: string;
  geometry?: { location?: { lat?: number; lng?: number } };
  address_components?: GoogleAddressComponent[];
  place_id?: string;
}

function componentByType(components: GoogleAddressComponent[] | undefined, ...types: string[]): string | null {
  if (!components) return null;
  for (const type of types) {
    const found = components.find((c) => c.types?.includes(type));
    if (found?.long_name) return found.long_name;
  }
  return null;
}

/** Pure mapper from a Google Geocoding result to the app's GeoAddress shape (unit-testable). */
export function mapGoogleResult(result: GoogleGeocodeResult): GeoAddress | null {
  const lat = result.geometry?.location?.lat;
  const lng = result.geometry?.location?.lng;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const components = result.address_components;
  const countryComponent = components?.find((c) => c.types?.includes('country'));
  return {
    latitude: lat,
    longitude: lng,
    formattedAddress: result.formatted_address ?? null,
    street: componentByType(components, 'route'),
    streetNumber: componentByType(components, 'street_number'),
    district: componentByType(components, 'sublocality_level_1', 'sublocality', 'neighborhood'),
    city: componentByType(components, 'locality', 'sublocality_level_1', 'postal_town'),
    region: componentByType(components, 'administrative_area_level_1'),
    postalCode: componentByType(components, 'postal_code'),
    country: componentByType(components, 'country'),
    isoCountryCode: countryComponent?.short_name ?? null,
    name: null,
  };
}

const CACHE_TTL_SECONDS = 604800; // 7 days — addresses are effectively static

/**
 * Server-side geocoding proxy (Google Geocoding API).
 *
 * Why server-side: expo-location's geocode/reverseGeocode are native-only, so
 * web has no on-device option, and native results vary by platform. The
 * client treats this as primary and falls back to expo-location on native,
 * then to manual entry. The API key (GOOGLE_GEOCODING_API_KEY) never leaves
 * the server; responses are Redis-cached and the endpoints rate-limited.
 */
@Injectable()
export class GeoService {
  private readonly logger = new Logger(GeoService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly redis: RedisService,
  ) {}

  private apiKey(): string | undefined {
    return this.config.get<string>('GOOGLE_GEOCODING_API_KEY') || undefined;
  }

  private async cached(key: string): Promise<GeoAddress[] | null> {
    try {
      const raw = await this.redis.get(key);
      return raw ? (JSON.parse(raw) as GeoAddress[]) : null;
    } catch {
      return null;
    }
  }

  private async store(key: string, value: GeoAddress[]): Promise<void> {
    try {
      await this.redis.setEx(key, JSON.stringify(value), CACHE_TTL_SECONDS);
    } catch {
      /* cache is best-effort */
    }
  }

  private async callGoogle(params: URLSearchParams): Promise<GeoAddress[]> {
    const key = this.apiKey();
    if (!key) {
      throw new ServiceUnavailableException('Geocoding is not configured on the server');
    }
    params.set('key', key);
    const url = `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`;
    const res = await fetch(url).catch((err) => {
      throw new ServiceUnavailableException(`Geocoding request failed: ${(err as Error)?.message || err}`);
    });
    if (!res.ok) throw new ServiceUnavailableException(`Geocoding failed (${res.status})`);
    const body = (await res.json().catch(() => ({}))) as { status?: string; results?: GoogleGeocodeResult[] };
    if (body.status && body.status !== 'OK' && body.status !== 'ZERO_RESULTS') {
      this.logger.warn(`google geocode status=${body.status}`);
      if (body.status === 'ZERO_RESULTS') return [];
      throw new ServiceUnavailableException(`Geocoding failed (${body.status})`);
    }
    return (body.results ?? []).map(mapGoogleResult).filter((r): r is GeoAddress => r !== null);
  }

  async geocode(query: string): Promise<GeoAddress[]> {
    const q = query.trim();
    if (q.length < 3) return [];
    const cacheKey = `geo:geocode:${q.toLowerCase()}`;
    const hit = await this.cached(cacheKey);
    if (hit) return hit;
    const results = await this.callGoogle(new URLSearchParams({ address: q }));
    await this.store(cacheKey, results);
    return results;
  }

  async reverseGeocode(latitude: number, longitude: number): Promise<GeoAddress[]> {
    const cacheKey = `geo:reverse:${latitude.toFixed(5)},${longitude.toFixed(5)}`;
    const hit = await this.cached(cacheKey);
    if (hit) return hit;
    const results = await this.callGoogle(new URLSearchParams({ latlng: `${latitude},${longitude}` }));
    await this.store(cacheKey, results);
    return results;
  }
}
