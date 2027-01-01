import { useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Crosshair,
  Download,
  Home,
  BookOpen,
  Briefcase,
  GraduationCap,
  MapPin,
  Pause,
  Play,
  Square,
  LocateFixed,
  Route as RouteIcon,
} from 'lucide-react';
import { useGhost } from '../hooks/useGhostStore';
import {
  exportPointToGpx,
  formatClock,
  formatCoordPair,
  formatDistance,
  formatDuration,
  formatRelativeTime,
  haversineMeters,
  MODE_LABEL,
  triggerFileDownload,
} from '../lib/geo';
import { MapCanvas } from '../components/MapCanvas';
import { GhostLogo } from '../components/GhostLogo';
import { Button, EmptyState, SectionLabel } from '../components/ui';
import { cn } from '../lib/cn';
import type { BookmarkCategory } from '../types/ghost';

export function categoryIcon(category: BookmarkCategory) {
  switch (category) {
    case 'home':
      return Home;
    case 'work':
      return Briefcase;
    case 'school':
      return GraduationCap;
    case 'library':
      return BookOpen;
    default:
      return MapPin;
  }
}

export function OverviewView() {
  const {
    selection,
    simulation,
    bookmarks,
    routes,
    history,
    settings,
    deviceLocation,
    deviceStatus,
    deviceError,
    setActiveTab,
    selectLocation,
    startPointSimulation,
    pauseSimulation,
    resumeSimulation,
    stopSimulation,
    requestDeviceLocation,
    notify,
  } = useGhost();

  const [copied, setCopied] = useState(false);

  const isRunning = simulation.status === 'running';
  const isPaused = simulation.status === 'paused';
  const simActive = isRunning || isPaused;

  const displayPos = simActive ? simulation.currentPosition : selection;
  const displayLabel = simActive ? simulation.label : selection.label;
  const displaySubtitle = simActive ? simulation.subtitle : selection.subtitle;

  const coordText = formatCoordPair(
    displayPos.lat,
    displayPos.lng,
    settings.coordFormat,
    settings.privacyMaskCoords,
  );

  const offsetMeters = deviceLocation
    ? haversineMeters(deviceLocation, displayPos)
    : null;

  const remainingTimeoutSec =
    simActive && simulation.timeoutMinutes > 0
      ? Math.max(0, simulation.timeoutMinutes * 60 - simulation.elapsedMs / 1000)
      : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${displayPos.lat.toFixed(6)}, ${displayPos.lng.toFixed(6)}`);
      setCopied(true);
      notify('Coordinates copied');
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      notify('Copy unavailable', 'error');
    }
  };

  const handleGpx = () => {
    const safeName = displayLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'location';
    triggerFileDownload(
      exportPointToGpx(displayLabel, displayPos.lat, displayPos.lng),
      `ghost-${safeName}.gpx`,
      'application/gpx+xml',
    );
    notify('Exported GPX waypoint');
  };

  return (
    <div className="h-full overflow-y-auto scroll-quiet pb-[76px] md:pb-8 view-enter">
      {/* Top header */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] solid-chrome safe-pt">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="md:hidden">
              <GhostLogo size={19} />
            </div>
            <h1 className="hidden md:block text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
              Overview
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.07em]',
                isRunning
                  ? 'text-[var(--accent)]'
                  : isPaused
                    ? 'text-[var(--ink-secondary)]'
                    : 'text-[var(--ink-tertiary)]',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isRunning
                    ? 'bg-[var(--accent)]'
                    : isPaused
                      ? 'bg-[var(--ink-secondary)]'
                      : 'bg-[var(--ink-tertiary)] opacity-60',
                )}
              />
              {isRunning ? 'Simulated' : isPaused ? 'Paused' : 'Standby'}
            </span>
            {simActive && (
              <span className="font-mono-num text-[12px] text-[var(--ink)]">
                {formatClock(simulation.elapsedMs)}
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-7">
        {/* Primary operational band */}
        <section className="overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Live map preview */}
            <div className="relative h-[220px] sm:h-[260px] lg:h-auto lg:min-h-[280px] lg:col-span-6 border-b lg:border-b-0 lg:border-r border-[var(--border)]">
              <MapCanvas interactive={false} compactAttribution initialZoom={13.2} />
              <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-[7px] border border-[var(--border)] glass-panel px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--ink)]">
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    simActive ? 'bg-[var(--accent)]' : 'bg-[var(--ink-tertiary)]',
                  )}
                />
                {simActive
                  ? simulation.kind === 'route'
                    ? `Sim · ${MODE_LABEL[simulation.mode]}`
                    : 'Sim · Point'
                  : 'Preview'}
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('map')}
                className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-[7px] border border-[var(--border-strong)] glass-panel px-2.5 py-1.5 text-[12px] font-medium text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer transition-colors"
              >
                <span>Open map</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Control & readout column */}
            <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-6 space-y-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <SectionLabel>
                      {simActive ? 'Active simulated location' : 'Selected target'}
                    </SectionLabel>
                    <h2 className="mt-1.5 truncate text-[19px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                      {displayLabel}
                    </h2>
                    {displaySubtitle && (
                      <p className="mt-0.5 truncate text-[13px] text-[var(--ink-secondary)]">
                        {displaySubtitle}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={handleCopy}
                      aria-label="Copy coordinates"
                      className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleGpx}
                      aria-label="Export GPX"
                      title="Export GPX for Xcode Simulator"
                      className="flex h-8 w-8 items-center justify-center rounded-[7px] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Coordinate + session telemetry hairline grid */}
                <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-[var(--border)] pt-4">
                  <div className="col-span-2 sm:col-span-1">
                    <span className="block text-[10.5px] uppercase tracking-[0.06em] text-[var(--ink-tertiary)]">
                      Coordinates
                    </span>
                    <span className="mt-0.5 block font-mono-num text-[12.5px] text-[var(--ink)] truncate">
                      {coordText}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10.5px] uppercase tracking-[0.06em] text-[var(--ink-tertiary)]">
                      Session
                    </span>
                    <span className="mt-0.5 block font-mono-num text-[12.5px] text-[var(--ink)]">
                      {simActive ? formatClock(simulation.elapsedMs) : '00:00'}
                      {remainingTimeoutSec !== null && (
                        <span className="ml-1.5 text-[11px] text-[var(--ink-tertiary)]">
                          / -{formatClock(remainingTimeoutSec * 1000)}
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Route progress when simulating a route */}
                {simActive && simulation.kind === 'route' && (
                  <div className="mt-4 pt-3 border-t border-[var(--border)]">
                    <div className="flex items-center justify-between text-[11.5px] text-[var(--ink-secondary)]">
                      <span>
                        {MODE_LABEL[simulation.mode]} · {simulation.speedMultiplier}×
                      </span>
                      <span className="font-mono-num">
                        {Math.round(simulation.progress * 100)}% ·{' '}
                        {formatDistance(simulation.routeDistanceCoveredMeters, settings.distanceUnit)} /{' '}
                        {formatDistance(simulation.routeTotalMeters, settings.distanceUnit)}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-elevated)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-150"
                        style={{ width: `${Math.min(100, simulation.progress * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Primary controls */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!simActive ? (
                  <>
                    <Button variant="accent" onClick={() => startPointSimulation()} className="flex-1 sm:flex-none">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Start simulation</span>
                    </Button>
                    <Button variant="secondary" onClick={() => setActiveTab('routes')}>
                      <RouteIcon className="h-3.5 w-3.5" />
                      <span>Build route</span>
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant={isRunning ? 'secondary' : 'accent'}
                      onClick={isRunning ? pauseSimulation : resumeSimulation}
                      className="flex-1 sm:flex-none"
                    >
                      {isRunning ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Resume</span>
                        </>
                      )}
                    </Button>
                    <Button variant="danger" onClick={() => stopSimulation('manual')}>
                      <Square className="h-3 w-3 fill-current" />
                      <span>Stop</span>
                    </Button>
                  </>
                )}
                <div className="ml-auto hidden sm:block">
                  <Button variant="ghost" size="sm" onClick={() => setActiveTab('map')}>
                    <Crosshair className="h-3.5 w-3.5" />
                    <span>Adjust pin</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* Honest Device GPS vs Simulation strip */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-[var(--border)] bg-[var(--bg)]/50 px-5 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <LocateFixed className="h-4 w-4 shrink-0 text-[var(--device-ink)]" />
              <div className="min-w-0 text-[12px]">
                {deviceLocation ? (
                  <p className="text-[var(--ink-secondary)] truncate">
                    <span className="font-medium text-[var(--ink)]">Device GPS:</span>{' '}
                    <span className="font-mono-num">
                      {formatCoordPair(
                        deviceLocation.lat,
                        deviceLocation.lng,
                        settings.coordFormat,
                        settings.privacyMaskCoords,
                      )}
                    </span>
                    {offsetMeters !== null && (
                      <span className="ml-2 text-[var(--ink-tertiary)]">
                        · offset {formatDistance(offsetMeters, settings.distanceUnit)}
                      </span>
                    )}
                  </p>
                ) : (
                  <p className="text-[var(--ink-secondary)]">
                    {deviceError || 'In-app simulation only. Device GPS stays unaffected by this web app.'}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={requestDeviceLocation}
              disabled={deviceStatus === 'locating'}
              className="self-start sm:self-auto shrink-0 text-[12px] font-medium text-[var(--ink)] underline underline-offset-4 decoration-[var(--border-strong)] hover:decoration-[var(--ink)] cursor-pointer disabled:opacity-50"
            >
              {deviceStatus === 'locating'
                ? 'Reading GPS…'
                : deviceLocation
                  ? 'Refresh device GPS'
                  : 'Compare device GPS'}
            </button>
          </div>
        </section>

        {/* Secondary asymmetric split: Saved Locations & Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
          {/* Saved locations */}
          <section className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <SectionLabel>Saved locations</SectionLabel>
              <button
                type="button"
                onClick={() => setActiveTab('saved')}
                className="text-[12px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
              >
                Manage
              </button>
            </div>

            {bookmarks.length === 0 ? (
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
                <EmptyState
                  icon={<Bookmark className="h-4 w-4" />}
                  title="No saved locations"
                  description="Pin a coordinate on the map or add shortcuts for Home, Work, and testing spots."
                  action={
                    <Button size="sm" onClick={() => setActiveTab('saved')}>
                      Add location
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
                {bookmarks.slice(0, 5).map((bm) => {
                  const Icon = categoryIcon(bm.category);
                  const isCurrent =
                    Math.abs(selection.lat - bm.lat) < 0.0001 &&
                    Math.abs(selection.lng - bm.lng) < 0.0001;
                  return (
                    <button
                      key={bm.id}
                      type="button"
                      onClick={() => {
                        selectLocation({
                          lat: bm.lat,
                          lng: bm.lng,
                          label: bm.label,
                          subtitle: bm.subtitle,
                          source: 'bookmark',
                          fly: true,
                          recordHistory: true,
                        });
                        setActiveTab('map');
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-hover)] cursor-pointer"
                    >
                      <span
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border',
                          isCurrent
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)]',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-medium text-[var(--ink)]">
                            {bm.label}
                          </span>
                          {bm.isPreset && (
                            <span className="text-[10px] uppercase tracking-[0.06em] text-[var(--ink-tertiary)]">
                              Preset
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[12px] text-[var(--ink-secondary)]">
                          {bm.subtitle || formatCoordPair(bm.lat, bm.lng, settings.coordFormat, settings.privacyMaskCoords)}
                        </span>
                      </span>
                      <span className="hidden sm:block shrink-0 font-mono-num text-[11px] text-[var(--ink-tertiary)]">
                        {formatCoordPair(bm.lat, bm.lng, 'dd', settings.privacyMaskCoords)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Quick route entry */}
            {routes.length > 0 && (
              <div className="pt-2">
                <SectionLabel className="mb-2">Quick route</SectionLabel>
                <div className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium text-[var(--ink)]">
                      {routes[0].name}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[var(--ink-secondary)] tabular-nums">
                      {routes[0].stops.length} stops · {formatDistance(routes[0].distanceMeters, settings.distanceUnit)} · {formatDuration(routes[0].durationSeconds)}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => setActiveTab('routes')}>
                    Open
                  </Button>
                </div>
              </div>
            )}
          </section>

          {/* Recent activity */}
          <section className="lg:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <SectionLabel>Recent activity</SectionLabel>
              <span className="text-[11.5px] text-[var(--ink-tertiary)] tabular-nums">
                {history.length} {history.length === 1 ? 'event' : 'events'}
              </span>
            </div>

            <div className="overflow-hidden rounded-[10px] border border-[var(--border)] bg-[var(--surface)]">
              {history.length === 0 ? (
                <EmptyState
                  icon={<Crosshair className="h-4 w-4" />}
                  title="No session activity yet"
                  description="Locations you select, bookmarks you edit, and simulations you run will appear here locally."
                />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {history.slice(0, 6).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[var(--ink)]">
                          {item.label}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-[var(--ink-secondary)]">
                          {item.detail}
                          {typeof item.durationSeconds === 'number' &&
                            ` · ${formatDuration(item.durationSeconds)}`}
                          {typeof item.distanceMeters === 'number' &&
                            ` · ${formatDistance(item.distanceMeters, settings.distanceUnit)}`}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-[var(--ink-tertiary)] tabular-nums">
                        {formatRelativeTime(item.timestamp)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
