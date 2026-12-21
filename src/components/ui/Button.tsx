import React from 'react';

export type ShamataButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ShamataButtonSize = 'xs' | 'sm' | 'md';
export type ShamataStatusDot = 'info' | 'success' | 'warning' | 'danger' | 'accent';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ShamataButtonVariant;
  size?: ShamataButtonSize;
  active?: boolean;
  statusDot?: ShamataStatusDot;
  fullWidth?: boolean;
}

const SIZE_CLASSES: Record<ShamataButtonSize, string> = {
  xs: 'h-6 px-2 text-[11px] gap-1',
  sm: 'h-7 px-2.5 text-xs gap-1.5',
  md: 'h-8 px-3.5 text-xs gap-1.5',
};

const VARIANT_CLASSES: Record<ShamataButtonVariant, string> = {
  primary:
    'border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] font-semibold text-[var(--sh-text-primary)] hover:bg-[var(--sh-primary-bg-hover)]',
  secondary:
    'border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] font-medium text-[var(--sh-text-primary)] hover:border-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))] hover:bg-[var(--sh-bg-panel)]',
  ghost:
    'border border-transparent bg-transparent font-medium text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-subtle)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]',
  danger:
    'border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] font-medium text-[var(--sh-text-secondary)] hover:border-[var(--sh-status-danger-border)] hover:bg-[var(--sh-status-danger-bg)] hover:text-[var(--sh-status-danger)] focus-visible:border-[var(--sh-status-danger-border)] focus-visible:text-[var(--sh-status-danger)]',
};

const ACTIVE_CLASS =
  'border-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))] bg-[var(--sh-pressed-bg)] text-[var(--sh-text-primary)]';

const DOT_COLOR_MAP: Record<ShamataStatusDot, string> = {
  info: 'var(--sh-status-info)',
  success: 'var(--sh-status-success)',
  warning: 'var(--sh-status-warning)',
  danger: 'var(--sh-status-danger)',
  accent: 'var(--sh-accent-text, var(--shamata-accent, #C99A5B))',
};

/**
 * Canonical Shamata executive desktop workbench Button primitive.
 * Keeps button surfaces calm and theme-harmonized across all 8 studio environments,
 * reserving semantic status colors strictly for subtle 6px dots or hover-only danger states.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'sm',
      active = false,
      statusDot,
      fullWidth = false,
      type = 'button',
      className = '',
      children,
      ...rest
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        aria-pressed={rest['aria-pressed'] ?? (active ? true : undefined)}
        className={`sh-btn inline-flex shrink-0 items-center justify-center rounded-[var(--sh-radius-btn,2px)] whitespace-nowrap transition disabled:pointer-events-none disabled:opacity-45 ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${active ? ACTIVE_CLASS : ''} ${fullWidth ? 'w-full' : ''} ${className}`.trim()}
        {...rest}
      >
        {statusDot && (
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: DOT_COLOR_MAP[statusDot] }}
          />
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';
