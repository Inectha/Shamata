import { X } from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import { t } from '../../core/i18n';
import type { EBoardDevicePickerRequest, LanguageId } from '../../types/chess';
import { EBoardDeviceChooser } from './EBoardDeviceChooser';

export interface EBoardDevicePickerDialogProps {
  lang: LanguageId;
  request: EBoardDevicePickerRequest;
  onResolve: (requestId: string, selectedDeviceId: string) => void;
}

export const EBoardDevicePickerDialog: React.FC<EBoardDevicePickerDialogProps> = ({
  lang,
  request,
  onResolve,
}) => {
  const resolvedRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const requestIdRef = useRef(request.requestId);
  requestIdRef.current = request.requestId;
  const onResolveRef = useRef(onResolve);
  onResolveRef.current = onResolve;

  const handleResolveOnce = (reqId: string, deviceId: string) => {
    if (resolvedRef.current && reqId === requestIdRef.current) return;
    resolvedRef.current = true;
    onResolveRef.current(reqId, deviceId);
  };

  useEffect(() => {
    resolvedRef.current = false;
  }, [request.requestId]);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const getFocusable = () =>
      Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      );
    getFocusable()[0]?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleResolveOnce(requestIdRef.current, '');
        return;
      }
      if (e.key === 'Tab') {
        const items = getFocusable();
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey) {
          if (!active || active === first || !dialogRef.current?.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (!active || active === last || !dialogRef.current?.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };
    const onBeforeUnload = () => {
      handleResolveOnce(requestIdRef.current, '');
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (!resolvedRef.current) {
        onResolveRef.current(requestIdRef.current, '');
      }
      previousFocusRef.current?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={() => handleResolveOnce(request.requestId, '')}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'eboardPickDeviceTitle')}
        data-testid="eboard-device-picker-dialog"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[var(--sh-radius-modal,5px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] p-4 text-[var(--sh-text-primary)] shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--sh-text-primary)]">
            {t(lang, 'eboardPickDeviceTitle')}
          </h2>
          <button
            type="button"
            aria-label={t(lang, 'close')}
            onClick={() => handleResolveOnce(request.requestId, '')}
            className="rounded p-1 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <EBoardDeviceChooser
          lang={lang}
          request={request}
          onResolve={handleResolveOnce}
        />
      </div>
    </div>
  );
};
