import { Usb } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { t } from '../../core/i18n';
import type { EBoardDevicePickerRequest, LanguageId } from '../../types/chess';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export interface EBoardDeviceChooserProps {
  lang: LanguageId;
  request: EBoardDevicePickerRequest;
  onResolve: (requestId: string, selectedDeviceId: string) => void;
  compact?: boolean;
}

export const EBoardDeviceChooser: React.FC<EBoardDeviceChooserProps> = ({
  lang,
  request,
  onResolve,
  compact = false,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    () => request.devices[0]?.deviceId ?? ''
  );

  useEffect(() => {
    setSelectedId(request.devices[0]?.deviceId ?? '');
  }, [request.requestId, request.devices]);

  const formatHexId = (val?: number): string =>
    typeof val === 'number' ? `0x${val.toString(16).toUpperCase().padStart(4, '0')}` : '—';

  return (
    <div
      data-testid="eboard-device-chooser"
      className={`space-y-2.5 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--sh-text-primary)]">
            <Usb className="h-3.5 w-3.5 shrink-0 text-[var(--sh-accent-text)]" />
            <span>{t(lang, 'eboardPickDeviceTitle')}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--sh-text-secondary)]">
            {t(lang, 'eboardPickDeviceDesc')}
          </p>
        </div>
        <Badge variant="neutral" size="xs" mono>
          {request.transport.toUpperCase()}
        </Badge>
      </div>

      {request.devices.length === 0 ? (
        <div className="rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-3 py-2 text-[11px] text-[var(--sh-text-muted)]">
          {t(lang, 'eboardNoDevicesFound')}
        </div>
      ) : (
        <div role="radiogroup" aria-label={t(lang, 'eboardPickDeviceTitle')} className="space-y-1.5">
          {request.devices.map((dev) => {
            const isSelected = selectedId === dev.deviceId;
            return (
              <button
                key={dev.deviceId}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`eboard-device-option-${dev.deviceId}`}
                onClick={() => setSelectedId(dev.deviceId)}
                className={`flex w-full items-center justify-between gap-2 rounded-[var(--sh-radius-btn,3px)] border px-2.5 py-2 text-left text-xs transition ${
                  isSelected
                    ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                    : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-border-strong)] hover:text-[var(--sh-text-primary)]'
                }`}
              >
                <span className="min-w-0 truncate font-medium">{dev.displayName}</span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--sh-text-muted)]">
                  {formatHexId(dev.vendorId)}:{formatHexId(dev.productId)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          variant="ghost"
          size="xs"
          data-testid="eboard-device-cancel-btn"
          onClick={() => onResolve(request.requestId, '')}
        >
          {t(lang, 'eboardCancel')}
        </Button>
        <Button
          variant="primary"
          size="xs"
          data-testid="eboard-device-confirm-btn"
          disabled={!selectedId}
          onClick={() => {
            if (selectedId) {
              onResolve(request.requestId, selectedId);
            }
          }}
        >
          {t(lang, 'eboardUseSelectedDevice')}
        </Button>
      </div>
    </div>
  );
};
