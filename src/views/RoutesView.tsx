import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bike,
  Car,
  Download,
  Footprints,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import type { SavedRoute, TravelMode } from '../types/ghost';
import { useGhost } from '../hooks/useGhostStore';
import {
  exportRouteToGpx,
  formatBearingCardinal,
  formatClock,
  formatCoordPair,
  formatDistance,
  formatDuration,
  MODE_LABEL,
  SPEED_PRESETS,
  TIMEOUT_PRESETS,
  triggerFileDownload,
} from '../lib/geo';
import { computeRoute } from '../lib/routing';
import { reverseGeocode } from '../lib/geocoding';
import { MapCanvas } from '../components/MapCanvas';
import { SearchBar } from '../components/SearchBar';
import {
  Button,
  EmptyState,
  SectionLabel,
  SegmentedControl,
  ToggleSwitch,
} from '../components/ui';
import { cn } from '../lib/cn';

const MODE_OPTIONS: Array<{ value: TravelMode; label: string; icon: React.ReactNode }> = [
  { value: 'walking', label: 'Walk', icon: <Footprints className="h-3.5 w-3.5" /> },
  { value: 'cycling', label: 'Cycle', icon: <Bike className="h-3.5 w-3.5" /> },
  { value: 'driving', label: 'Drive', icon: <Car className="h-3.5 w-3.5" /> },
];

