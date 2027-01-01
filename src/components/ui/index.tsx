import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] font-medium transition-[background-color,border-color,color,opacity,transform] duration-150 select-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--bg)]',
        size === 'sm' && 'h-8 px-2.5 text-[12.5px]',
        size === 'md' && 'h-9 px-3.5 text-[13px]',
        size === 'icon' && 'h-9 w-9 p-0',
        variant === 'primary' &&
          'bg-[var(--ink)] text-[var(--bg)] hover:opacity-90 border border-transparent',
        variant === 'accent' &&
          'bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-92 border border-transparent font-semibold',
        variant === 'secondary' &&
          'bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]',
        variant === 'ghost' &&
          'bg-transparent text-[var(--ink-secondary)] border border-transparent hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]',
        variant === 'danger' &&
          'bg-[var(--danger-soft)] text-[var(--danger)] border border-transparent hover:opacity-90',
        className,
      )}
    >
      {children}
    </button>
  );
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h3
      className={cn(
        'text-[11px] font-medium uppercase tracking-[0.07em] text-[var(--ink-tertiary)]',
        className,
      )}
    >
      {children}
    </h3>
  );
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  className,
  size = 'md',
}: {
  options: Array<{ label: string; value: T; icon?: ReactNode }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      className={cn(
        'inline-flex items-center rounded-[8px] bg-[var(--surface-elevated)] p-0.5 border border-[var(--border)]',
        className,
      )}
      role="tablist"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'flex-1 inline-flex items-center justify-center gap-1.5 rounded-[6px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap',
              size === 'sm' ? 'h-7 px-2 text-[11.5px]' : 'h-8 px-3 text-[12.5px]',
              active
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-[var(--shadow-hairline)] border border-[var(--border)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)] border border-transparent',
            )}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer disabled:opacity-40',
        checked
          ? 'bg-[var(--accent)] border-transparent'
          : 'bg-[var(--surface-elevated)] border-[var(--border-strong)]',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-150',
          checked ? 'translate-x-[18px]' : 'translate-x-[2px]',
        )}
      />
    </button>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn('h-px w-full bg-[var(--border)]', className)} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-tertiary)]">
        {icon}
      </div>
      <p className="text-[13.5px] font-medium text-[var(--ink)]">{title}</p>
      <p className="mt-1 max-w-[280px] text-[12.5px] leading-relaxed text-[var(--ink-secondary)]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
