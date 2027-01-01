import { useRef, useState } from 'react';
import {
  Download,
  Monitor,
  Moon,
  Share,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useGhost } from '../hooks/useGhostStore';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { SPEED_PRESETS, TIMEOUT_PRESETS, triggerFileDownload } from '../lib/geo';
import { GhostLogo } from '../components/GhostLogo';
import {
  Button,
  SectionLabel,
  SegmentedControl,
  ToggleSwitch,
} from '../components/ui';
import { cn } from '../lib/cn';

function SettingRow({
  title,
  description,
  control,
}: {
  title: string;
  description?: string;
  control: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-[13.5px] font-medium text-[var(--ink)]">{title}</p>
        {description && (
          <p className="mt-0.5 text-[12px] leading-snug text-[var(--ink-secondary)]">{description}</p>
        )}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

export function SettingsView() {
  const {
    settings,
    bookmarks,
    routes,
    history,
    deviceLocation,
    updateSettings,
    clearDeviceLocation,
    clearHistory,
    exportAllJson,
    importAllJson,
    resetAllData,
    notify,
  } = useGhost();

  const { canPromptInstall, isInstalled, isIos, promptInstall } = useInstallPrompt();
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(exportAllJson(), `ghost-backup-${stamp}.json`, 'application/json');
    notify('Backup exported');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const ok = importAllJson(text);
      if (!ok) notify('Invalid GHOST backup file', 'error');
    } catch {
      notify('Could not read file', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="h-full overflow-y-auto scroll-quiet pb-[76px] md:pb-8 view-enter">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] solid-chrome safe-pt">
        <div className="mx-auto flex h-14 max-w-3xl items-center px-4 sm:px-6 lg:px-8">
          <h1 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--ink)]">
            Settings
          </h1>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-7">
        {/* Appearance */}
        <section className="space-y-2.5">
          <SectionLabel>Appearance</SectionLabel>
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
            <SettingRow
              title="Theme"
              description="Matches system appearance or locks Light / Dark mode."
              control={
                <SegmentedControl
                  size="sm"
                  value={settings.theme}
                  onChange={(theme) => updateSettings({ theme })}
                  options={[
                    { label: 'Dark', value: 'dark', icon: <Moon className="h-3 w-3" /> },
                    { label: 'Light', value: 'light', icon: <Sun className="h-3 w-3" /> },
                    { label: 'Auto', value: 'system', icon: <Monitor className="h-3 w-3" /> },
                  ]}
                />
              }
            />
            <SettingRow
              title="Map style"
              description="Free OpenStreetMap-compatible tiles with automatic offline fallback."
              control={
                <SegmentedControl
                  size="sm"
                  value={settings.mapStyle}
                  onChange={(mapStyle) => updateSettings({ mapStyle })}
                  options={[
                    { label: 'Auto', value: 'auto' },
                    { label: 'Dark', value: 'dark' },
                    { label: 'Light', value: 'light' },
                    { label: 'OSM', value: 'osm' },
                  ]}
                />
              }
            />
            <SettingRow
              title="Coordinate format"
              control={
                <SegmentedControl
                  size="sm"
                  value={settings.coordFormat}
                  onChange={(coordFormat) => updateSettings({ coordFormat })}
                  options={[
                    { label: 'Decimal', value: 'dd' },
                    { label: 'DMS', value: 'dms' },
                  ]}
                />
              }
            />
            <SettingRow
              title="Distance units"
              control={
                <SegmentedControl
                  size="sm"
                  value={settings.distanceUnit}
                  onChange={(distanceUnit) => updateSettings({ distanceUnit })}
                  options={[
                    { label: 'Metric (km)', value: 'km' },
                    { label: 'Imperial (mi)', value: 'mi' },
                  ]}
                />
              }
            />
          </div>
        </section>

        {/* Simulation defaults */}
        <section className="space-y-2.5">
          <SectionLabel>Simulation defaults</SectionLabel>
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
            <SettingRow
              title="Default speed"
              control={
                <div className="flex gap-1">
                  {SPEED_PRESETS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => updateSettings({ defaultSpeed: s })}
                      className={cn(
                        'h-7 min-w-[36px] rounded-[6px] px-1.5 font-mono-num text-[11px] font-medium border cursor-pointer',
                        settings.defaultSpeed === s
                          ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                          : 'bg-[var(--bg)] text-[var(--ink-secondary)] border-[var(--border)]',
                      )}
                    >
                      {s}×
                    </button>
                  ))}
                </div>
              }
            />
            <SettingRow
              title="Auto-timeout"
              description="Automatically stop simulations after this duration."
              control={
                <div className="flex gap-1">
                  {TIMEOUT_PRESETS.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => updateSettings({ autoTimeoutMinutes: t.value })}
                      className={cn(
                        'h-7 min-w-[34px] rounded-[6px] px-1.5 text-[11px] font-medium border cursor-pointer',
                        settings.autoTimeoutMinutes === t.value
                          ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                          : 'bg-[var(--bg)] text-[var(--ink-secondary)] border-[var(--border)]',
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              }
            />
            <SettingRow
              title="Loop routes by default"
              control={
                <ToggleSwitch
                  checked={settings.loopRouteDefault}
                  onChange={(loopRouteDefault) => updateSettings({ loopRouteDefault })}
                  label="Loop routes by default"
                />
              }
            />
            <SettingRow
              title="Subtle signal jitter"
              description="Adds small realistic coordinate drift (±3–4 m) for app testing."
              control={
                <ToggleSwitch
                  checked={settings.signalJitter}
                  onChange={(signalJitter) => updateSettings({ signalJitter })}
                  label="Subtle signal jitter"
                />
              }
            />
            <SettingRow
              title="Pause when tab is hidden"
              control={
                <ToggleSwitch
                  checked={settings.pauseOnHidden}
                  onChange={(pauseOnHidden) => updateSettings({ pauseOnHidden })}
                  label="Pause when tab is hidden"
                />
              }
            />
          </div>
        </section>

        {/* Privacy & honest platform scope */}
        <section className="space-y-2.5">
          <SectionLabel>Privacy & platform scope</SectionLabel>
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
            <SettingRow
              title="Mask coordinates on screen"
              description="Obscures numeric lat/lng values in lists and cards for screen-sharing."
              control={
                <ToggleSwitch
                  checked={settings.privacyMaskCoords}
                  onChange={(privacyMaskCoords) => updateSettings({ privacyMaskCoords })}
                  label="Mask coordinates on screen"
                />
              }
            />
            <SettingRow
              title="Automatic reverse geocoding"
              description="Sends pinned coordinates to Photon/OSM to resolve street names."
              control={
                <ToggleSwitch
                  checked={settings.autoReverseGeocode}
                  onChange={(autoReverseGeocode) => updateSettings({ autoReverseGeocode })}
                  label="Automatic reverse geocoding"
                />
              }
            />
            {deviceLocation && (
              <SettingRow
                title="Cached device GPS reading"
                description="Clear the opt-in device comparison coordinate from memory."
                control={
                  <Button size="sm" variant="secondary" onClick={clearDeviceLocation}>
                    Clear reading
                  </Button>
                }
              />
            )}
            <div className="flex items-start gap-3 px-4 py-4 bg-[var(--bg)]/50">
              <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent)]" />
              <div className="space-y-1 text-[12px] leading-relaxed text-[var(--ink-secondary)]">
                <p className="font-medium text-[var(--ink)]">
                  Web sandbox boundary (iOS & Safari)
                </p>
                <p>
                  No web app or PWA can override iOS system GPS or modify external apps such as Find My or Life360. GHOST keeps all simulations isolated inside the app. For legitimate native iOS location testing, export any pin or route as a <span className="font-mono-num text-[var(--ink)]">.gpx</span> file and load it in Xcode Simulator.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Data Management */}
        <section className="space-y-2.5">
          <SectionLabel>Data management</SectionLabel>
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-center justify-between px-4 py-3.5 text-[13px]">
              <span className="text-[var(--ink-secondary)]">Stored locally in IndexedDB</span>
              <span className="font-mono-num text-[12px] text-[var(--ink)]">
                {bookmarks.length} saved · {routes.length} routes · {history.length} events
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" onClick={handleExport}>
                  <Download className="h-3.5 w-3.5" />
                  <span>Export JSON</span>
                </Button>
                <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import JSON</span>
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImport}
                  className="hidden"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={history.length === 0}
                  onClick={clearHistory}
                >
                  Clear history
                </Button>
              </div>
              {!confirmReset ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmReset(true)}
                  className="text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Reset data</span>
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setConfirmReset(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      await resetAllData();
                      setConfirmReset(false);
                    }}
                  >
                    Confirm reset
                  </Button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Install on iPhone & App Info */}
        <section className="space-y-2.5">
          <SectionLabel>Install & about</SectionLabel>
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Smartphone className="h-4 w-4 text-[var(--ink-secondary)]" />
                  <p className="text-[13.5px] font-medium text-[var(--ink)]">
                    {isInstalled ? 'Installed on device' : 'Add GHOST to Home Screen'}
                  </p>
                </div>
                {canPromptInstall && !isInstalled && (
                  <Button size="sm" variant="accent" onClick={promptInstall}>
                    Install
                  </Button>
                )}
              </div>
              {!isInstalled && (
                <ol className="space-y-1.5 text-[12.5px] leading-relaxed text-[var(--ink-secondary)] list-decimal list-inside">
                  <li>
                    {isIos ? 'You are on iOS — open in Safari.' : 'Open GHOST in Safari on your iPhone.'}
                  </li>
                  <li>
                    Tap the <Share className="inline h-3.5 w-3.5 mx-0.5 align-text-bottom text-[var(--ink)]" /> Share button in the browser bar.
                  </li>
                  <li>
                    Choose <span className="font-medium text-[var(--ink)]">Add to Home Screen</span> and confirm.
                  </li>
                </ol>
              )}
            </div>

            <div className="flex items-center justify-between px-4 py-4">
              <GhostLogo size={18} />
              <div className="text-right">
                <p className="font-mono-num text-[11.5px] text-[var(--ink-secondary)]">v1.0.0</p>
                <p className="text-[11px] text-[var(--ink-tertiary)]">
                  Map data © OpenStreetMap contributors · CARTO
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
