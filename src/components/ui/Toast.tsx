import { CheckCircle2, Info } from 'lucide-react';
import React from 'react';

export interface StudioToastState {
  text: string;
  tone: 'success' | 'info' | 'error';
}

export interface ToastProps {
  toast: StudioToastState | null;
}

/**
 * Canonical Shamata executive desktop workbench Toast notification.
 * Theme-harmonized via `--sh-*` tokens with a subtle 2px left semantic border.
 */
export const Toast: React.FC<ToastProps> = ({ toast }) => {
  if (!toast) return null;

  const isError = toast.tone === 'error';
  const borderAccentClass = isError
    ? 'border-l-[var(--sh-status-danger)]'
    : 'border-l-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))]';

  return (
    <div
      role="status"
      data-testid="studio-toast"
      className={`fixed right-4 bottom-4 z-50 flex items-center gap-2.5 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] border-l-2 bg-[var(--sh-bg-panel)] px-3.5 py-2 text-xs font-medium text-[var(--sh-text-primary)] shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-all ${borderAccentClass}`}
    >
      {toast.tone === 'success' ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))]" />
      ) : (
        <Info
          className={`h-3.5 w-3.5 shrink-0 ${
            isError
              ? 'text-[var(--sh-status-danger)]'
              : 'text-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))]'
          }`}
        />
      )}
      <span>{toast.text}</span>
    </div>
  );
};
