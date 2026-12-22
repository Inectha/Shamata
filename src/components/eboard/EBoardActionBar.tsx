import { AlertTriangle, Check, RefreshCw, Sparkles } from 'lucide-react';
import React from 'react';
import { t } from '../../core/i18n';
import type { UseEBoardControllerResult } from '../../hooks/useEBoardController';
import type { LanguageId } from '../../types/chess';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export interface EBoardActionBarProps {
  lang: LanguageId;
  eboard: UseEBoardControllerResult;
  width?: number;
}

export function shouldShowEBoardActionBar(eboard: UseEBoardControllerResult): boolean {
  if (!eboard.isActive) return false;
  if (eboard.isDesynced) return true;
  if (eboard.promptMinorRookConfirm || eboard.fsmState === 'PENDING_PROMOTION_SWAP') return true;
  if (eboard.fsmState === 'AWAITING_OPPONENT_MOVE_EXECUTION') return true;
  if (eboard.fsmState === 'DETACHED_BROWSING') return true;
  if (eboard.fsmState === 'PAUSED_EXTERNAL_CONTROL') return true;
  if (eboard.otbSession?.active && Boolean(eboard.otbSession.claimableDraw)) return true;
  if (eboard.otbSession?.active && Boolean(eboard.otbSession.physicalResultGesture)) return true;
  return false;
}

