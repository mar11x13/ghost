import { cn } from '../lib/cn';

interface GhostLogoProps {
  size?: number;
  withWordmark?: boolean;
  className?: string;
}

export function GhostMark({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <path
        d="M27.6 12.1A11.8 11.8 0 1 0 27.6 23.9"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M22.4 13.7A6.4 6.4 0 1 0 22.4 22.3"
        stroke="currentColor"
        strokeOpacity="0.4"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <line
        x1="22.8"
        y1="18"
        x2="31"
        y2="18"
        stroke="var(--accent)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="18" cy="18" r="2.7" fill="var(--accent)" />
    </svg>
  );
}

export function GhostLogo({ size = 22, withWordmark = true, className }: GhostLogoProps) {
  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <GhostMark size={size} className="text-[var(--ink)]" />
      {withWordmark && (
        <span className="text-[13.5px] font-semibold tracking-[0.14em] text-[var(--ink)]">
          GHOST
        </span>
      )}
    </div>
  );
}
