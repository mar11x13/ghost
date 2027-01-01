export type AppTab = 'overview' | 'map' | 'routes' | 'saved' | 'settings';

export type ThemeMode = 'dark' | 'light' | 'system';

export type MapStylePref = 'auto' | 'dark' | 'light' | 'osm';

export type CoordFormat = 'dd' | 'dms';

export type DistanceUnit = 'km' | 'mi';

export type TravelMode = 'walking' | 'cycling' | 'driving';

export type BookmarkCategory = 'home' | 'work' | 'school' | 'library' | 'custom';

export type SimulationStatus = 'idle' | 'running' | 'paused' | 'completed' | 'timed_out';

export type SimulationKind = 'point' | 'route';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PlaceSelection {
  lat: number;
  lng: number;
  label: string;
  subtitle?: string;
  source: 'search' | 'map' | 'bookmark' | 'history' | 'device' | 'preset';
  updatedAt: number;
}

export interface Bookmark {
  id: string;
  label: string;
  subtitle: string;
  category: BookmarkCategory;
  lat: number;
  lng: number;
  isPreset?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface RouteStop {
  id: string;
  label: string;
  subtitle?: string;
  lat: number;
  lng: number;
}

export interface SavedRoute {
  id: string;
  name: string;
  mode: TravelMode;
  stops: RouteStop[];
  /** Encoded GeoJSON LineString coordinates as [lng, lat][] */
  geometry: [number, number][];
  /** Whether geometry came from road routing or direct great-circle estimation */
  geometrySource: 'road' | 'direct';
  distanceMeters: number;
  durationSeconds: number;
  createdAt: number;
  updatedAt: number;
}

export interface ActivityEntry {
  id: string;
  kind: 'location_selected' | 'simulation_started' | 'simulation_completed' | 'route_saved' | 'bookmark_saved';
  label: string;
  detail: string;
  lat?: number;
  lng?: number;
  durationSeconds?: number;
  distanceMeters?: number;
  mode?: TravelMode;
  timestamp: number;
}

export interface AppSettings {
  theme: ThemeMode;
  mapStyle: MapStylePref;
  coordFormat: CoordFormat;
  distanceUnit: DistanceUnit;
  defaultMode: TravelMode;
  defaultSpeed: number;
  autoTimeoutMinutes: number; // 0 = off
  signalJitter: boolean;
  pauseOnHidden: boolean;
  privacyMaskCoords: boolean;
  autoReverseGeocode: boolean;
  loopRouteDefault: boolean;
}

export interface SimulationState {
  status: SimulationStatus;
  kind: SimulationKind;
  label: string;
  subtitle: string;
  mode: TravelMode;
  speedMultiplier: number;
  loop: boolean;
  signalJitter: boolean;
  timeoutMinutes: number;
  routeId: string | null;
  routeGeometry: [number, number][];
  routeCumulativeMeters: number[];
  routeTotalMeters: number;
  routeBaseDurationSeconds: number;
  routeDistanceCoveredMeters: number;
  currentPosition: LatLng;
  basePosition: LatLng;
  bearing: number;
  progress: number; // 0..1
  elapsedMs: number;
  startedAt: number | null;
  lastTickAt: number | null;
}

export interface DeviceLocation {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  capturedAt: number;
}

export interface SearchResult {
  id: string;
  label: string;
  subtitle: string;
  lat: number;
  lng: number;
  kind: 'coordinate' | 'bookmark' | 'history' | 'address';
}

export interface GhostExportPayload {
  version: 1;
  app: 'GHOST';
  exportedAt: string;
  bookmarks: Bookmark[];
  routes: SavedRoute[];
  history: ActivityEntry[];
  settings: AppSettings;
}
