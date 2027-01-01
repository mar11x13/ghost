import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  ActivityEntry,
  AppSettings,
  AppTab,
  Bookmark,
  BookmarkCategory,
  DeviceLocation,
  LatLng,
  PlaceSelection,
  RouteStop,
  SavedRoute,
  SimulationState,
  TravelMode,
} from '../types/ghost';
import {
  applyJitter,
  buildCumulativeDistances,
  computeBearing,
  interpolateAlongGeometry,
  MODE_SPEED_MPS,
} from '../lib/geo';
import { reverseGeocode } from '../lib/geocoding';
import { DEFAULT_SETTINGS, INITIAL_SELECTION } from '../lib/presets';
import {
  buildExportPayload,
  loadPersistedState,
  parseImportPayload,
  persistBookmarks,
  persistHistory,
  persistRoutes,
  persistSelection,
  persistSettings,
  resetAllPersistedData,
} from '../lib/storage';

export interface CameraRequest {
  id: number;
  kind: 'fly' | 'fit';
  center?: LatLng;
  zoom?: number;
  coords?: [number, number][];
}

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'default' | 'accent' | 'error';
}

interface RouteDraftState {
  id: string | null;
  name: string;
  mode: TravelMode;
  stops: RouteStop[];
  geometry: [number, number][];
  geometrySource: 'road' | 'direct';
  distanceMeters: number;
  durationSeconds: number;
}

