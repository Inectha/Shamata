import { Battery, Check, Cpu, Download, Eye, Flag, Settings, Unplug } from 'lucide-react';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { EBoardTier } from '../../core/eboard/types';
import { t } from '../../core/i18n';
import type { UseEBoardControllerResult } from '../../hooks/useEBoardController';
import type { LanguageId } from '../../types/chess';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export interface EBoardStatusPopoverProps {
  lang: LanguageId;
  eboard: UseEBoardControllerResult;
  anchorRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}

export function getTierLabel(lang: LanguageId, tier: EBoardTier): string {
  if (tier === 'simulator') return t(lang, 'eboardTierSimulator');
  if (tier === 'community-verified') return t(lang, 'eboardTierCommunityVerified');
  return t(lang, 'eboardTierExperimental');
}

export function getFsmStatusLabel(lang: LanguageId, eboard: UseEBoardControllerResult): string {
  if (eboard.connectionState === 'ERROR') {
    return t(lang, 'eboardStatusError');
  }
  switch (eboard.fsmState) {
    case 'DISCONNECTED':
      return eboard.connectionState === 'CONNECTING'
        ? t(lang, 'eboardStatusConnecting')
        : eboard.connectionState === 'RECONNECTING'
          ? t(lang, 'eboardStatusReconnecting')
          : t(lang, 'eboardStatusDisconnected');
    case 'IDLE_SYNCED':
      return t(lang, 'eboardStatusSynced');
    case 'PIECE_LIFTED':
      return t(lang, 'eboardStatusPieceLifted');
    case 'AMBIGUOUS_ROOK_OR_CASTLE':
    case 'PENDING_CASTLING':
    case 'PENDING_EN_PASSANT':
      return t(lang, 'eboardStatusPieceLifted');
    case 'PENDING_PROMOTION_SWAP':
      return t(lang, 'eboardStatusPromotionSwap');
    case 'AWAITING_OPPONENT_MOVE_EXECUTION':
      return t(lang, 'eboardStatusOpponentMove');
    case 'AWAITING_PHYSICAL_SYNC':
      return t(lang, 'eboardStatusSetupSync');
    case 'DESYNC_CONFLICT':
      return t(lang, 'eboardStatusDesync');
    case 'DETACHED_BROWSING':
      return t(lang, 'eboardStatusDetached');
    case 'TRAINING_REVEALED':
      return t(lang, 'eboardStatusSynced');
    case 'FREE_SETUP':
      return t(lang, 'eboardStatusFreeSetup');
    case 'PAUSED_EXTERNAL_CONTROL':
      return t(lang, 'eboardStatusPausedExternal');
  }
}

export function getStatusDotTone(
  eboard: UseEBoardControllerResult
): 'success' | 'warning' | 'danger' | 'info' | 'accent' {
  if (eboard.connectionState === 'ERROR' || eboard.fsmState === 'DESYNC_CONFLICT') {
    return 'danger';
  }
  if (
    eboard.isDesynced ||
    eboard.promptMinorRookConfirm ||
    eboard.fsmState === 'PENDING_PROMOTION_SWAP'
  ) {
    return 'warning';
  }
  if (
    eboard.connectionState === 'CONNECTING' ||
    eboard.connectionState === 'RECONNECTING' ||
    eboard.fsmState === 'AWAITING_OPPONENT_MOVE_EXECUTION'
  ) {
    return 'info';
  }
  if (eboard.fsmState === 'IDLE_SYNCED' || eboard.fsmState === 'TRAINING_REVEALED') {
    return 'success';
  }
  return 'accent';
}

