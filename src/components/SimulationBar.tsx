import { Pause, Play, Square } from 'lucide-react';
import { useGhost } from '../hooks/useGhostStore';
import { formatClock } from '../lib/geo';
import { cn } from '../lib/cn';

/**
 * Compact persistent status bar shown only while a simulation is running or paused.
 * Designed like a discreet macOS/iOS live activity strip — zero clutter.
 */
export function SimulationBar({ className }: { className?: string }) {
  const { simulation, pauseSimulation, resumeSimulation, stopSimulation, setActiveTab } = useGhost();

  if (simulation.status !== 'running' && simulation.status !== 'paused') {
    return null;
  }

  const running = simulation.status === 'running';
  const remainingSec =
    simulation.timeoutMinutes > 0
      ? Math.max(0, simulation.timeoutMinutes * 60 - simulation.elapsedMs / 1000)
      : null;

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-[10px] border border-[var(--accent-border)] glass-panel px-3 py-2 shadow-[var(--shadow-float)]',
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <button
        type="button"
        onClick={() => setActiveTab(simulation.kind === 'route' ? 'routes' : 'map')}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
      >
        <span
          className={cn(
            'h-2 w-2 shrink-0 rounded-full',
            running ? 'bg-[var(--accent)]' : 'bg-[var(--ink-tertiary)]',
          )}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)]">
              {running ? 'Simulating' : 'Paused'}
            </span>
            <span className="font-mono-num text-[11px] text-[var(--ink-secondary)]">
              {formatClock(simulation.elapsedMs)}
            </span>
            {remainingSec !== null && (
              <span className="hidden sm:inline font-mono-num text-[10.5px] text-[var(--ink-tertiary)]">
                · {formatClock(remainingSec * 1000)} left
              </span>
            )}
          </div>
          <p className="truncate text-[12.5px] font-medium text-[var(--ink)]">{simulation.label}</p>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={running ? pauseSimulation : resumeSimulation}
          aria-label={running ? 'Pause simulation' : 'Resume simulation'}
          className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-elevated)] cursor-pointer"
        >
          {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => stopSimulation('manual')}
          aria-label="Stop simulation"
          className="flex h-7 w-7 items-center justify-center rounded-[7px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--danger)] cursor-pointer"
        >
          <Square className="h-3 w-3 fill-current" />
        </button>
      </div>
    </div>
  );
}
