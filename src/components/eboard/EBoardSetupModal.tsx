import {
  AlertTriangle,
  Cpu,
  Info,
  Radio,
  RefreshCw,
  Usb,
  Volume2,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import type { EBoardAdapterId, EBoardError, EBoardErrorCode } from '../../core/eboard/types';
import { t, type TranslationKey } from '../../core/i18n';
import type { UseEBoardControllerResult } from '../../hooks/useEBoardController';
import type { LanguageId } from '../../types/chess';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EBoardDeviceChooser } from './EBoardDeviceChooser';
import { getFsmStatusLabel, getStatusDotTone, getTierLabel } from './EBoardStatusPopover';

export interface EBoardSetupModalProps {
  lang: LanguageId;
  eboard: UseEBoardControllerResult;
  onOpenVirtualDock: () => void;
  onStartBroadcastSource?: (endpoint: string) => void;
  onOpenHelpGuide?: () => void;
  onClose: () => void;
}

const ERROR_COPY_KEYS: Record<
  EBoardErrorCode,
  { title: TranslationKey; explain: TranslationKey; recovery: TranslationKey; cta: TranslationKey }
> = {
  USER_CANCELLED: {
    title: 'eboardErrUserCancelledTitle',
    explain: 'eboardErrUserCancelledExplain',
    recovery: 'eboardErrUserCancelledRecovery',
    cta: 'eboardErrUserCancelledCta',
  },
  PERMISSION_DENIED: {
    title: 'eboardErrPermissionDeniedTitle',
    explain: 'eboardErrPermissionDeniedExplain',
    recovery: 'eboardErrPermissionDeniedRecovery',
    cta: 'eboardErrPermissionDeniedCta',
  },
  BRIDGE_UNREACHABLE: {
    title: 'eboardErrBridgeUnreachableTitle',
    explain: 'eboardErrBridgeUnreachableExplain',
    recovery: 'eboardErrBridgeUnreachableRecovery',
    cta: 'eboardErrBridgeUnreachableCta',
  },
  DEVICE_NOT_FOUND: {
    title: 'eboardErrDeviceNotFoundTitle',
    explain: 'eboardErrDeviceNotFoundExplain',
    recovery: 'eboardErrDeviceNotFoundRecovery',
    cta: 'eboardErrDeviceNotFoundCta',
  },
  DEVICE_DISCONNECTED: {
    title: 'eboardErrDeviceDisconnectedTitle',
    explain: 'eboardErrDeviceDisconnectedExplain',
    recovery: 'eboardErrDeviceDisconnectedRecovery',
    cta: 'eboardErrDeviceDisconnectedCta',
  },
  PORT_BUSY: {
    title: 'eboardErrPortBusyTitle',
    explain: 'eboardErrPortBusyExplain',
    recovery: 'eboardErrPortBusyRecovery',
    cta: 'eboardErrPortBusyCta',
  },
  DRIVER_REQUIRED: {
    title: 'eboardErrDriverRequiredTitle',
    explain: 'eboardErrDriverRequiredExplain',
    recovery: 'eboardErrDriverRequiredRecovery',
    cta: 'eboardErrDriverRequiredCta',
  },
  PROTOCOL_PARSE_ERROR: {
    title: 'eboardErrProtocolParseErrorTitle',
    explain: 'eboardErrProtocolParseErrorExplain',
    recovery: 'eboardErrProtocolParseErrorRecovery',
    cta: 'eboardErrProtocolParseErrorCta',
  },
  CALIBRATION_REQUIRED: {
    title: 'eboardErrCalibrationRequiredTitle',
    explain: 'eboardErrCalibrationRequiredExplain',
    recovery: 'eboardErrCalibrationRequiredRecovery',
    cta: 'eboardErrCalibrationRequiredCta',
  },
  UNSUPPORTED_IN_RUNTIME: {
    title: 'eboardErrUnsupportedInRuntimeTitle',
    explain: 'eboardErrUnsupportedInRuntimeExplain',
    recovery: 'eboardErrUnsupportedInRuntimeRecovery',
    cta: 'eboardErrUnsupportedInRuntimeCta',
  },
};

