import type { CoordFormat, DistanceUnit, LatLng, RouteStop, SavedRoute, TravelMode } from '../types/ghost';

const EARTH_RADIUS_M = 6_371_000;

export const MODE_SPEED_MPS: Record<TravelMode, number> = {
  walking: 1.4,   // ~5.0 km/h
  cycling: 4.5,   // ~16.2 km/h
  driving: 13.4,  // ~48.2 km/h
};

export const MODE_LABEL: Record<TravelMode, string> = {
  walking: 'Walking',
  cycling: 'Cycling',
  driving: 'Driving',
};

export const SPEED_PRESETS = [0.5, 1, 2, 5, 10, 20] as const;

export const TIMEOUT_PRESETS = [
  { label: 'Off', value: 0 },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
  { label: '1h', value: 60 },
  { label: '2h', value: 120 },
  { label: '4h', value: 240 },
] as const;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function clampLat(lat: number): number {
  return Math.max(-85.0511, Math.min(85.0511, lat));
}

export function normalizeLng(lng: number): number {
  let out = lng;
  while (out > 180) out -= 360;
  while (out < -180) out += 360;
  return out;
}

export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export function computeBearing(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function buildCumulativeDistances(geometry: [number, number][]): number[] {
  const cumulative: number[] = [0];
  let total = 0;
  for (let i = 1; i < geometry.length; i += 1) {
    const prev: LatLng = { lat: geometry[i - 1][1], lng: geometry[i - 1][0] };
    const curr: LatLng = { lat: geometry[i][1], lng: geometry[i][0] };
    total += haversineMeters(prev, curr);
    cumulative.push(total);
  }
  return cumulative;
}

export function interpolateAlongGeometry(
  geometry: [number, number][],
  cumulative: number[],
  distanceMeters: number,
): { position: LatLng; bearing: number; progress: number } {
  if (geometry.length === 0) {
    return { position: { lat: 0, lng: 0 }, bearing: 0, progress: 0 };
  }
  if (geometry.length === 1) {
    return { position: { lat: geometry[0][1], lng: geometry[0][0] }, bearing: 0, progress: 1 };
  }
  const total = cumulative[cumulative.length - 1];
  if (total <= 0) {
    return { position: { lat: geometry[0][1], lng: geometry[0][0] }, bearing: 0, progress: 1 };
  }
  const clamped = Math.max(0, Math.min(total, distanceMeters));
  let idx = 0;
  while (idx < cumulative.length - 2 && cumulative[idx + 1] < clamped) {
    idx += 1;
  }
  const segStart = cumulative[idx];
  const segEnd = cumulative[idx + 1];
  const segLen = segEnd - segStart;
  const t = segLen > 0 ? (clamped - segStart) / segLen : 0;

  const a: LatLng = { lat: geometry[idx][1], lng: geometry[idx][0] };
  const b: LatLng = { lat: geometry[idx + 1][1], lng: geometry[idx + 1][0] };
  return {
    position: {
      lat: a.lat + (b.lat - a.lat) * t,
      lng: a.lng + (b.lng - a.lng) * t,
    },
    bearing: computeBearing(a, b),
    progress: clamped / total,
  };
}

export function applyJitter(pos: LatLng, meters = 4): LatLng {
  // Deterministic-feeling subtle random walk step within radius
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.sqrt(Math.random()) * meters;
  const dLat = (radius * Math.cos(angle)) / 111_320;
  const dLng = (radius * Math.sin(angle)) / (111_320 * Math.max(0.15, Math.cos(toRad(pos.lat))));
  return { lat: pos.lat + dLat, lng: pos.lng + dLng };
}

function toDMS(val: number, posChar: string, negChar: string): string {
  const dir = val >= 0 ? posChar : negChar;
  const abs = Math.abs(val);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = (minFloat - min) * 60;
  return `${deg}°${String(min).padStart(2, '0')}'${sec.toFixed(1).padStart(4, '0')}"${dir}`;
}

export function formatCoordPair(
  lat: number,
  lng: number,
  format: CoordFormat = 'dd',
  masked = false,
): string {
  if (masked) {
    const latSign = lat >= 0 ? 'N' : 'S';
    const lngSign = lng >= 0 ? 'E' : 'W';
    return `••.••••° ${latSign}, •••.••••° ${lngSign}`;
  }
  if (format === 'dms') {
    return `${toDMS(lat, 'N', 'S')}  ${toDMS(lng, 'E', 'W')}`;
  }
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function formatSingleCoord(
  val: number,
  axis: 'lat' | 'lng',
  format: CoordFormat = 'dd',
  masked = false,
): string {
  if (masked) return '••.••••°';
  if (format === 'dms') {
    return axis === 'lat' ? toDMS(val, 'N', 'S') : toDMS(val, 'E', 'W');
  }
  return val.toFixed(6);
}

export function formatDistance(meters: number, unit: DistanceUnit = 'km'): string {
  if (unit === 'mi') {
    const feet = meters * 3.28084;
    if (feet < 1000) return `${Math.round(feet)} ft`;
    const miles = meters / 1609.344;
    return miles < 10 ? `${miles.toFixed(2)} mi` : `${miles.toFixed(1)} mi`;
  }
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(2)} km` : `${km.toFixed(1)} km`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.round((Date.now() - timestamp) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatBearingCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return `${dirs[idx]} ${Math.round(deg)}°`;
}

/**
 * Parses decimal degree coordinate strings like:
 * "37.7749, -122.4194", "37.7749 -122.4194", "lat: 37.77, lng: -122.41"
 * or DMS like `37°46'30"N 122°25'10"W`.
 */
export function parseCoordinateInput(raw: string): LatLng | null {
  const input = raw.trim();
  if (!input) return null;

  // DMS pattern
  const dmsRegex =
    /(\d{1,3})[°\s]+(\d{1,2})['′\s]+([\d.]+)["″]?\s*([NSns])[,;\s]+(\d{1,3})[°\s]+(\d{1,2})['′\s]+([\d.]+)["″]?\s*([EWew])/;
  const dms = input.match(dmsRegex);
  if (dms) {
    let lat = Number(dms[1]) + Number(dms[2]) / 60 + Number(dms[3]) / 3600;
    let lng = Number(dms[5]) + Number(dms[6]) / 60 + Number(dms[7]) / 3600;
    if (dms[4].toUpperCase() === 'S') lat = -lat;
    if (dms[8].toUpperCase() === 'W') lng = -lng;
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat: clampLat(lat), lng: normalizeLng(lng) };
    }
  }

  // Decimal degrees (optionally prefixed with lat/lng/lon)
  const cleaned = input.replace(/(lat|latitude|lng|lon|longitude)\s*[:=]\s*/gi, '');
  const dd = cleaned.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (dd) {
    const lat = Number(dd[1]);
    const lng = Number(dd[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      return { lat: clampLat(lat), lng: normalizeLng(lng) };
    }
  }

  return null;
}

export function buildDirectGeometry(stops: RouteStop[]): {
  geometry: [number, number][];
  distanceMeters: number;
  durationSeconds: number;
} {
  const geometry: [number, number][] = [];
  let distanceMeters = 0;
  for (let i = 0; i < stops.length; i += 1) {
    const curr = stops[i];
    if (i > 0) {
      const prev = stops[i - 1];
      const seg = haversineMeters(prev, curr);
      distanceMeters += seg;
      const steps = Math.max(1, Math.min(24, Math.ceil(seg / 200)));
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps;
        geometry.push([
          prev.lng + (curr.lng - prev.lng) * t,
          prev.lat + (curr.lat - prev.lat) * t,
        ]);
      }
    } else {
      geometry.push([curr.lng, curr.lat]);
    }
  }
  return { geometry, distanceMeters, durationSeconds: distanceMeters / MODE_SPEED_MPS.walking };
}

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportPointToGpx(label: string, lat: number, lng: number): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="GHOST" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${xmlEscape(label)}</name>
    <desc>Exported by GHOST for developer simulation testing (e.g. Xcode Simulator).</desc>
  </metadata>
  <wpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}">
    <name>${xmlEscape(label)}</name>
  </wpt>
</gpx>
`;
}

export function exportRouteToGpx(route: SavedRoute): string {
  const now = new Date();
  const speed = MODE_SPEED_MPS[route.mode] || 1.4;
  const cumulative = buildCumulativeDistances(route.geometry);
  const wpts = route.stops
    .map(
      (s) =>
        `  <wpt lat="${s.lat.toFixed(6)}" lon="${s.lng.toFixed(6)}">\n    <name>${xmlEscape(s.label)}</name>\n  </wpt>`,
    )
    .join('\n');
  const trkpts = route.geometry
    .map(([lng, lat], i) => {
      const ts = new Date(now.getTime() + (cumulative[i] / speed) * 1000).toISOString();
      return `      <trkpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}"><time>${ts}</time></trkpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="GHOST" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${xmlEscape(route.name)}</name>
    <desc>Exported by GHOST (${route.mode}) for developer simulation testing (e.g. Xcode Simulator).</desc>
  </metadata>
${wpts}
  <trk>
    <name>${xmlEscape(route.name)}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>
`;
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
