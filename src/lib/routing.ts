import type { RouteStop, TravelMode } from '../types/ghost';
import { buildCumulativeDistances, buildDirectGeometry, MODE_SPEED_MPS } from './geo';

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    distance: number;
    duration: number;
    geometry: {
      type: 'LineString';
      coordinates: [number, number][];
    };
  }>;
}

export interface ComputedRoute {
  geometry: [number, number][];
  distanceMeters: number;
  durationSeconds: number;
  source: 'road' | 'direct';
}

function getEndpoint(mode: TravelMode, coordStr: string): string {
  const query = 'overview=full&geometries=geojson&steps=false';
  if (mode === 'walking') {
    return `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coordStr}?${query}`;
  }
  if (mode === 'cycling') {
    return `https://routing.openstreetmap.de/routed-bike/route/v1/bike/${coordStr}?${query}`;
  }
  return `https://routing.openstreetmap.de/routed-car/route/v1/driving/${coordStr}?${query}`;
}

export async function computeRoute(
  stops: RouteStop[],
  mode: TravelMode,
  signal?: AbortSignal,
): Promise<ComputedRoute> {
  if (stops.length < 2) {
    const single: [number, number][] = stops.map((s) => [s.lng, s.lat]);
    return { geometry: single, distanceMeters: 0, durationSeconds: 0, source: 'direct' };
  }

  const coordStr = stops.map((s) => `${s.lng.toFixed(6)},${s.lat.toFixed(6)}`).join(';');
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 6000);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort);

  try {
    const primaryUrl = getEndpoint(mode, coordStr);
    const urls =
      mode === 'driving'
        ? [primaryUrl, `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`]
        : [primaryUrl];

    for (const url of urls) {
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) continue;
        const data = (await res.json()) as OsrmRouteResponse;
        const r = data.routes?.[0];
        if (r && r.geometry?.coordinates?.length >= 2) {
          const cum = buildCumulativeDistances(r.geometry.coordinates);
          const dist = cum[cum.length - 1] || r.distance;
          // Use realistic consistent mode speed for predictable simulation ETA
          const dur = mode === 'driving' ? Math.max(r.duration, dist / MODE_SPEED_MPS.driving * 0.5) : dist / MODE_SPEED_MPS[mode];
          return {
            geometry: r.geometry.coordinates,
            distanceMeters: dist,
            durationSeconds: dur,
            source: 'road',
          };
        }
      } catch {
        if (controller.signal.aborted) break;
      }
    }
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onParentAbort);
  }

  // Graceful offline / rate-limit fallback
  const direct = buildDirectGeometry(stops);
  return {
    geometry: direct.geometry,
    distanceMeters: direct.distanceMeters,
    durationSeconds: direct.distanceMeters / MODE_SPEED_MPS[mode],
    source: 'direct',
  };
}