export const EBoardSetupModal: React.FC<EBoardSetupModalProps> = ({
  lang,
  eboard,
  onOpenVirtualDock,
  onStartBroadcastSource,
  onOpenHelpGuide,
  onClose,
}) => {
  const [selectedTab, setSelectedTab] = useState<EBoardAdapterId>(eboard.settings.selectedAdapterId);
  const [endpointDraft, setEndpointDraft] = useState(eboard.settings.endpoint);
  const [probing, setProbing] = useState(false);

  const adapters: Array<{
    id: EBoardAdapterId;
    name: string;
    desc: string;
    tier: 'simulator' | 'experimental' | 'community-verified';
    icon: React.ReactNode;
  }> = [
    {
      id: 'virtual',
      name: t(lang, 'eboardAdapterVirtualName'),
      desc: t(lang, 'eboardAdapterVirtualDesc'),
      tier: 'simulator',
      icon: <Cpu className="h-3.5 w-3.5" />,
    },
    {
      id: 'dgt-livechess',
      name: t(lang, 'eboardAdapterDgtName'),
      desc: t(lang, 'eboardAdapterDgtDesc'),
      tier: 'experimental',
      icon: <Radio className="h-3.5 w-3.5" />,
    },
    {
      id: 'chessnut-hid',
      name: t(lang, 'eboardAdapterChessnutName'),
      desc: t(lang, 'eboardAdapterChessnutDesc'),
      tier: 'experimental',
      icon: <Usb className="h-3.5 w-3.5" />,
    },
  ];

  const handleSelectAdapter = (id: EBoardAdapterId) => {
    setSelectedTab(id);
    eboard.updateSettings({ selectedAdapterId: id });
  };

  const handleErrorCta = (err: EBoardError) => {
    switch (err.code) {
      case 'USER_CANCELLED':
      case 'PERMISSION_DENIED':
      case 'DEVICE_NOT_FOUND':
      case 'DEVICE_DISCONNECTED':
      case 'PORT_BUSY':
        void eboard.connectAdapter(selectedTab, { endpoint: endpointDraft });
        break;
      case 'BRIDGE_UNREACHABLE':
        void eboard.probeLiveChess(endpointDraft);
        break;
      case 'DRIVER_REQUIRED':
        onClose();
        onOpenHelpGuide?.();
        break;
      case 'PROTOCOL_PARSE_ERROR':
        void eboard.exportDebugTrace();
        break;
      case 'CALIBRATION_REQUIRED':
        eboard.forceSyncBoardToGui();
        break;
      case 'UNSUPPORTED_IN_RUNTIME':
        handleSelectAdapter('virtual');
        void eboard.connectAdapter('virtual');
        break;
    }
  };

  const errorCopy = eboard.lastError ? ERROR_COPY_KEYS[eboard.lastError.code] : null;
  const isInfoError = eboard.lastError?.severity === 'info';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'eboardOpenSetup')}
        data-testid="eboard-setup-modal"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--sh-radius-modal,5px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Cpu className="h-4 w-4 shrink-0 text-[var(--sh-accent-text)]" />
            <h2 className="truncate text-sm font-semibold">{t(lang, 'eboardOpenSetup')}</h2>
            <Badge variant="elevated" size="xs" statusDot={getStatusDotTone(eboard)}>
              <span>{getFsmStatusLabel(lang, eboard)}</span>
            </Badge>
          </div>
          <button
            type="button"
            aria-label={t(lang, 'close')}
            onClick={onClose}
            className="rounded p-1 text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {/* Adapter Cards (Honest 3-Tier Labels) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {adapters.map((item) => {
              const selected = selectedTab === item.id;
              const activeConnected = eboard.isActive && eboard.adapterId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`eboard-adapter-card-${item.id}`}
                  aria-pressed={selected}
                  onClick={() => handleSelectAdapter(item.id)}
                  className={`flex min-w-0 flex-col items-start gap-1.5 rounded-[var(--sh-radius-card,4px)] border p-2.5 text-left transition ${
                    selected
                      ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)]'
                      : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] hover:border-[var(--sh-border-strong)]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--sh-text-primary)]">
                      {item.icon}
                      <span className="truncate">{item.name}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge variant={item.tier === 'simulator' ? 'accent' : 'neutral'} size="xs">
                      <span>{getTierLabel(lang, item.tier)}</span>
                    </Badge>
                    {activeConnected && (
                      <Badge
                        variant="elevated"
                        size="xs"
                        statusDot={getStatusDotTone(eboard)}
                      >
                        <span>{getFsmStatusLabel(lang, eboard)}</span>
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] leading-snug text-[var(--sh-text-secondary)]">
                    {item.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Inline Device Chooser (Conflict 3: no modal-on-modal when setup modal is open) */}
          {eboard.pendingDevicePickerRequest && (
            <EBoardDeviceChooser
              lang={lang}
              request={eboard.pendingDevicePickerRequest}
              onResolve={(reqId, devId) => void eboard.resolveDevicePicker(reqId, devId)}
              compact
            />
          )}

          {/* 3-Part Structured Error Banner */}
          {eboard.lastError && errorCopy && (
            <div
              role="status"
              data-testid="eboard-error-banner"
              className={`rounded-[var(--sh-radius-card,4px)] border p-3 ${
                isInfoError
                  ? 'border-[var(--sh-status-info-border)] bg-[var(--sh-status-info-bg)] text-[var(--sh-text-primary)]'
                  : 'border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] text-[var(--sh-text-primary)]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold">
                    {isInfoError ? (
                      <Info className="h-3.5 w-3.5 shrink-0 text-[var(--sh-status-info)]" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--sh-status-danger)]" />
                    )}
                    <span>{t(lang, errorCopy.title)}</span>
                    <Badge variant="neutral" size="xs" mono>
                      {eboard.lastError.code}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--sh-text-secondary)]">
                    {t(lang, errorCopy.explain)}
                  </p>
                  <p className="text-[11px] text-[var(--sh-text-muted)]">
                    {t(lang, errorCopy.recovery)}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="xs"
                  data-testid="eboard-error-cta-btn"
                  onClick={() => handleErrorCta(eboard.lastError!)}
                >
                  {t(lang, errorCopy.cta)}
                </Button>
              </div>
            </div>
          )}

          {/* Adapter-Specific Configuration */}
          {selectedTab === 'dgt-livechess' && (
            <div className="space-y-2.5 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
                <label className="space-y-1">
                  <span className="block text-[10.5px] font-medium text-[var(--sh-text-secondary)]">
                    {t(lang, 'eboardEndpointLabel')}
                  </span>
                  <input
                    type="text"
                    data-testid="eboard-livechess-endpoint-input"
                    value={endpointDraft}
                    onChange={(e) => {
                      setEndpointDraft(e.target.value);
                      eboard.updateSettings({ endpoint: e.target.value });
                    }}
                    className="w-full border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2.5 py-1 font-mono text-[11px] text-[var(--sh-text-primary)]"
                  />
                </label>
                <div className="flex items-end">
                  <Button
                    variant="secondary"
                    size="sm"
                    data-testid="eboard-probe-livechess-btn"
                    disabled={probing}
                    onClick={() => {
                      setProbing(true);
                      void eboard.probeLiveChess(endpointDraft).finally(() => setProbing(false));
                    }}
                  >
                    <RefreshCw className={`h-3 w-3 ${probing ? 'animate-spin' : ''}`} />
                    <span>{t(lang, 'eboardProbeBridge')}</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10.5px] font-medium text-[var(--sh-text-secondary)]">
                  {t(lang, 'eboardRoleLabel')}:
                </span>
                {(['desk-input', 'broadcast-source'] as const).map((r) => (
                  <Button
                    key={r}
                    variant="secondary"
                    size="xs"
                    active={eboard.settings.role === r}
                    onClick={() => eboard.updateSettings({ role: r })}
                  >
                    {r === 'desk-input' ? t(lang, 'eboardRoleDesk') : t(lang, 'eboardRoleBroadcast')}
                  </Button>
                ))}
              </div>

              {eboard.liveTables.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10.5px] font-medium text-[var(--sh-text-secondary)]">
                    {t(lang, 'eboardSelectTableLabel')} ({eboard.liveTables.length})
                  </div>
                  <div className="space-y-1">
                    {eboard.liveTables.map((tbl) => {
                      const active = eboard.selectedTableSerial === tbl.serialnr;
                      return (
                        <button
                          key={tbl.serialnr}
                          type="button"
                          onClick={() => void eboard.selectLiveChessTable(tbl.serialnr)}
                          className={`flex w-full items-center justify-between rounded-[var(--sh-radius-btn,3px)] border px-2.5 py-1.5 text-left text-[11px] transition ${
                            active
                              ? 'border-[var(--sh-accent-text)] bg-[var(--sh-bg-elevated)]'
                              : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] hover:border-[var(--sh-border-strong)]'
                          }`}
                        >
                          <span className="font-medium">
                            {tbl.name || tbl.serialnr}{' '}
                            {tbl.white || tbl.black ? `· ${tbl.white ?? '?'} – ${tbl.black ?? '?'}` : ''}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--sh-text-muted)]">
                            {tbl.serialnr}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Common Board & Accessibility Settings */}
          <div className="grid grid-cols-1 gap-3 rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="block text-[10.5px] font-medium text-[var(--sh-text-secondary)]">
                {t(lang, 'eboardModeLabel')}
              </span>
              <div className="flex gap-1.5">
                <Button
                  variant="secondary"
                  size="xs"
                  active={eboard.settings.recognitionKind === 'PR'}
                  onClick={() => eboard.virtualSetRecognitionKind('PR')}
                >
                  {t(lang, 'eboardRecognitionPr')}
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  active={eboard.settings.recognitionKind === 'SO'}
                  onClick={() => eboard.virtualSetRecognitionKind('SO')}
                >
                  {t(lang, 'eboardRecognitionSo')}
                </Button>
              </div>
            </label>

            <label className="space-y-1">
              <span className="block text-[10.5px] font-medium text-[var(--sh-text-secondary)]">
                {t(lang, 'eboardPromoModeLabel')}
              </span>
              <div className="flex gap-1.5">
                <Button
                  variant="secondary"
                  size="xs"
                  active={eboard.settings.sparringPromotionMode === 'ask'}
                  onClick={() => eboard.updateSettings({ sparringPromotionMode: 'ask' })}
                >
                  {t(lang, 'eboardPromoAsk')}
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  active={eboard.settings.sparringPromotionMode === 'auto-queen'}
                  onClick={() => eboard.updateSettings({ sparringPromotionMode: 'auto-queen' })}
                >
                  {t(lang, 'eboardPromoAutoQueen')}
                </Button>
              </div>
            </label>

            <label className="space-y-1">
              <span className="block text-[10.5px] font-medium text-[var(--sh-text-secondary)]">
                {t(lang, 'eboardSettleWindowLabel')}
              </span>
              <input
                type="number"
                min={0}
                max={2000}
                step={50}
                value={eboard.settings.settleWindowMs}
                onChange={(e) =>
                  eboard.updateSettings({
                    settleWindowMs: Math.max(0, Math.min(2000, Number(e.target.value) || 0)),
                  })
                }
                className="w-28 border border-[var(--sh-border-strong)] bg-[var(--sh-bg-input)] px-2 py-1 font-mono text-[11px] text-[var(--sh-text-primary)]"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2 pt-3">
              <Button
                variant="secondary"
                size="xs"
                active={eboard.calmLeds}
                statusDot={eboard.calmLeds ? 'accent' : undefined}
                onClick={() => eboard.setCalmLeds(!eboard.calmLeds)}
              >
                {t(lang, 'eboardCalmLeds')}
              </Button>
              <Button
                variant="secondary"
                size="xs"
                active={eboard.settings.speechEnabled}
                statusDot={eboard.settings.speechEnabled ? 'accent' : undefined}
                onClick={() =>
                  eboard.updateSettings({ speechEnabled: !eboard.settings.speechEnabled })
                }
              >
                <Volume2 className="h-3 w-3" />
                <span>{t(lang, 'eboardSpeechToggle')}</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              data-testid="eboard-open-sim-dock-btn"
              onClick={() => {
                onOpenVirtualDock();
                onClose();
              }}
            >
              {t(lang, 'eboardVirtualMenu')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              data-testid="eboard-setup-mark-problem-btn"
              onClick={() => eboard.markProblemMoment()}
            >
              {t(lang, 'eboardMarkProblem')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              data-testid="eboard-export-trace-btn"
              onClick={() => void eboard.exportDebugTrace()}
            >
              {t(lang, 'eboardExportTrace')}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            {eboard.isActive && eboard.adapterId === selectedTab ? (
              <Button
                variant="danger"
                size="sm"
                data-testid="eboard-disconnect-btn"
                onClick={() => void eboard.disconnectAdapter()}
              >
                {t(lang, 'eboardDisconnect')}
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                data-testid="eboard-connect-btn"
                onClick={() => {
                  if (
                    selectedTab === 'dgt-livechess' &&
                    eboard.settings.role === 'broadcast-source' &&
                    onStartBroadcastSource
                  ) {
                    onStartBroadcastSource(endpointDraft);
                    return;
                  }
                  void eboard.connectAdapter(selectedTab, { endpoint: endpointDraft });
                }}
              >
                {t(lang, 'eboardConnect')}
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={onClose}>
              {t(lang, 'close')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
