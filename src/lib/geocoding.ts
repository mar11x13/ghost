import type { SearchResult } from '../types/ghost';
import { formatCoordPair } from './geo';

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    state?: string;
    country?: string;
    district?: string;
    locality?: string;
  };
}

interface NominatimResult {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  address?: {
    road?: string;
    house_number?: string;
    neighbourhood?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    country?: string;
  };
}

const reverseCache = new Map<string, { label: string; subtitle: string }>();

function cacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

function buildPhotonSubtitle(p: PhotonFeature['properties']): string {
  const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ');
  const parts = [streetLine, p.district || p.locality, p.city, p.state, p.country].filter(Boolean);
  // Deduplicate adjacent identical strings
  return parts.filter((item, idx) => item !== parts[idx - 1]).slice(0, 3).join(', ');
}

export async function searchAddresses(
  query: string,
  bias?: { lat: number; lng: number },
  signal?: AbortSignal,
): Promise<SearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // Primary: Photon (CORS-friendly, OSM-powered, fast autocomplete)
  try {
    const params = new URLSearchParams({ q: trimmed, limit: '6', lang: 'en' });
    if (bias) {
      params.set('lat', bias.lat.toFixed(4));
      params.set('lon', bias.lng.toFixed(4));
    }
    const res = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const features = data.features ?? [];
      if (features.length > 0) {
        return features.map((f, i) => {
          const [lng, lat] = f.geometry.coordinates;
          const p = f.properties ?? {};
          const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ');
          const label = p.name || streetLine || p.city || formatCoordPair(lat, lng, 'dd');
          const subtitle = buildPhotonSubtitle(p) || formatCoordPair(lat, lng, 'dd');
          return {
            id: `addr-photon-${i}-${lat.toFixed(4)}-${lng.toFixed(4)}`,
            label,
            subtitle,
            lat,
            lng,
            kind: 'address' as const,
          };
        });
      }
    }
  } catch (err) {
    if (signal?.aborted) return [];
    // Fall through to Nominatim
  }

  // Fallback: Nominatim
  try {
    const params = new URLSearchParams({
      format: 'jsonv2',
      q: trimmed,
      limit: '6',
      addressdetails: '1',
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const items = (await res.json()) as NominatimResult[];
    return items.map((item) => {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      const parts = item.display_name.split(',').map((s) => s.trim());
      const label = item.name || parts[0] || formatCoordPair(lat, lng, 'dd');
      const subtitle = parts.slice(item.name ? 0 : 1, 4).join(', ') || formatCoordPair(lat, lng, 'dd');
      return {
        id: `addr-nom-${item.place_id}`,
        label,
        subtitle,
        lat,
        lng,
        kind: 'address' as const,
      };
    });
  } catch {
    return [];
  }
}

export async function reverseGeocode(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<{ label: string; subtitle: string }> {
  const key = cacheKey(lat, lng);
  const cached = reverseCache.get(key);
  if (cached) return cached;

  const fallback = {
    label: formatCoordPair(lat, lng, 'dd'),
    subtitle: 'Pinned coordinate',
  };

  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&lang=en`,
      { signal, headers: { Accept: 'application/json' } },
    );
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const f = data.features?.[0];
      if (f) {
        const p = f.properties ?? {};
        const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ');
        const label = p.name || streetLine || p.district || p.city || fallback.label;
        const subtitle =
          [p.city, p.state, p.country].filter(Boolean).slice(0, 2).join(', ') || 'Pinned coordinate';
        const resolved = { label, subtitle };
        reverseCache.set(key, resolved);
        return resolved;
      }
    }
  } catch {
    if (signal?.aborted) return fallback;
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}`,
      { signal, headers: { Accept: 'application/json' } },
    );
    if (res.ok) {
      const data = (await res.json()) as NominatimResult;
      const addr = data.address;
      const road = [addr?.house_number, addr?.road].filter(Boolean).join(' ');
      const label =
        data.name || road || addr?.neighbourhood || addr?.suburb || addr?.city || fallback.label;
      const subtitle =
        [addr?.city || addr?.town || addr?.village, addr?.state || addr?.country]
          .filter(Boolean)
          .join(', ') || 'Pinned coordinate';
      const resolved = { label, subtitle };
      reverseCache.set(key, resolved);
      return resolved;
    }
  } catch {
    // offline fallback
  }

  return fallback;
}
