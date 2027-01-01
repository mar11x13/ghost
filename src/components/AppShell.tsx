import type { ReactNode } from 'react';
import {
  Bookmark,
  Compass,
  LayoutGrid,
  Route,
  SlidersHorizontal,
} from 'lucide-react';
import type { AppTab } from '../types/ghost';
import { useGhost } from '../hooks/useGhostStore';
import { formatClock } from '../lib/geo';
import { GhostLogo } from './GhostLogo';
import { cn } from '../lib/cn';

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof LayoutGrid }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'map', label: 'Map', icon: Compass },
  { id: 'routes', label: 'Routes', icon: Route },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { activeTab, setActiveTab, simulation, toast } = useGhost();
  const simActive = simulation.status === 'running' || simulation.status === 'paused';

  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
      {/* Desktop sidebar rail */}
      <aside className="hidden md:flex w-[196px] lg:w-[228px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]">
        <div className="flex h-14 items-center px-5 border-b border-[var(--border)]">
          <GhostLogo size={20} />
        </div>

        <nav className="flex-1 px-2.5 py-3 space-y-0.5" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={cn(
                  'group flex w-full items-center gap-2.5 rounded-[8px] px-3 h-9 text-[13.5px] font-medium transition-colors duration-150 cursor-pointer',
                  active
                    ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]',
                )}
              >
                <Icon
                  className={cn(
                    'h-[16px] w-[16px] shrink-0 stroke-[1.75]',
                    active ? 'text-[var(--ink)]' : 'text-[var(--ink-tertiary)] group-hover:text-[var(--ink-secondary)]',
                  )}
                />
                <span>{label}</span>
                {id === 'map' && simActive && (
                  <span
                    className={cn(
                      'ml-auto h-1.5 w-1.5 rounded-full',
                      simulation.status === 'running' ? 'bg-[var(--accent)]' : 'bg-[var(--ink-tertiary)]',
                    )}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom sidebar status footer */}
        <div className="border-t border-[var(--border)] px-4 py-3.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-medium uppercase tracking-[0.06em] text-[var(--ink-tertiary)]">
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  simulation.status === 'running'
                    ? 'bg-[var(--accent)]'
                    : simulation.status === 'paused'
                      ? 'bg-[var(--ink-secondary)]'
                      : 'bg-[var(--ink-tertiary)] opacity-50',
                )}
              />
              {simulation.status === 'running'
                ? 'Simulated'
                : simulation.status === 'paused'
                  ? 'Paused'
                  : 'Standby'}
            </span>
            {simActive && (
              <span className="font-mono-num text-[var(--accent)]">
                {formatClock(simulation.elapsedMs)}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-[var(--ink-tertiary)]">
            In-app sandbox. Does not alter iOS system GPS.
          </p>
        </div>
      </aside>

      {/* Main viewport */}
      <main className="relative flex flex-1 min-w-0 flex-col overflow-hidden">
        {children}

        {/* Minimal toast notification (positioned clear of headers on desktop & mobile) */}
        {toast && (
          <div
            role="status"
            className={cn(
              'pointer-events-none fixed left-1/2 z-[70] -translate-x-1/2 md:left-auto md:right-6 md:bottom-6 md:top-auto md:translate-x-0',
              activeTab === 'map'
                ? 'top-[calc(env(safe-area-inset-top,0px)+58px)]'
                : 'bottom-[calc(env(safe-area-inset-bottom,0px)+68px)]',
            )}
          >
            <div
              className={cn(
                'flex items-center gap-2 rounded-[8px] border px-3.5 py-2 text-[12.5px] font-medium shadow-[var(--shadow-float)] glass-panel whitespace-nowrap',
                toast.tone === 'accent'
                  ? 'border-[var(--accent-border)] text-[var(--ink)]'
                  : toast.tone === 'error'
                    ? 'border-[var(--danger)] text-[var(--danger)]'
                    : 'border-[var(--border-strong)] text-[var(--ink)]',
              )}
            >
              {toast.tone === 'accent' && (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              )}
              <span>{toast.text}</span>
            </div>
          </div>
        )}
      </main>

      {/* iPhone bottom tab bar — solid opaque chrome to prevent scroll bleed */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-[var(--border)] solid-chrome safe-pb"
      >
        <div className="grid grid-cols-5 h-[56px]">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer',
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-tertiary)]',
                )}
              >
                <div className="relative">
                  <Icon className={cn('h-[19px] w-[19px]', active ? 'stroke-[2]' : 'stroke-[1.6]')} />
                  {id === 'map' && simActive && (
                    <span className="absolute -right-1 -top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                  )}
                </div>
                <span className="text-[10px] font-medium tracking-[0.01em]">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