export const EBoardActionBar: React.FC<EBoardActionBarProps> = ({
  lang,
  eboard,
  width,
}) => {
  const barRef = React.useRef<HTMLDivElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = React.useState<number | undefined>(undefined);

  React.useEffect(() => {
    if (typeof width === 'number' && width > 0) return;
    const el = barRef.current;
    if (!el) return;
    const update = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) {
        setMeasuredWidth((prev) => (prev === next ? prev : next));
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => update());
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);

  if (!shouldShowEBoardActionBar(eboard)) {
    return null;
  }

  const effectiveWidth = typeof width === 'number' && width > 0 ? width : measuredWidth;
  const isCompact = typeof effectiveWidth === 'number' && effectiveWidth > 0 && effectiveWidth < 390;
  const syncBoardFullLabel = t(lang, 'eboardSyncBoardToGui');
  const syncGuiFullLabel = t(lang, 'eboardSyncGuiToBoard');
  const syncBoardLabel = isCompact
    ? lang === 'nl'
      ? 'Bord → GUI'
      : 'Board → GUI'
    : syncBoardFullLabel;
  const syncGuiLabel = isCompact
    ? lang === 'nl'
      ? 'GUI → Bord'
      : 'GUI → Board'
    : syncGuiFullLabel;

  const missingCount = eboard.diffs.filter((d) => d.kind === 'missing').length;
  const extraCount = eboard.diffs.filter((d) => d.kind === 'extra').length;
  const wrongCount = eboard.diffs.filter((d) => d.kind === 'wrongPiece').length;

  const dotKind =
    eboard.fsmState === 'DESYNC_CONFLICT'
      ? 'danger'
      : eboard.isDesynced || eboard.promptMinorRookConfirm
        ? 'warning'
        : 'accent';

  const statusLabel =
    eboard.fsmState === 'DESYNC_CONFLICT'
      ? t(lang, 'eboardStatusDesync')
      : eboard.fsmState === 'AWAITING_PHYSICAL_SYNC'
        ? t(lang, 'eboardStatusSetupSync')
        : eboard.fsmState === 'AWAITING_OPPONENT_MOVE_EXECUTION'
          ? t(lang, 'eboardStatusOpponentMove')
          : eboard.fsmState === 'DETACHED_BROWSING'
            ? t(lang, 'eboardStatusDetached')
            : eboard.fsmState === 'PAUSED_EXTERNAL_CONTROL'
              ? t(lang, 'eboardStatusPausedExternal')
              : eboard.fsmState === 'PENDING_PROMOTION_SWAP'
                ? t(lang, 'eboardStatusPromotionSwap')
                : t(lang, 'eboardStatusSynced');

  return (
    <div
      ref={barRef}
      data-testid="eboard-action-bar"
      style={width ? { width } : undefined}
      className={`flex h-[34px] w-full max-w-full min-w-0 items-center justify-between rounded-[var(--sh-radius-card,4px)] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-panel)] text-[11px] text-[var(--sh-text-primary)] ${
        isCompact ? 'gap-1 px-1.5' : 'gap-1.5 px-2'
      }`}
    >
      <div className={`flex min-w-0 items-center ${isCompact ? 'gap-1' : 'gap-1.5'}`}>
        <Badge
          variant="elevated"
          size="xs"
          statusDot={dotKind}
          className="min-w-0 shrink"
        >
          <span className="truncate">{statusLabel}</span>
        </Badge>

        {missingCount > 0 && (
          <Badge variant="subtle" size="xs" statusDot="warning" mono className="shrink-0">
            <span>+{missingCount}</span>
          </Badge>
        )}
        {extraCount > 0 && (
          <Badge variant="subtle" size="xs" statusDot="danger" mono className="shrink-0">
            <span>×{extraCount}</span>
          </Badge>
        )}
        {wrongCount > 0 && (
          <Badge variant="subtle" size="xs" statusDot="accent" mono className="shrink-0">
            <span>⇄{wrongCount}</span>
          </Badge>
        )}

        {eboard.otbSession?.active && eboard.otbSession.physicalResultGesture && (
          <Badge variant="accent" size="xs" mono className="shrink-0">
            <span>OTB {eboard.otbSession.physicalResultGesture}</span>
          </Badge>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {(eboard.promptMinorRookConfirm || eboard.fsmState === 'PENDING_PROMOTION_SWAP') && (
          <div className="flex items-center gap-1">
            {eboard.promptMinorRookConfirm && (
              <span className="hidden items-center gap-1 text-[10.5px] text-[var(--sh-status-warning)] sm:inline-flex">
                <AlertTriangle className="h-3 w-3" />
                <span>{t(lang, 'eboardConfirmMinorRook')}</span>
              </span>
            )}
            {(['q', 'r', 'b', 'n'] as const).map((p) => (
              <Button
                key={p}
                variant="secondary"
                size="xs"
                data-testid={`eboard-promo-confirm-${p}`}
                onClick={() => eboard.confirmPromotion(p)}
              >
                {p.toUpperCase()}
              </Button>
            ))}
          </div>
        )}

        {eboard.otbSession?.active && eboard.otbSession.claimableDraw && (
          <Button
            variant="primary"
            size="xs"
            data-testid="eboard-claim-draw"
            onClick={eboard.claimOtbDraw}
          >
            <Sparkles className="h-3 w-3" />
            <span>{t(lang, 'eboardClaimDraw')}</span>
          </Button>
        )}

        {(eboard.isDesynced ||
          eboard.fsmState === 'DETACHED_BROWSING' ||
          eboard.fsmState === 'AWAITING_OPPONENT_MOVE_EXECUTION') && (
          <>
            <Button
              variant="secondary"
              size="xs"
              data-testid="eboard-sync-board-to-gui"
              title={syncBoardFullLabel}
              aria-label={syncBoardFullLabel}
              className={isCompact ? 'gap-1 px-1.5' : undefined}
              onClick={eboard.forceSyncBoardToGui}
            >
              <Check className="h-3 w-3 shrink-0" />
              <span>{syncBoardLabel}</span>
            </Button>
            {eboard.isDesynced && eboard.canReplaceGuiFromBoard && (
              <Button
                variant="ghost"
                size="xs"
                data-testid="eboard-sync-gui-to-board"
                title={syncGuiFullLabel}
                aria-label={syncGuiFullLabel}
                className={isCompact ? 'gap-1 px-1.5' : undefined}
                onClick={eboard.forceSyncGuiToBoard}
              >
                <RefreshCw className="h-3 w-3 shrink-0" />
                <span>{syncGuiLabel}</span>
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
