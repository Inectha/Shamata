import React from 'react';
import type { ShamataStatusDot } from './Button';

export type ShamataBadgeVariant = 'neutral' | 'elevated' | 'accent' | 'subtle';
export type ShamataBadgeSize = 'xs' | 'sm';
export type ShamataBadgeRounded = 'btn' | 'pill';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: ShamataBadgeVariant;
  size?: ShamataBadgeSize;
  statusDot?: ShamataStatusDot;
  mono?: boolean;
  rounded?: ShamataBadgeRounded;
}

const SIZE_CLASSES: Record<ShamataBadgeSize, string> = {
  xs: 'h-[20px] px-1.5 text-[10px] gap-1',
  sm: 'h-[22px] px-2 text-[10.5px] gap-1.5',
};

const VARIANT_CLASSES: Record<ShamataBadgeVariant, string> = {
  neutral:
    'border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-secondary)]',
  elevated:
    'border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]',
  accent:
    'border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]',
  subtle:
    'border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)]',
};

const DOT_COLOR_MAP: Record<ShamataStatusDot, string> = {
  info: 'var(--sh-status-info)',
  success: 'var(--sh-status-success)',
  warning: 'var(--sh-status-warning)',
  danger: 'var(--sh-status-danger)',
  accent: 'var(--sh-accent-text, var(--shamata-accent, #C99A5B))',
};

/**
 * Canonical Shamata executive desktop workbench Badge primitive.
 * Keeps surfaces calm across all 8 studio environments and encodes semantic state
 * strictly via subtle 6px status dots.
 */
export const Badge: React.FC<BadgeProps> = ({
  variant = 'elevated',
  size = 'sm',
  statusDot,
  mono = false,
  rounded = 'btn',
  className = '',
  children,
  ...rest
}) => {
  const radiusClass =
    rounded === 'pill' ? 'rounded-full' : 'rounded-[var(--sh-radius-btn,3px)]';
  const fontClass = mono ? 'font-mono tabular-nums' : 'font-medium';

  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap ${radiusClass} ${fontClass} ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`.trim()}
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
    </span>
  );
};
