import { useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  Download,
  LocateFixed,
  Pause,
  Play,
  Route as RouteIcon,
  Square,
  X,
} from 'lucide-react';
import type { BookmarkCategory } from '../types/ghost';
import { useGhost } from '../hooks/useGhostStore';
import {
  exportPointToGpx,
  formatClock,
  formatCoordPair,
  formatDistance,
  formatSingleCoord,
  haversineMeters,
  parseCoordinateInput,
  SPEED_PRESETS,
  TIMEOUT_PRESETS,
  triggerFileDownload,
} from '../lib/geo';
import { MapCanvas } from '../components/MapCanvas';
import { SearchBar } from '../components/SearchBar';
import { Button, SectionLabel } from '../components/ui';
import { cn } from '../lib/cn';

const CATEGORY_OPTIONS: Array<{ value: BookmarkCategory; label: string }> = [
  { value: 'home', label: 'Home' },
  { value: 'work', label: 'Work' },
  { value: 'school', label: 'School' },
  { value: 'library', label: 'Library' },
  { value: 'custom', label: 'Custom' },
];

export function MapView() {
  const {
    selection,
    simulation,
    settings,
    deviceLocation,
    deviceStatus,
    selectLocation,
    requestCameraFly,
    requestDeviceLocation,
    startPointSimulation,
    pauseSimulation,
    resumeSimulation,
    stopSimulation,
    setSimulationSpeed,
    setSimulationTimeout,
    saveBookmark,
    addStopToDraft,
    setActiveTab,
    notify,
  } = useGhost();

  const [sheetExpanded, setSheetExpanded] = useState(true);
  const [savingOpen, setSavingOpen] = useState(false);
  const [bmLabel, setBmLabel] = useState('');
  const [bmSubtitle, setBmSubtitle] = useState('');
  const [bmCategory, setBmCategory] = useState<BookmarkCategory>('custom');
  const [coordEditOpen, setCoordEditOpen] = useState(false);
  const [coordDraft, setCoordDraft] = useState('');
  const [copied, setCopied] = useState(false);

  const isRunning = simulation.status === 'running';
  const isPaused = simulation.status === 'paused';
  const simActive = isRunning || isPaused;

  const activePos = simActive ? simulation.currentPosition : selection;
  const activeLabel = simActive ? simulation.label : selection.label;
  const activeSubtitle = simActive ? simulation.subtitle : selection.subtitle;

  const offsetMeters = deviceLocation ? haversineMeters(deviceLocation, activePos) : null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${activePos.lat.toFixed(6)}, ${activePos.lng.toFixed(6)}`);
      setCopied(true);
      notify('Coordinates copied');
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      notify('Copy unavailable', 'error');
    }
  };

  const handleCoordJump = () => {
    const parsed = parseCoordinateInput(coordDraft);
    if (!parsed) {
      notify('Enter valid lat, lng coordinates', 'error');
      return;
    }
    selectLocation({
      lat: parsed.lat,
      lng: parsed.lng,
      source: 'search',
      fly: true,
      zoom: 15,
      recordHistory: true,
    });
    setCoordEditOpen(false);
    setCoordDraft('');
  };

  const handleOpenSave = () => {
    setBmLabel(selection.label);
    setBmSubtitle(selection.subtitle ?? '');
    setBmCategory('custom');
    setSavingOpen(true);
  };

  const handleSaveBookmark = (e: React.FormEvent) => {
    e.preventDefault();
    saveBookmark({
      label: bmLabel || selection.label,
      subtitle: bmSubtitle,
      category: bmCategory,
      lat: selection.lat,
      lng: selection.lng,
    });
    setSavingOpen(false);
    notify('Saved to bookmarks', 'accent');
  };

  const handleAddToRoute = () => {
    addStopToDraft({
      label: selection.label,
      subtitle: selection.subtitle,
      lat: selection.lat,
      lng: selection.lng,
    });
    notify(`Added "${selection.label}" to route`);
    setActiveTab('routes');
  };

  const handleGpx = () => {
    const slug = activeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'pin';
    triggerFileDownload(
      exportPointToGpx(activeLabel, activePos.lat, activePos.lng),
      `ghost-${slug}.gpx`,
      'application/gpx+xml',
    );
    notify('Exported GPX waypoint');
  };

  const inspectorContent = (
    <div className="space-y-4">
      {/* Title + status row */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.08em]',
                simActive ? 'text-[var(--accent)]' : 'text-[var(--ink-tertiary)]',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isRunning ? 'bg-[var(--accent)]' : isPaused ? 'bg-[var(--ink-secondary)]' : 'bg-[var(--ink-tertiary)]',
                )}
              />
              {isRunning ? 'Simulating' : isPaused ? 'Paused' : 'Target pin'}
            </span>
            {simActive && (
              <span className="font-mono-num text-[11px] text-[var(--ink-secondary)]">
                {formatClock(simulation.elapsedMs)}
              </span>
            )}
          </div>
          <h2 className="mt-1 truncate text-[16px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
            {activeLabel}
          </h2>
          {activeSubtitle && (
            <p className="mt-0.5 truncate text-[12.5px] text-[var(--ink-secondary)]">
              {activeSubtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSheetExpanded((v) => !v)}
          aria-label={sheetExpanded ? 'Collapse details' : 'Expand details'}
          className="md:hidden flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border)] text-[var(--ink-secondary)] cursor-pointer"
        >
          {sheetExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </button>
      </div>

      {/* Primary action row */}
      <div className="flex items-center gap-2">
        {!simActive ? (
          <Button variant="accent" onClick={() => startPointSimulation()} className="flex-1">
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Simulate here</span>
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
        <Button variant="secondary" size="icon" onClick={handleOpenSave} title="Save bookmark" aria-label="Save bookmark">
          <BookmarkPlus className="h-4 w-4" />
        </Button>
        <Button variant="secondary" size="icon" onClick={handleCopy} title="Copy coordinates" aria-label="Copy coordinates">
          {copied ? <Check className="h-4 w-4 text-[var(--accent)]" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>

      {/* Expanded details */}
      <div className={cn('space-y-4', !sheetExpanded && 'hidden md:block')}>
        {/* Coordinates table */}
        <div className="rounded-[9px] border border-[var(--border)] bg-[var(--bg)]/60 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--ink-tertiary)]">
              Coordinates
            </span>
            <button
              type="button"
              onClick={() => {
                setCoordDraft(`${selection.lat.toFixed(6)}, ${selection.lng.toFixed(6)}`);
                setCoordEditOpen((v) => !v);
              }}
              className="text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              {coordEditOpen ? 'Cancel' : 'Edit'}
            </button>
          </div>

          {coordEditOpen ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={coordDraft}
                onChange={(e) => setCoordDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCoordJump()}
                placeholder="37.7749, -122.4194"
                className="h-8 flex-1 min-w-0 rounded-[7px] border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 font-mono-num text-[12px] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
              <Button size="sm" variant="primary" onClick={handleCoordJump}>
                Go
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="block text-[10px] uppercase tracking-[0.06em] text-[var(--ink-tertiary)]">
                  Lat
                </span>
                <span className="mt-0.5 block font-mono-num text-[12.5px] text-[var(--ink)]">
                  {formatSingleCoord(activePos.lat, 'lat', settings.coordFormat, settings.privacyMaskCoords)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] uppercase tracking-[0.06em] text-[var(--ink-tertiary)]">
                  Lng
                </span>
                <span className="mt-0.5 block font-mono-num text-[12.5px] text-[var(--ink)]">
                  {formatSingleCoord(activePos.lng, 'lng', settings.coordFormat, settings.privacyMaskCoords)}
                </span>
              </div>
            </div>
          )}

          {deviceLocation && offsetMeters !== null && (
            <div className="mt-2.5 border-t border-[var(--border)] pt-2 flex items-center justify-between text-[11px] text-[var(--ink-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--device-ink)]" />
                Offset from device GPS
              </span>
              <span className="font-mono-num text-[var(--ink)]">
                {formatDistance(offsetMeters, settings.distanceUnit)}
              </span>
            </div>
          )}
        </div>

        {/* Inline simulation tuning when active */}
        {simActive && (
          <div className="space-y-3 rounded-[9px] border border-[var(--border)] bg-[var(--bg)]/60 p-3">
            {simulation.kind === 'route' && (
              <div>
                <SectionLabel className="mb-1.5">Speed multiplier</SectionLabel>
                <div className="grid grid-cols-6 gap-1">
                  {SPEED_PRESETS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSimulationSpeed(s)}
                      className={cn(
                        'h-7 rounded-[6px] font-mono-num text-[11px] font-medium border cursor-pointer transition-colors',
                        simulation.speedMultiplier === s
                          ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                          : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)] hover:text-[var(--ink)]',
                      )}
                    >
                      {s}×
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <SectionLabel className="mb-1.5">Auto-timeout</SectionLabel>
              <div className="grid grid-cols-6 gap-1">
                {TIMEOUT_PRESETS.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setSimulationTimeout(t.value)}
                    className={cn(
                      'h-7 rounded-[6px] text-[11px] font-medium border cursor-pointer transition-colors',
                      simulation.timeoutMinutes === t.value
                        ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                        : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)] hover:text-[var(--ink)]',
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Secondary actions */}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={handleAddToRoute}>
            <RouteIcon className="h-3.5 w-3.5" />
            <span>Add to route</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={handleGpx}>
            <Download className="h-3.5 w-3.5" />
            <span>Export GPX</span>
          </Button>
        </div>

        {/* Save bookmark inline form */}
        {savingOpen && (
          <form
            onSubmit={handleSaveBookmark}
            className="space-y-3 rounded-[9px] border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3"
          >
            <div className="flex items-center justify-between">
              <SectionLabel>Save location</SectionLabel>
              <button
                type="button"
                onClick={() => setSavingOpen(false)}
                className="text-[var(--ink-tertiary)] hover:text-[var(--ink)] cursor-pointer"
                aria-label="Close"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              type="text"
              value={bmLabel}
              onChange={(e) => setBmLabel(e.target.value)}
              placeholder="Label (e.g. Home, Studio)"
              required
              className="h-9 w-full rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
            <input
              type="text"
              value={bmSubtitle}
              onChange={(e) => setBmSubtitle(e.target.value)}
              placeholder="Note or neighborhood (optional)"
              className="h-9 w-full rounded-[7px] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
            <div className="flex flex-wrap gap-1">
              {CATEGORY_OPTIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setBmCategory(c.value)}
                  className={cn(
                    'h-7 rounded-[6px] px-2.5 text-[11.5px] font-medium border cursor-pointer',
                    bmCategory === c.value
                      ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                      : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)]',
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setSavingOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="primary">
                Save
              </Button>
            </div>
          </form>
        )}

        <p className="text-[11px] leading-relaxed text-[var(--ink-tertiary)]">
          Tap anywhere or drag the pin to reposition.{' '}
          {formatCoordPair(activePos.lat, activePos.lng, settings.coordFormat, settings.privacyMaskCoords)} stays inside GHOST.
        </p>
      </div>
    </div>
  );

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      {/* Desktop left inspector sidebar */}
      <aside className="hidden md:flex w-[312px] lg:w-[360px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] z-10">
        <div className="p-4 border-b border-[var(--border)] space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">Map</h1>
            <button
              type="button"
              onClick={requestDeviceLocation}
              disabled={deviceStatus === 'locating'}
              className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              <LocateFixed className="h-3.5 w-3.5 text-[var(--device-ink)]" />
              <span>{deviceStatus === 'locating' ? 'Reading…' : 'Device GPS'}</span>
            </button>
          </div>
          <SearchBar
            onSelect={(res) => {
              selectLocation({
                lat: res.lat,
                lng: res.lng,
                label: res.kind === 'coordinate' ? undefined : res.label,
                subtitle: res.kind === 'coordinate' ? undefined : res.subtitle,
                source: res.kind === 'bookmark' ? 'bookmark' : 'search',
                fly: true,
                zoom: 15,
                recordHistory: true,
              });
            }}
          />
        </div>
        <div className="flex-1 overflow-y-auto scroll-quiet p-4">{inspectorContent}</div>
      </aside>

      {/* Full-bleed Map canvas */}
      <div className="relative flex-1 min-w-0 h-full">
        <MapCanvas
          showBookmarks
          bottomPadding={260}
          onMapClick={(lat, lng) => {
            selectLocation({ lat, lng, source: 'map', recordHistory: false });
          }}
          onPinDragEnd={(lat, lng) => {
            selectLocation({ lat, lng, source: 'map', recordHistory: true });
          }}
        />

        {/* Mobile floating search bar */}
        <div className="md:hidden absolute left-3 right-3 top-[calc(env(safe-area-inset-top,0px)+10px)] z-20 flex items-center gap-2">
          <div className="flex-1 min-w-0 shadow-[var(--shadow-float)] rounded-[10px]">
            <SearchBar
              compact
              onSelect={(res) => {
                selectLocation({
                  lat: res.lat,
                  lng: res.lng,
                  label: res.kind === 'coordinate' ? undefined : res.label,
                  subtitle: res.kind === 'coordinate' ? undefined : res.subtitle,
                  source: res.kind === 'bookmark' ? 'bookmark' : 'search',
                  fly: true,
                  zoom: 15,
                  recordHistory: true,
                });
              }}
            />
          </div>
        </div>

        {/* Floating map utilities (recenter & device GPS) */}
        <div className="absolute right-3 top-[calc(env(safe-area-inset-top,0px)+60px)] md:top-4 z-20 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => requestCameraFly(activePos, 15)}
            aria-label="Center on target pin"
            title="Center on target"
            className="flex h-9 w-9 items-center justify-center rounded-[9px] border border-[var(--border-strong)] glass-panel text-[var(--ink)] shadow-[var(--shadow-float)] hover:bg-[var(--surface)] cursor-pointer"
          >
            <Crosshair className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={requestDeviceLocation}
            aria-label="Show actual device GPS"
            title="Compare actual device GPS"
            className="flex h-9 w-9 items-center justify-center rounded-[9px] border border-[var(--border-strong)] glass-panel text-[var(--device-ink)] shadow-[var(--shadow-float)] hover:bg-[var(--surface)] cursor-pointer"
          >
            <LocateFixed className="h-4 w-4" />
          </button>
        </div>

        {/* Discreet legend dot indicator */}
        <div className="hidden lg:flex items-center gap-3 absolute left-3 bottom-3 z-10 rounded-[7px] border border-[var(--border)] glass-panel px-2.5 py-1 text-[10.5px] text-[var(--ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
            Simulated
          </span>
          {deviceLocation && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--device-ink)]" />
              Device GPS
            </span>
          )}
        </div>

        {/* Mobile bottom sheet inspector */}
        <div className="md:hidden fixed left-2.5 right-2.5 bottom-[calc(env(safe-area-inset-bottom,0px)+64px)] z-30 max-h-[55dvh] overflow-y-auto scroll-quiet rounded-[12px] border border-[var(--border-strong)] bg-[var(--surface)] p-4 shadow-[var(--shadow-float)]">
          {inspectorContent}
        </div>
      </div>
    </div>
  );
}