function createInitialSim(selection: PlaceSelection, settings: AppSettings): SimulationState {
  return {
    status: 'idle',
    kind: 'point',
    label: selection.label,
    subtitle: selection.subtitle ?? '',
    mode: settings.defaultMode,
    speedMultiplier: settings.defaultSpeed,
    loop: settings.loopRouteDefault,
    signalJitter: settings.signalJitter,
    timeoutMinutes: settings.autoTimeoutMinutes,
    routeId: null,
    routeGeometry: [],
    routeCumulativeMeters: [],
    routeTotalMeters: 0,
    routeBaseDurationSeconds: 0,
    routeDistanceCoveredMeters: 0,
    currentPosition: { lat: selection.lat, lng: selection.lng },
    basePosition: { lat: selection.lat, lng: selection.lng },
    bearing: 0,
    progress: 0,
    elapsedMs: 0,
    startedAt: null,
    lastTickAt: null,
  };
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

interface GhostContextValue {
  ready: boolean;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  resolvedTheme: 'dark' | 'light';
  bookmarks: Bookmark[];
  routes: SavedRoute[];
  history: ActivityEntry[];
  settings: AppSettings;
  selection: PlaceSelection;
  simulation: SimulationState;
  deviceLocation: DeviceLocation | null;
  deviceStatus: 'idle' | 'locating' | 'granted' | 'denied' | 'unavailable';
  deviceError: string | null;
  cameraRequest: CameraRequest | null;
  routeDraft: RouteDraftState;
  setRouteDraft: React.Dispatch<React.SetStateAction<RouteDraftState>>;
  routePickMode: boolean;
  setRoutePickMode: (v: boolean) => void;
  toast: ToastMessage | null;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  selectLocation: (loc: {
    lat: number;
    lng: number;
    label?: string;
    subtitle?: string;
    source: PlaceSelection['source'];
    fly?: boolean;
    zoom?: number;
    recordHistory?: boolean;
    autoReverse?: boolean;
  }) => void;
  requestCameraFly: (center: LatLng, zoom?: number) => void;
  requestCameraFit: (coords: [number, number][]) => void;
  requestDeviceLocation: () => void;
  clearDeviceLocation: () => void;
  startPointSimulation: (override?: { lat: number; lng: number; label: string; subtitle?: string }) => void;
  startRouteSimulation: (route: SavedRoute) => void;
  pauseSimulation: () => void;
  resumeSimulation: () => void;
  stopSimulation: (reason?: 'manual' | 'completed' | 'timed_out') => void;
  setSimulationSpeed: (speed: number) => void;
  setSimulationTimeout: (minutes: number) => void;
  setSimulationLoop: (loop: boolean) => void;
  setSimulationJitter: (jitter: boolean) => void;
  scrubRouteProgress: (progress01: number) => void;
  saveBookmark: (data: {
    id?: string;
    label: string;
    subtitle: string;
    category: BookmarkCategory;
    lat: number;
    lng: number;
  }) => Bookmark;
  deleteBookmark: (id: string) => void;
  saveRoute: (data: Omit<SavedRoute, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => SavedRoute;
  deleteRoute: (id: string) => void;
  loadRouteIntoDraft: (route: SavedRoute) => void;
  resetRouteDraft: () => void;
  addStopToDraft: (stop: Omit<RouteStop, 'id'>) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  clearHistory: () => void;
  exportAllJson: () => string;
  importAllJson: (raw: string) => boolean;
  resetAllData: () => Promise<void>;
}

const GhostContext = createContext<GhostContextValue | null>(null);

export function GhostProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [history, setHistory] = useState<ActivityEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [selection, setSelection] = useState<PlaceSelection>(INITIAL_SELECTION);
  const [simulation, setSimulation] = useState<SimulationState>(() =>
    createInitialSim(INITIAL_SELECTION, DEFAULT_SETTINGS),
  );
  const [deviceLocation, setDeviceLocation] = useState<DeviceLocation | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<GhostContextValue['deviceStatus']>('idle');
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const [cameraRequest, setCameraRequest] = useState<CameraRequest | null>(null);
  const [routePickMode, setRoutePickMode] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [routeDraft, setRouteDraft] = useState<RouteDraftState>({
    id: null,
    name: '',
    mode: 'walking',
    stops: [],
    geometry: [],
    geometrySource: 'direct',
    distanceMeters: 0,
    durationSeconds: 0,
  });

  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true,
  );

  const reverseAbortRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastJitterAtRef = useRef<number>(0);

  const resolvedTheme: 'dark' | 'light' =
    settings.theme === 'system' ? (systemDark ? 'dark' : 'light') : settings.theme;

  // Listen to OS color scheme changes
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Apply theme class & meta theme-color
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.classList.toggle('light', resolvedTheme === 'light');
    const meta = document.getElementById('meta-theme-color');
    if (meta) {
      meta.setAttribute('content', resolvedTheme === 'dark' ? '#0B0C0E' : '#F6F6F3');
    }
  }, [resolvedTheme]);

  // Hydrate persisted state from IndexedDB
  useEffect(() => {
    let active = true;
    loadPersistedState().then((data) => {
      if (!active) return;
      setBookmarks(data.bookmarks);
      setRoutes(data.routes);
      setHistory(data.history);
      setSettings(data.settings);
      setSelection(data.selection);
      setSimulation(createInitialSim(data.selection, data.settings));
      setRouteDraft((prev) => ({ ...prev, mode: data.settings.defaultMode }));
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'default') => {
    setToast({ id: Date.now(), text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const appendHistory = useCallback((entry: Omit<ActivityEntry, 'id' | 'timestamp'>) => {
    setHistory((prev) => {
      const next: ActivityEntry[] = [
        { ...entry, id: makeId('act'), timestamp: Date.now() },
        ...prev,
      ].slice(0, 120);
      void persistHistory(next);
      return next;
    });
  }, []);

  const requestCameraFly = useCallback((center: LatLng, zoom?: number) => {
    setCameraRequest({ id: Date.now() + Math.random(), kind: 'fly', center, zoom });
  }, []);

  const requestCameraFit = useCallback((coords: [number, number][]) => {
    if (coords.length < 2) return;
    setCameraRequest({ id: Date.now() + Math.random(), kind: 'fit', coords });
  }, []);

  const selectLocation = useCallback(
    (loc: {
      lat: number;
      lng: number;
      label?: string;
      subtitle?: string;
      source: PlaceSelection['source'];
      fly?: boolean;
      zoom?: number;
      recordHistory?: boolean;
      autoReverse?: boolean;
    }) => {
      const initialLabel = loc.label || `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
      const next: PlaceSelection = {
        lat: loc.lat,
        lng: loc.lng,
        label: initialLabel,
        subtitle: loc.subtitle ?? (loc.label ? '' : 'Resolving address...'),
        source: loc.source,
        updatedAt: Date.now(),
      };
      setSelection(next);
      void persistSelection(next);

      if (loc.fly) {
        requestCameraFly({ lat: loc.lat, lng: loc.lng }, loc.zoom);
      }

      if (loc.recordHistory) {
        appendHistory({
          kind: 'location_selected',
          label: initialLabel,
          detail: next.subtitle || `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`,
          lat: loc.lat,
          lng: loc.lng,
        });
      }

      // If simulation is running as a pinned point, update it seamlessly only when user clicks simulate,
      // NOT automatically, to prevent accidental jumps during active tests.
      setSimulation((prev) => {
        if (prev.status === 'idle' || prev.status === 'completed' || prev.status === 'timed_out') {
          return {
            ...prev,
            label: next.label,
            subtitle: next.subtitle ?? '',
            currentPosition: { lat: next.lat, lng: next.lng },
            basePosition: { lat: next.lat, lng: next.lng },
          };
        }
        return prev;
      });

      if ((loc.autoReverse ?? settings.autoReverseGeocode) && !loc.label) {
        reverseAbortRef.current?.abort();
        const ctrl = new AbortController();
        reverseAbortRef.current = ctrl;
        reverseGeocode(loc.lat, loc.lng, ctrl.signal).then((resolved) => {
          if (ctrl.signal.aborted) return;
          setSelection((curr) => {
            if (Math.abs(curr.lat - loc.lat) > 1e-6 || Math.abs(curr.lng - loc.lng) > 1e-6) {
              return curr;
            }
            const updated = { ...curr, label: resolved.label, subtitle: resolved.subtitle };
            void persistSelection(updated);
            return updated;
          });
          setSimulation((prev) =>
            prev.status === 'idle'
              ? { ...prev, label: resolved.label, subtitle: resolved.subtitle }
              : prev,
          );
          if (loc.recordHistory) {
            setHistory((prev) => {
              const idx = prev.findIndex(
                (h) =>
                  h.kind === 'location_selected' &&
                  h.detail === 'Resolving address...' &&
                  typeof h.lat === 'number' &&
                  typeof h.lng === 'number' &&
                  Math.abs(h.lat - loc.lat) < 1e-6 &&
                  Math.abs(h.lng - loc.lng) < 1e-6,
              );
              if (idx === -1) return prev;
              const next = prev.slice();
              next[idx] = { ...next[idx], label: resolved.label, detail: resolved.subtitle };
              void persistHistory(next);
              return next;
            });
          }
        });
      }
    },
    [appendHistory, requestCameraFly, settings.autoReverseGeocode],
  );

  const requestDeviceLocation = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setDeviceStatus('unavailable');
      setDeviceError('Geolocation is unavailable in this browser.');
      return;
    }
    setDeviceStatus('locating');
    setDeviceError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const dev: DeviceLocation = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
          capturedAt: Date.now(),
        };
        setDeviceLocation(dev);
        setDeviceStatus('granted');
        notify('Device GPS read for comparison');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setDeviceStatus('denied');
          setDeviceError('Location permission denied in Safari/browser settings.');
        } else {
          setDeviceStatus('unavailable');
          setDeviceError(err.message || 'Unable to read device GPS.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
    );
  }, [notify]);

  const clearDeviceLocation = useCallback(() => {
    setDeviceLocation(null);
    setDeviceStatus('idle');
    setDeviceError(null);
  }, []);

  const stopSimulation = useCallback(
    (reason: 'manual' | 'completed' | 'timed_out' = 'manual') => {
      setSimulation((prev) => {
        if (prev.status === 'idle') return prev;
        if (prev.elapsedMs >= 1000 || prev.routeDistanceCoveredMeters > 5) {
          appendHistory({
            kind: 'simulation_completed',
            label: prev.label,
            detail:
              reason === 'timed_out'
                ? 'Stopped automatically (timeout)'
                : reason === 'completed'
                  ? 'Route completed'
                  : 'Session stopped',
            lat: prev.currentPosition.lat,
            lng: prev.currentPosition.lng,
            durationSeconds: prev.elapsedMs / 1000,
            distanceMeters: prev.kind === 'route' ? prev.routeDistanceCoveredMeters : undefined,
            mode: prev.kind === 'route' ? prev.mode : undefined,
          });
        }
        return {
          ...prev,
          status: reason === 'completed' ? 'completed' : reason === 'timed_out' ? 'timed_out' : 'idle',
          lastTickAt: null,
          startedAt: null,
        };
      });
      if (reason === 'timed_out') notify('Simulation stopped by timeout', 'accent');
      else if (reason === 'completed') notify('Route simulation completed', 'accent');
    },
    [appendHistory, notify],
  );

  const startPointSimulation = useCallback(
    (override?: { lat: number; lng: number; label: string; subtitle?: string }) => {
      const target = override ?? selection;
      const now = Date.now();
      setSimulation((prev) => ({
        ...prev,
        status: 'running',
        kind: 'point',
        label: target.label,
        subtitle: target.subtitle ?? '',
        routeId: null,
        routeGeometry: [],
        routeCumulativeMeters: [],
        routeTotalMeters: 0,
        routeBaseDurationSeconds: 0,
        routeDistanceCoveredMeters: 0,
        currentPosition: { lat: target.lat, lng: target.lng },
        basePosition: { lat: target.lat, lng: target.lng },
        bearing: 0,
        progress: 0,
        elapsedMs: 0,
        startedAt: now,
        lastTickAt: now,
        timeoutMinutes: settings.autoTimeoutMinutes,
        signalJitter: settings.signalJitter,
      }));
      appendHistory({
        kind: 'simulation_started',
        label: target.label,
        detail: 'Point simulation',
        lat: target.lat,
        lng: target.lng,
      });
      notify(`Simulating ${target.label}`, 'accent');
    },
    [appendHistory, notify, selection, settings.autoTimeoutMinutes, settings.signalJitter],
  );

  const startRouteSimulation = useCallback(
    (route: SavedRoute) => {
      if (route.geometry.length < 2) {
        notify('Add at least two stops to simulate a route', 'error');
        return;
      }
      const cum = buildCumulativeDistances(route.geometry);
      const total = cum[cum.length - 1];
      if (total <= 0) {
        notify('Route distance must be greater than zero', 'error');
        return;
      }
      const startPos: LatLng = { lat: route.geometry[0][1], lng: route.geometry[0][0] };
      const nextPos: LatLng = { lat: route.geometry[1][1], lng: route.geometry[1][0] };
      const now = Date.now();
      setSimulation((prev) => ({
        ...prev,
        status: 'running',
        kind: 'route',
        label: route.name || 'Untitled route',
        subtitle: `${route.stops.length} stops`,
        mode: route.mode,
        loop: settings.loopRouteDefault,
        signalJitter: settings.signalJitter,
        timeoutMinutes: settings.autoTimeoutMinutes,
        routeId: route.id,
        routeGeometry: route.geometry,
        routeCumulativeMeters: cum,
        routeTotalMeters: total,
        routeBaseDurationSeconds: route.durationSeconds || total / MODE_SPEED_MPS[route.mode],
        routeDistanceCoveredMeters: 0,
        currentPosition: startPos,
        basePosition: startPos,
        bearing: computeBearing(startPos, nextPos),
        progress: 0,
        elapsedMs: 0,
        startedAt: now,
        lastTickAt: now,
      }));
      requestCameraFit(route.geometry);
      appendHistory({
        kind: 'simulation_started',
        label: route.name || 'Untitled route',
        detail: `${route.mode} route`,
        lat: startPos.lat,
        lng: startPos.lng,
        distanceMeters: total,
        mode: route.mode,
      });
      notify(`Simulating route: ${route.name || 'Untitled'}`, 'accent');
    },
    [
      appendHistory,
      notify,
      requestCameraFit,
      settings.autoTimeoutMinutes,
      settings.loopRouteDefault,
      settings.signalJitter,
    ],
  );

  const pauseSimulation = useCallback(() => {
    setSimulation((prev) =>
      prev.status === 'running' ? { ...prev, status: 'paused', lastTickAt: null } : prev,
    );
  }, []);

  const resumeSimulation = useCallback(() => {
    setSimulation((prev) =>
      prev.status === 'paused' ? { ...prev, status: 'running', lastTickAt: Date.now() } : prev,
    );
  }, []);

  const setSimulationSpeed = useCallback((speed: number) => {
    setSimulation((prev) => ({ ...prev, speedMultiplier: speed }));
  }, []);

  const setSimulationTimeout = useCallback((minutes: number) => {
    setSimulation((prev) => ({ ...prev, timeoutMinutes: minutes }));
  }, []);

  const setSimulationLoop = useCallback((loop: boolean) => {
    setSimulation((prev) => ({ ...prev, loop }));
  }, []);

  const setSimulationJitter = useCallback((signalJitter: boolean) => {
    setSimulation((prev) => ({ ...prev, signalJitter }));
  }, []);

  const scrubRouteProgress = useCallback((progress01: number) => {
    const p = Math.max(0, Math.min(1, progress01));
    setSimulation((prev) => {
      if (prev.kind !== 'route' || prev.routeTotalMeters <= 0) return prev;
      const dist = p * prev.routeTotalMeters;
      const interp = interpolateAlongGeometry(prev.routeGeometry, prev.routeCumulativeMeters, dist);
      return {
        ...prev,
        routeDistanceCoveredMeters: dist,
        basePosition: interp.position,
        currentPosition: interp.position,
        bearing: interp.bearing,
        progress: interp.progress,
      };
    });
  }, []);

  // Optionally pause when tab is hidden
  useEffect(() => {
    if (!settings.pauseOnHidden) return;
    const onVis = () => {
      if (document.hidden) {
        setSimulation((prev) =>
          prev.status === 'running' ? { ...prev, status: 'paused', lastTickAt: null } : prev,
        );
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [settings.pauseOnHidden]);

  // Drift-free wall-clock simulation loop
  useEffect(() => {
    if (simulation.status !== 'running') return;
    let rafId = 0;
    let lastEmit = 0;
    let pendingComplete: 'completed' | 'timed_out' | null = null;

    const tick = (rafTime: number) => {
      if (rafTime - lastEmit >= 120) {
        lastEmit = rafTime;
        const now = Date.now();
        setSimulation((prev) => {
          if (prev.status !== 'running') return prev;
          const prevTick = prev.lastTickAt ?? now;
          const deltaMs = Math.max(0, Math.min(10000, now - prevTick));
          const nextElapsedMs = prev.elapsedMs + deltaMs;

          // Auto-timeout check
          if (prev.timeoutMinutes > 0 && nextElapsedMs >= prev.timeoutMinutes * 60_000) {
            pendingComplete = 'timed_out';
            return { ...prev, elapsedMs: prev.timeoutMinutes * 60_000, lastTickAt: now };
          }

          if (prev.kind === 'point') {
            let nextPos = prev.basePosition;
            if (prev.signalJitter && now - lastJitterAtRef.current >= 1500) {
              lastJitterAtRef.current = now;
              nextPos = applyJitter(prev.basePosition, 4.5);
            } else if (prev.signalJitter) {
              nextPos = prev.currentPosition;
            }
            return {
              ...prev,
              elapsedMs: nextElapsedMs,
              lastTickAt: now,
              currentPosition: nextPos,
            };
          }

          // Route simulation
          const metersPerSec = MODE_SPEED_MPS[prev.mode] * prev.speedMultiplier;
          let nextDist = prev.routeDistanceCoveredMeters + (deltaMs / 1000) * metersPerSec;

          if (nextDist >= prev.routeTotalMeters) {
            if (prev.loop) {
              nextDist = nextDist % prev.routeTotalMeters;
            } else {
              nextDist = prev.routeTotalMeters;
              pendingComplete = 'completed';
            }
          }

          const interp = interpolateAlongGeometry(
            prev.routeGeometry,
            prev.routeCumulativeMeters,
            nextDist,
          );
          let nextPos = interp.position;
          if (prev.signalJitter && now - lastJitterAtRef.current >= 1200) {
            lastJitterAtRef.current = now;
            nextPos = applyJitter(interp.position, 3);
          }

          return {
            ...prev,
            elapsedMs: nextElapsedMs,
            lastTickAt: now,
            routeDistanceCoveredMeters: nextDist,
            basePosition: interp.position,
            currentPosition: nextPos,
            bearing: interp.bearing,
            progress: interp.progress,
          };
        });

        if (pendingComplete) {
          const reason = pendingComplete;
          pendingComplete = null;
          stopSimulation(reason);
          return;
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [simulation.status, stopSimulation]);

  const saveBookmark = useCallback(
    (data: {
      id?: string;
      label: string;
      subtitle: string;
      category: BookmarkCategory;
      lat: number;
      lng: number;
    }): Bookmark => {
      const now = Date.now();
      let saved!: Bookmark;
      setBookmarks((prev) => {
        const existing = data.id ? prev.find((b) => b.id === data.id) : undefined;
        let next: Bookmark[];
        if (existing) {
          saved = {
            ...existing,
            label: data.label.trim() || existing.label,
            subtitle: data.subtitle.trim(),
            category: data.category,
            lat: data.lat,
            lng: data.lng,
            isPreset: false,
            updatedAt: now,
          };
          next = prev.map((b) => (b.id === existing.id ? saved : b));
        } else {
          saved = {
            id: makeId('bm'),
            label: data.label.trim() || 'Saved location',
            subtitle: data.subtitle.trim(),
            category: data.category,
            lat: data.lat,
            lng: data.lng,
            isPreset: false,
            createdAt: now,
            updatedAt: now,
          };
          next = [saved, ...prev];
        }
        void persistBookmarks(next);
        return next;
      });
      appendHistory({
        kind: 'bookmark_saved',
        label: data.label.trim() || 'Saved location',
        detail: `${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}`,
        lat: data.lat,
        lng: data.lng,
      });
      return saved;
    },
    [appendHistory],
  );

  const deleteBookmark = useCallback((id: string) => {
    setBookmarks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      void persistBookmarks(next);
      return next;
    });
  }, []);

  const saveRoute = useCallback(
    (data: Omit<SavedRoute, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): SavedRoute => {
      const now = Date.now();
      let saved!: SavedRoute;
      setRoutes((prev) => {
        const existing = data.id ? prev.find((r) => r.id === data.id) : undefined;
        let next: SavedRoute[];
        if (existing) {
          saved = { ...existing, ...data, id: existing.id, updatedAt: now };
          next = prev.map((r) => (r.id === existing.id ? saved : r));
        } else {
          saved = {
            ...data,
            id: makeId('rt'),
            name: data.name.trim() || `Route ${prev.length + 1}`,
            createdAt: now,
            updatedAt: now,
          };
          next = [saved, ...prev];
        }
        void persistRoutes(next);
        return next;
      });
      appendHistory({
        kind: 'route_saved',
        label: data.name.trim() || 'Saved route',
        detail: `${data.stops.length} stops`,
        distanceMeters: data.distanceMeters,
        mode: data.mode,
      });
      return saved;
    },
    [appendHistory],
  );

  const deleteRoute = useCallback((id: string) => {
    setRoutes((prev) => {
      const next = prev.filter((r) => r.id !== id);
      void persistRoutes(next);
      return next;
    });
  }, []);

  const loadRouteIntoDraft = useCallback(
    (route: SavedRoute) => {
      setRouteDraft({
        id: route.id,
        name: route.name,
        mode: route.mode,
        stops: route.stops.map((s) => ({ ...s })),
        geometry: route.geometry,
        geometrySource: route.geometrySource,
        distanceMeters: route.distanceMeters,
        durationSeconds: route.durationSeconds,
      });
      if (route.geometry.length >= 2) requestCameraFit(route.geometry);
    },
    [requestCameraFit],
  );

  const resetRouteDraft = useCallback(() => {
    setRouteDraft({
      id: null,
      name: '',
      mode: settings.defaultMode,
      stops: [],
      geometry: [],
      geometrySource: 'direct',
      distanceMeters: 0,
      durationSeconds: 0,
    });
  }, [settings.defaultMode]);

  const addStopToDraft = useCallback((stop: Omit<RouteStop, 'id'>) => {
    setRouteDraft((prev) => ({
      ...prev,
      stops: [...prev.stops, { ...stop, id: makeId('st') }],
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void persistSettings(next);
      return next;
    });
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    void persistHistory([]);
    notify('History cleared');
  }, [notify]);

  const exportAllJson = useCallback(() => {
    return JSON.stringify(
      buildExportPayload({ bookmarks, routes, history, settings }),
      null,
      2,
    );
  }, [bookmarks, routes, history, settings]);

  const importAllJson = useCallback(
    (raw: string): boolean => {
      const payload = parseImportPayload(raw);
      if (!payload) return false;
      setBookmarks(payload.bookmarks);
      setRoutes(payload.routes);
      setHistory(payload.history);
      setSettings(payload.settings);
      void Promise.all([
        persistBookmarks(payload.bookmarks),
        persistRoutes(payload.routes),
        persistHistory(payload.history),
        persistSettings(payload.settings),
      ]);
      notify('Backup imported', 'accent');
      return true;
    },
    [notify],
  );

  const resetAllData = useCallback(async () => {
    const fresh = await resetAllPersistedData();
    setBookmarks(fresh.bookmarks);
    setRoutes(fresh.routes);
    setHistory(fresh.history);
    setSettings(fresh.settings);
    setSelection(fresh.selection);
    setSimulation(createInitialSim(fresh.selection, fresh.settings));
    setRouteDraft({
      id: null,
      name: '',
      mode: fresh.settings.defaultMode,
      stops: [],
      geometry: [],
      geometrySource: 'direct',
      distanceMeters: 0,
      durationSeconds: 0,
    });
    notify('Local data reset');
  }, [notify]);

  const value = useMemo<GhostContextValue>(
    () => ({
      ready,
      activeTab,
      setActiveTab,
      resolvedTheme,
      bookmarks,
      routes,
      history,
      settings,
      selection,
      simulation,
      deviceLocation,
      deviceStatus,
      deviceError,
      cameraRequest,
      routeDraft,
      setRouteDraft,
      routePickMode,
      setRoutePickMode,
      toast,
      notify,
      selectLocation,
      requestCameraFly,
      requestCameraFit,
      requestDeviceLocation,
      clearDeviceLocation,
      startPointSimulation,
      startRouteSimulation,
      pauseSimulation,
      resumeSimulation,
      stopSimulation,
      setSimulationSpeed,
      setSimulationTimeout,
      setSimulationLoop,
      setSimulationJitter,
      scrubRouteProgress,
      saveBookmark,
      deleteBookmark,
      saveRoute,
      deleteRoute,
      loadRouteIntoDraft,
      resetRouteDraft,
      addStopToDraft,
      updateSettings,
      clearHistory,
      exportAllJson,
      importAllJson,
      resetAllData,
    }),
    [
      ready,
      activeTab,
      resolvedTheme,
      bookmarks,
      routes,
      history,
      settings,
      selection,
      simulation,
      deviceLocation,
      deviceStatus,
      deviceError,
      cameraRequest,
      routeDraft,
      routePickMode,
      toast,
      notify,
      selectLocation,
      requestCameraFly,
      requestCameraFit,
      requestDeviceLocation,
      clearDeviceLocation,
      startPointSimulation,
      startRouteSimulation,
      pauseSimulation,
      resumeSimulation,
      stopSimulation,
      setSimulationSpeed,
      setSimulationTimeout,
      setSimulationLoop,
      setSimulationJitter,
      scrubRouteProgress,
      saveBookmark,
      deleteBookmark,
      saveRoute,
      deleteRoute,
      loadRouteIntoDraft,
      resetRouteDraft,
      addStopToDraft,
      updateSettings,
      clearHistory,
      exportAllJson,
      importAllJson,
      resetAllData,
    ],
  );

  return <GhostContext.Provider value={value}>{children}</GhostContext.Provider>;
}

export function useGhost(): GhostContextValue {
  const ctx = useContext(GhostContext);
  if (!ctx) throw new Error('useGhost must be used inside GhostProvider');
  return ctx;
}