export const EBoardStatusPopover: React.FC<EBoardStatusPopoverProps> = ({
  lang,
  eboard,
  anchorRef,
  onClose,
}) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 42, left: 16 });

  useLayoutEffect(() => {
    const updatePos = () => {
      const el = anchorRef.current;
      if (!el || typeof window === 'undefined') return;
      const rect = el.getBoundingClientRect();
      const popW = 280;
      const left = Math.max(8, Math.min(window.innerWidth - popW - 8, rect.right - popW));
      const top = Math.min(window.innerHeight - 240, rect.bottom + 6);
      setPos({ top, left });
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    return () => window.removeEventListener('resize', updatePos);
  }, [anchorRef]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        (popoverRef.current?.contains(target) || anchorRef.current?.contains(target))
      ) {
        return;
      }
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [anchorRef, onClose]);

  if (typeof document === 'undefined') return null;

  const dotTone = getStatusDotTone(eboard);

  return createPortal(
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={eboard.capabilities.displayName}
      data-testid="eboard-status-popover"
      style={{ top: pos.top, left: pos.left }}
      className="fixed z-50 w-[280px] rounded-[var(--sh-radius-menu,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] p-3 text-xs text-[var(--sh-text-primary)] shadow-2xl"
    >
      <div className="flex items-start justify-between gap-2 border-b border-[var(--sh-border-subtle)] pb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-semibold">
            <Cpu className="h-3.5 w-3.5 shrink-0 text-[var(--sh-accent-text)]" />
            <span className="truncate">{eboard.capabilities.displayName}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <Badge variant="elevated" size="xs" statusDot={dotTone}>
              <span>{getFsmStatusLabel(lang, eboard)}</span>
            </Badge>
            <Badge variant="neutral" size="xs">
              <span>{getTierLabel(lang, eboard.capabilities.tier)}</span>
            </Badge>
            {typeof eboard.batteryPercent === 'number' && (
              <Badge variant="subtle" size="xs" mono>
                <Battery className="h-2.5 w-2.5" />
                <span>{eboard.batteryPercent}%</span>
              </Badge>
            )}
          </div>
        </div>
      </div>

      {eboard.diffs.length > 0 && (
        <div className="mt-2 rounded-[var(--sh-radius-btn,3px)] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2 py-1.5 text-[11px] text-[var(--sh-text-secondary)]">
          {t(lang, 'eboardMismatchedSquares').replace('{count}', String(eboard.diffs.length))}
        </div>
      )}

      <div className="mt-2.5 flex flex-col gap-1.5">
        <Button
          variant="secondary"
          size="xs"
          fullWidth
          data-testid="eboard-popover-quick-sync"
          onClick={() => {
            eboard.forceSyncBoardToGui();
            onClose();
          }}
        >
          <Check className="h-3 w-3" />
          <span>{t(lang, 'eboardQuickSync')}</span>
        </Button>

        <Button
          variant="secondary"
          size="xs"
          fullWidth
          active={eboard.calmLeds}
          statusDot={eboard.calmLeds ? 'accent' : undefined}
          data-testid="eboard-popover-calm-leds"
          onClick={() => eboard.setCalmLeds(!eboard.calmLeds)}
        >
          <Eye className="h-3 w-3" />
          <span>{t(lang, 'eboardCalmLeds')}</span>
        </Button>

        <Button
          variant="secondary"
          size="xs"
          fullWidth
          data-testid="eboard-popover-mark-problem"
          onClick={() => eboard.markProblemMoment()}
        >
          <Flag className="h-3 w-3" />
          <span>{t(lang, 'eboardMarkProblem')}</span>
        </Button>

        <Button
          variant="secondary"
          size="xs"
          fullWidth
          data-testid="eboard-popover-export-trace"
          onClick={() => {
            void eboard.exportDebugTrace();
            onClose();
          }}
        >
          <Download className="h-3 w-3" />
          <span>{t(lang, 'eboardExportTrace')}</span>
        </Button>

        <Button
          variant="secondary"
          size="xs"
          fullWidth
          data-testid="eboard-popover-open-setup"
          onClick={() => {
            onClose();
            eboard.openSetupModal();
          }}
        >
          <Settings className="h-3 w-3" />
          <span>{t(lang, 'eboardOpenSetup')}</span>
        </Button>

        <Button
          variant="danger"
          size="xs"
          fullWidth
          data-testid="eboard-popover-disconnect"
          onClick={() => {
            void eboard.disconnectAdapter();
            onClose();
          }}
        >
          <Unplug className="h-3 w-3" />
          <span>{t(lang, 'eboardDisconnect')}</span>
        </Button>
      </div>
    </div>,
    document.body
  );
};