export function RoutesView() {
  const {
    routes,
    routeDraft,
    setRouteDraft,
    routePickMode,
    setRoutePickMode,
    simulation,
    settings,
    saveRoute,
    deleteRoute,
    loadRouteIntoDraft,
    resetRouteDraft,
    addStopToDraft,
    startRouteSimulation,
    pauseSimulation,
    resumeSimulation,
    stopSimulation,
    setSimulationSpeed,
    setSimulationTimeout,
    setSimulationLoop,
    setSimulationJitter,
    scrubRouteProgress,
    requestCameraFit,
    notify,
  } = useGhost();

  const [subTab, setSubTab] = useState<'builder' | 'saved'>('builder');
  const [routingBusy, setRoutingBusy] = useState(false);
  const [mobileMapTall, setMobileMapTall] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 768px)').matches
      : true,
  );

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 768px)');
    const handler = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isRunning = simulation.status === 'running';
  const isPaused = simulation.status === 'paused';
  const simRouteActive =
    (isRunning || isPaused) && simulation.kind === 'route';

  // Recompute route geometry whenever stops or mode change
  const stopKey = routeDraft.stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join('|');
  useEffect(() => {
    if (routeDraft.stops.length < 2) {
      setRouteDraft((prev) => ({
        ...prev,
        geometry: prev.stops.map((s) => [s.lng, s.lat]),
        distanceMeters: 0,
        durationSeconds: 0,
      }));
      return;
    }

    const ctrl = new AbortController();
    setRoutingBusy(true);
    computeRoute(routeDraft.stops, routeDraft.mode, ctrl.signal)
      .then((res) => {
        if (ctrl.signal.aborted) return;
        setRouteDraft((prev) => ({
          ...prev,
          geometry: res.geometry,
          geometrySource: res.source,
          distanceMeters: res.distanceMeters,
          durationSeconds: res.durationSeconds,
        }));
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setRoutingBusy(false);
      });

    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopKey, routeDraft.mode]);

  // Turn off map pick mode when leaving route view
  useEffect(() => {
    return () => setRoutePickMode(false);
  }, [setRoutePickMode]);

  const moveStop = (index: number, delta: -1 | 1) => {
    setRouteDraft((prev) => {
      const next = [...prev.stops];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, stops: next };
    });
  };

  const removeStop = (id: string) => {
    setRouteDraft((prev) => ({
      ...prev,
      stops: prev.stops.filter((s) => s.id !== id),
    }));
  };

  const buildDraftRouteObject = (): SavedRoute => ({
    id: routeDraft.id ?? `draft-${Date.now()}`,
    name: routeDraft.name.trim() || `Route (${routeDraft.stops.length} stops)`,
    mode: routeDraft.mode,
    stops: routeDraft.stops,
    geometry: routeDraft.geometry,
    geometrySource: routeDraft.geometrySource,
    distanceMeters: routeDraft.distanceMeters,
    durationSeconds: routeDraft.durationSeconds,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  const handleSave = () => {
    if (routeDraft.stops.length < 2) {
      notify('Add at least two stops first', 'error');
      return;
    }
    const saved = saveRoute({
      id: routeDraft.id ?? undefined,
      name: routeDraft.name.trim() || `${routeDraft.stops[0].label} → ${routeDraft.stops[routeDraft.stops.length - 1].label}`,
      mode: routeDraft.mode,
      stops: routeDraft.stops,
      geometry: routeDraft.geometry,
      geometrySource: routeDraft.geometrySource,
      distanceMeters: routeDraft.distanceMeters,
      durationSeconds: routeDraft.durationSeconds,
    });
    setRouteDraft((prev) => ({ ...prev, id: saved.id, name: saved.name }));
    notify('Route saved', 'accent');
  };

  const handleSimulateDraft = () => {
    if (routeDraft.stops.length < 2 || routeDraft.geometry.length < 2) {
      notify('Add at least two stops to simulate', 'error');
      return;
    }
    startRouteSimulation(buildDraftRouteObject());
  };

  const handleExportGpx = (rt: SavedRoute) => {
    if (rt.geometry.length < 2) {
      notify('Route needs at least two stops', 'error');
      return;
    }
    const slug = rt.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'route';
    triggerFileDownload(exportRouteToGpx(rt), `ghost-route-${slug}.gpx`, 'application/gpx+xml');
    notify('Exported GPX route');
  };

  const handleMapClick = async (lat: number, lng: number) => {
    if (!routePickMode) return;
    const tempLabel = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    addStopToDraft({ lat, lng, label: tempLabel, subtitle: 'Map stop' });
    if (settings.autoReverseGeocode) {
      const resolved = await reverseGeocode(lat, lng);
      setRouteDraft((prev) => ({
        ...prev,
        stops: prev.stops.map((s) =>
          Math.abs(s.lat - lat) < 1e-6 && Math.abs(s.lng - lng) < 1e-6 && s.label === tempLabel
            ? { ...s, label: resolved.label, subtitle: resolved.subtitle }
            : s,
        ),
      }));
    }
  };

  const previewGeometry =
    routeDraft.geometry.length >= 2
      ? routeDraft.geometry
      : simRouteActive
        ? simulation.routeGeometry
        : [];

  const scaledDurationSec =
    routeDraft.durationSeconds / (simulation.speedMultiplier || 1);

  return (
    <div className="flex flex-col md:flex-row h-full w-full overflow-hidden">
      {/* Mobile top live map preview (single WebGL instance via media check) */}
      {!isDesktop && (
        <div
          className={cn(
            'relative w-full shrink-0 border-b border-[var(--border)] transition-[height] duration-200',
            mobileMapTall ? 'h-[340px]' : 'h-[210px]',
          )}
        >
          <MapCanvas
            showSelectionPin={false}
            routeGeometry={previewGeometry}
            routeStops={routeDraft.stops}
            onMapClick={handleMapClick}
            bottomPadding={40}
            compactAttribution
          />
          <div className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5">
            {routeDraft.geometry.length >= 2 && (
              <button
                type="button"
                onClick={() => requestCameraFit(routeDraft.geometry)}
                className="rounded-[7px] border border-[var(--border-strong)] glass-panel px-2 py-1 text-[11px] font-medium text-[var(--ink)] cursor-pointer"
              >
                Fit
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMapTall((v) => !v)}
              aria-label="Toggle map size"
              className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--border-strong)] glass-panel text-[var(--ink)] cursor-pointer"
            >
              {mobileMapTall ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
          {routePickMode && (
            <div className="pointer-events-none absolute left-2.5 top-[calc(env(safe-area-inset-top,0px)+8px)] rounded-[7px] border border-[var(--accent-border)] glass-panel px-2.5 py-1 text-[11px] font-medium text-[var(--accent)]">
              Tap map to append stop
            </div>
          )}
        </div>
      )}

      {/* Builder / Saved panel */}
      <div className="flex flex-1 md:flex-none md:w-[340px] lg:w-[400px] min-w-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] overflow-hidden">
        <div className="shrink-0 border-b border-[var(--border)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
              Routes
            </h1>
            <SegmentedControl
              size="sm"
              className="w-[156px]"
              value={subTab}
              onChange={setSubTab}
              options={[
                { label: 'Builder', value: 'builder' },
                { label: `Saved (${routes.length})`, value: 'saved' },
              ]}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scroll-quiet p-4 pb-[88px] md:pb-6 space-y-5">
          {subTab === 'builder' ? (
            <>
              {/* Route name + mode */}
              <div className="space-y-3">
                <input
                  type="text"
                  value={routeDraft.name}
                  onChange={(e) => setRouteDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Route name (optional)"
                  aria-label="Route name"
                  className="h-9 w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-tertiary)] focus:outline-none focus:border-[var(--border-strong)]"
                />
                <SegmentedControl
                  value={routeDraft.mode}
                  onChange={(mode) => setRouteDraft((p) => ({ ...p, mode }))}
                  options={MODE_OPTIONS}
                  className="w-full"
                />
              </div>

              {/* Add stop input + map tap mode */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <SectionLabel>Stops ({routeDraft.stops.length})</SectionLabel>
                  <button
                    type="button"
                    onClick={() => setRoutePickMode(!routePickMode)}
                    className={cn(
                      'inline-flex items-center gap-1 text-[11.5px] font-medium cursor-pointer',
                      routePickMode ? 'text-[var(--accent)]' : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]',
                    )}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{routePickMode ? 'Done tapping map' : 'Tap map to add'}</span>
                  </button>
                </div>

                <SearchBar
                  compact
                  placeholder="Search stop to append"
                  onSelect={(res) => {
                    addStopToDraft({
                      label: res.label,
                      subtitle: res.subtitle,
                      lat: res.lat,
                      lng: res.lng,
                    });
                    setRouteDraft((p) => p);
                  }}
                />

                {/* Ordered stops list */}
                {routeDraft.stops.length === 0 ? (
                  <div className="rounded-[9px] border border-dashed border-[var(--border-strong)] py-7 px-4 text-center">
                    <p className="text-[12.5px] text-[var(--ink-secondary)]">
                      Search above or enable <span className="text-[var(--ink)] font-medium">Tap map to add</span> to place two or more stops.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[9px] border border-[var(--border)] bg-[var(--bg)]/50">
                    {routeDraft.stops.map((stop, idx) => (
                      <li key={stop.id} className="flex items-center gap-2.5 px-3 py-2.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] text-[10px] font-semibold text-[var(--bg)]">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-[var(--ink)]">
                            {stop.label}
                          </p>
                          <p className="truncate font-mono-num text-[10.5px] text-[var(--ink-tertiary)]">
                            {formatCoordPair(stop.lat, stop.lng, 'dd', settings.privacyMaskCoords)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveStop(idx, -1)}
                            aria-label="Move stop up"
                            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-tertiary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === routeDraft.stops.length - 1}
                            onClick={() => moveStop(idx, 1)}
                            aria-label="Move stop down"
                            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-tertiary)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] disabled:opacity-25 cursor-pointer"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeStop(stop.id)}
                            aria-label="Remove stop"
                            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--ink-tertiary)] hover:text-[var(--danger)] hover:bg-[var(--surface-hover)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Distance & ETA summary */}
              {routeDraft.stops.length >= 2 && (
                <div className="rounded-[9px] border border-[var(--border)] bg-[var(--bg)]/60 p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--ink-tertiary)]">
                      {routingBusy
                        ? 'Calculating path…'
                        : routeDraft.geometrySource === 'road'
                          ? 'Road route'
                          : 'Direct estimate'}
                    </span>
                    {routingBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--ink-tertiary)]" />}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="block text-[10.5px] text-[var(--ink-tertiary)]">Distance</span>
                      <span className="font-mono-num text-[15px] font-semibold text-[var(--ink)]">
                        {formatDistance(routeDraft.distanceMeters, settings.distanceUnit)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10.5px] text-[var(--ink-tertiary)]">
                        Est. duration ({simulation.speedMultiplier}×)
                      </span>
                      <span className="font-mono-num text-[15px] font-semibold text-[var(--ink)]">
                        {formatDuration(scaledDurationSec)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {!simRouteActive ? (
                      <Button variant="accent" onClick={handleSimulateDraft} className="flex-1">
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Simulate route</span>
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant={isRunning ? 'secondary' : 'accent'}
                          onClick={isRunning ? pauseSimulation : resumeSimulation}
                          className="flex-1"
                        >
                          {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                          <span>{isRunning ? 'Pause' : 'Resume'}</span>
                        </Button>
                        <Button variant="danger" onClick={() => stopSimulation('manual')}>
                          <Square className="h-3 w-3 fill-current" />
                          <span>Stop</span>
                        </Button>
                      </>
                    )}
                    <Button variant="secondary" size="icon" onClick={handleSave} title="Save route" aria-label="Save route">
                      <Save className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      onClick={() => handleExportGpx(buildDraftRouteObject())}
                      title="Export GPX"
                      aria-label="Export GPX"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Live route playback controls */}
              <div className="space-y-3.5 rounded-[9px] border border-[var(--border)] bg-[var(--bg)]/40 p-3.5">
                <div className="flex items-center justify-between">
                  <SectionLabel>Playback settings</SectionLabel>
                  {simRouteActive && (
                    <span className="font-mono-num text-[11px] text-[var(--accent)]">
                      {formatClock(simulation.elapsedMs)} · {formatBearingCardinal(simulation.bearing)}
                    </span>
                  )}
                </div>

                {simRouteActive && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-mono-num text-[var(--ink-secondary)]">
                      <span>{Math.round(simulation.progress * 100)}%</span>
                      <span>
                        {formatDistance(
                          Math.max(0, simulation.routeTotalMeters - simulation.routeDistanceCoveredMeters),
                          settings.distanceUnit,
                        )}{' '}
                        remaining
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1000}
                      value={Math.round(simulation.progress * 1000)}
                      onChange={(e) => scrubRouteProgress(Number(e.target.value) / 1000)}
                      aria-label="Scrub route progress"
                      className="ghost-range"
                    />
                  </div>
                )}

                <div>
                  <span className="mb-1.5 block text-[11px] text-[var(--ink-secondary)]">Speed</span>
                  <div className="grid grid-cols-6 gap-1">
                    {SPEED_PRESETS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSimulationSpeed(s)}
                        className={cn(
                          'h-7 rounded-[6px] font-mono-num text-[11px] font-medium border cursor-pointer',
                          simulation.speedMultiplier === s
                            ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                            : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)]',
                        )}
                      >
                        {s}×
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[11px] text-[var(--ink-secondary)]">Auto-timeout</span>
                  <div className="grid grid-cols-6 gap-1">
                    {TIMEOUT_PRESETS.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setSimulationTimeout(t.value)}
                        className={cn(
                          'h-7 rounded-[6px] text-[11px] font-medium border cursor-pointer',
                          simulation.timeoutMinutes === t.value
                            ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                            : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)]',
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[12.5px] text-[var(--ink)]">Loop route</span>
                  <ToggleSwitch
                    checked={simulation.loop}
                    onChange={setSimulationLoop}
                    label="Loop route"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] text-[var(--ink)]">Signal jitter (±3 m)</span>
                  <ToggleSwitch
                    checked={simulation.signalJitter}
                    onChange={setSimulationJitter}
                    label="Signal jitter"
                  />
                </div>
              </div>

              {routeDraft.stops.length > 0 && (
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={resetRouteDraft}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Clear draft</span>
                  </Button>
                </div>
              )}
            </>
          ) : routes.length === 0 ? (
            <EmptyState
              icon={<Play className="h-4 w-4" />}
              title="No saved routes"
              description="Build a multi-stop route and save it here for repeat simulations and GPX export."
              action={
                <Button size="sm" onClick={() => setSubTab('builder')}>
                  Create route
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--bg)]/40">
              {routes.map((rt) => (
                <div key={rt.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-[var(--ink)]">{rt.name}</p>
                      <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)] tabular-nums">
                        {MODE_LABEL[rt.mode]} · {rt.stops.length} stops ·{' '}
                        {formatDistance(rt.distanceMeters, settings.distanceUnit)} ·{' '}
                        {formatDuration(rt.durationSeconds)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="accent"
                      onClick={() => {
                        loadRouteIntoDraft(rt);
                        startRouteSimulation(rt);
                        setSubTab('builder');
                      }}
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>Simulate</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        loadRouteIntoDraft(rt);
                        setSubTab('builder');
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleExportGpx(rt)}
                      aria-label="Export GPX"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        deleteRoute(rt.id);
                        notify('Route deleted');
                      }}
                      className="ml-auto text-[var(--ink-tertiary)] hover:text-[var(--danger)]"
                      aria-label="Delete route"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Desktop full-bleed map canvas */}
      {isDesktop && (
        <div className="relative flex-1 min-w-0 h-full">
          <MapCanvas
            showSelectionPin={false}
            routeGeometry={previewGeometry}
            routeStops={routeDraft.stops}
            onMapClick={handleMapClick}
            bottomPadding={64}
          />
          {routePickMode && (
            <div className="pointer-events-none absolute left-4 top-4 rounded-[8px] border border-[var(--accent-border)] glass-panel px-3 py-1.5 text-[12px] font-medium text-[var(--accent)] shadow-[var(--shadow-float)]">
              Click anywhere on the map to append a stop
            </div>
          )}
          {routeDraft.geometry.length >= 2 && (
            <button
              type="button"
              onClick={() => requestCameraFit(routeDraft.geometry)}
              className="absolute right-4 top-4 rounded-[8px] border border-[var(--border-strong)] glass-panel px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] shadow-[var(--shadow-float)] hover:bg-[var(--surface)] cursor-pointer"
            >
              Fit route
            </button>
          )}
        </div>
      )}
    </div>
  );
}
