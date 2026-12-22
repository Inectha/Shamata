import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Database,
  ExternalLink,
  GripVertical,
  Microscope,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Pause,
  Play,
  Radio,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../core/i18n';
import {
  extractBroadcastGameSnapshot,
  type BroadcastAlert,
  type BroadcastBoardGame,
} from '../core/liveBroadcasts';
import type { BroadcastStripEdge, UseLiveBroadcastResult } from '../hooks/useLiveBroadcast';
import type { BoardThemeId, LanguageId, PieceSetId } from '../types/chess';
import { MiniPreviewBoard } from './MiniPreviewBoard';

export type LiveBroadcastGame = BroadcastBoardGame;

export interface LiveBroadcastStripProps {
  lang: LanguageId;
  liveBroadcast: UseLiveBroadcastResult;
  pieceSet: PieceSetId;
  boardTheme: BoardThemeId;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenModal: () => void;
  onAnalyzeInStudio?: (game: LiveBroadcastGame) => void;
  onAddToRepertoire?: (game: LiveBroadcastGame) => void;
  dockEdge?: BroadcastStripEdge;
  onChangeDockEdge?: (edge: BroadcastStripEdge) => void;
}

const EDGE_CYCLE: BroadcastStripEdge[] = ['top', 'right', 'bottom', 'left'];

export function computeNearestStripEdge(
  clientX: number,
  clientY: number,
  viewportW: number,
  viewportH: number
): BroadcastStripEdge {
  const safeW = Math.max(1, viewportW);
  const safeH = Math.max(1, viewportH);
  const distTop = Math.max(0, clientY) / safeH;
  const distBottom = Math.max(0, safeH - clientY) / safeH;
  const distLeft = Math.max(0, clientX) / safeW;
  const distRight = Math.max(0, safeW - clientX) / safeW;
  const min = Math.min(distTop, distRight, distBottom, distLeft);
  if (min === distRight) return 'right';
  if (min === distBottom) return 'bottom';
  if (min === distLeft) return 'left';
  return 'top';
}

function getSourceBadgeText(
  sourceKind: UseLiveBroadcastResult['sourceKind'],
  streamMode: UseLiveBroadcastResult['streamMode']
): string {
  if (sourceKind === 'custom-url') return 'URL';
  if (sourceKind === 'dgt-file') return 'DGT';
  if (sourceKind === 'dgt-ws') return 'DGT WS';
  if (streamMode === 'ndjson') return 'LIVE NDJSON';
  return 'LIVE';
}

function getEdgeLabel(edge: BroadcastStripEdge, isNl: boolean): string {
  switch (edge) {
    case 'right':
      return isNl ? 'Rechts' : 'Right';
    case 'bottom':
      return isNl ? 'Onder' : 'Bottom';
    case 'left':
      return isNl ? 'Links' : 'Left';
    default:
      return isNl ? 'Boven' : 'Top';
  }
}

function renderEdgeIcon(edge: BroadcastStripEdge) {
  switch (edge) {
    case 'right':
      return <PanelRight className="h-3 w-3" />;
    case 'bottom':
      return <PanelBottom className="h-3 w-3" />;
    case 'left':
      return <PanelLeft className="h-3 w-3" />;
    default:
      return <PanelTop className="h-3 w-3" />;
  }
}

export const LiveBroadcastStrip: React.FC<LiveBroadcastStripProps> = ({
  lang,
  liveBroadcast,
  pieceSet,
  boardTheme,
  isCollapsed,
  onToggleCollapsed,
  onOpenModal,
  onAnalyzeInStudio,
  onAddToRepertoire,
  dockEdge: propDockEdge,
  onChangeDockEdge,
}) => {
  const isNl = lang === 'nl';
  const [alertsOnly, setAlertsOnly] = useState(false);
  const [dramaTriageSort, setDramaTriageSort] = useState(false);
  const [localEdge, setLocalEdge] = useState<BroadcastStripEdge>('top');
  const [dragPreviewEdge, setDragPreviewEdge] = useState<BroadcastStripEdge | null>(null);
  const dragActiveRef = useRef(false);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  const edge: BroadcastStripEdge = propDockEdge ?? liveBroadcast.stripEdge ?? localEdge;
  const isVertical = edge === 'right' || edge === 'left';

  const applyDockEdge = (next: BroadcastStripEdge) => {
    setLocalEdge(next);
    if (onChangeDockEdge) {
      onChangeDockEdge(next);
    } else if (liveBroadcast.setStripEdge) {
      liveBroadcast.setStripEdge(next);
    }
  };

  const handleCycleDockEdge = () => {
    const idx = EDGE_CYCLE.indexOf(edge);
    const next = EDGE_CYCLE[(idx + 1) % EDGE_CYCLE.length];
    applyDockEdge(next);
  };

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragActiveRef.current = false;
    };
  }, []);

  const handleDragHandleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCycleDockEdge();
    }
  };

  const handleDragStartPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragCleanupRef.current?.();
    dragActiveRef.current = true;
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;

    const detach = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      dragCleanupRef.current = null;
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragActiveRef.current) return;
      if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 10) {
        return;
      }
      moved = true;
      const targetEdge = computeNearestStripEdge(
        ev.clientX,
        ev.clientY,
        window.innerWidth,
        window.innerHeight
      );
      setDragPreviewEdge(targetEdge);
    };

    const onCancel = () => {
      detach();
      dragActiveRef.current = false;
      setDragPreviewEdge(null);
    };

    const onUp = (ev: PointerEvent) => {
      detach();
      if (!dragActiveRef.current) return;
      dragActiveRef.current = false;
      setDragPreviewEdge(null);
      if (moved) {
        const targetEdge = computeNearestStripEdge(
          ev.clientX,
          ev.clientY,
          window.innerWidth,
          window.innerHeight
        );
        applyDockEdge(targetEdge);
      } else {
        handleCycleDockEdge();
      }
    };

    dragCleanupRef.current = detach;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
  };

  const {
    sourceKind,
    streamMode,
    games,
    activeGameId,
    followLive,
    setFollowLive,
    alerts,
    watchedFilePath,
    customPgnUrl,
    activeTournamentName,
    activeRoundName,
    selectBroadcastGame,
    sendGameToRepertoire,
    sendGameToHorizon,
    saveGameToDatabase,
    stopBroadcastSession,
  } = liveBroadcast;

  const isVisible =
    games.length > 0 ||
    sourceKind !== 'lichess' ||
    Boolean(watchedFilePath) ||
    Boolean(customPgnUrl) ||
    Boolean(liveBroadcast.dgtWsStatus && liveBroadcast.dgtWsStatus !== 'DISCONNECTED');

  const alertsByGameId = useMemo(() => {
    const map = new Map<string, BroadcastAlert[]>();
    for (const alert of alerts) {
      const existing = map.get(alert.gameId);
      if (existing) existing.push(alert);
      else map.set(alert.gameId, [alert]);
    }
    return map;
  }, [alerts]);

  const maxDramaByGameId = useMemo(() => {
    const map = new Map<string, number>();
    for (const alert of alerts) {
      const prev = map.get(alert.gameId) ?? 0;
      const score = alert.dramaScore ?? 0;
      if (score > prev) map.set(alert.gameId, score);
    }
    return map;
  }, [alerts]);

  const displayedGames = useMemo(() => {
    const base = alertsOnly ? games.filter((g) => alertsByGameId.has(g.id)) : games;
    if (!dramaTriageSort) return base;
    return [...base].sort(
      (a, b) => (maxDramaByGameId.get(b.id) ?? 0) - (maxDramaByGameId.get(a.id) ?? 0)
    );
  }, [alertsByGameId, alertsOnly, dramaTriageSort, games, maxDramaByGameId]);

  const gameById = useMemo(() => {
    const map = new Map<string, BroadcastBoardGame>();
    for (const g of games) map.set(g.id, g);
    return map;
  }, [games]);

  const snapshotsByGameId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof extractBroadcastGameSnapshot>>();
    for (const g of games) {
      map.set(g.id, extractBroadcastGameSnapshot(g));
    }
    return map;
  }, [games]);

  if (!isVisible) return null;

  const sourceBadge = getSourceBadgeText(sourceKind, streamMode);
  const sourceLabel =
    sourceKind === 'dgt-file'
      ? (watchedFilePath?.split(/[\\/]/).pop() ?? 'games.pgn')
      : sourceKind === 'dgt-ws'
        ? (liveBroadcast.dgtWsEndpoint ?? 'ws://127.0.0.1:1982')
        : sourceKind === 'custom-url'
          ? customPgnUrl.replace(/^https?:\/\//i, '')
          : [activeTournamentName, activeRoundName].filter(Boolean).join(' · ') ||
            (isNl ? 'Live Broadcast' : 'Live Broadcast');

  const hasCriticalAlert = alerts.some((a) => a.severity === 'critical');
  const primaryAnalyzeGameId = displayedGames.some((g) => g.id === activeGameId)
    ? activeGameId
    : displayedGames[0]?.id ?? null;

  const edgeBorderClass =
    edge === 'bottom'
      ? 'border-t border-[var(--sh-border-subtle)]'
      : edge === 'right'
        ? 'border-l border-[var(--sh-border-subtle)]'
        : edge === 'left'
          ? 'border-r border-[var(--sh-border-subtle)]'
          : 'border-b border-[var(--sh-border-subtle)]';

  const dockButtonTitle = isNl
    ? `Positie: ${getEdgeLabel(edge, true)} — klik of sleep om te verplaatsen (Boven / Rechts / Onder / Links)`
    : `Dock: ${getEdgeLabel(edge, false)} — click or drag to move (Top / Right / Bottom / Left)`;

  const dragPreviewOverlay = dragPreviewEdge ? (
    <div
      aria-hidden="true"
      data-testid="live-broadcast-drop-preview"
      className={`pointer-events-none fixed z-50 border-2 border-dashed border-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))] bg-[var(--sh-primary-bg)] transition-all ${
        dragPreviewEdge === 'top'
          ? 'inset-x-2 top-10 h-20'
          : dragPreviewEdge === 'bottom'
            ? 'inset-x-2 bottom-2 h-20'
            : dragPreviewEdge === 'right'
              ? 'inset-y-10 right-2 w-64'
              : 'inset-y-10 left-2 w-64'
      }`}
    />
  ) : null;

  if (isCollapsed) {
    if (isVertical) {
      return (
        <>
          {dragPreviewOverlay}
          <section
            aria-label={isNl ? 'Live Broadcast Strook' : 'Live Broadcast Strip'}
            data-testid="live-broadcast-strip"
            data-dock-edge={edge}
            className={`broadcast-strip flex h-full w-[36px] shrink-0 flex-col items-center justify-between gap-2 overflow-hidden bg-[var(--sh-bg-subtle)] py-2 text-[11px] text-[var(--sh-text-primary)] ${edgeBorderClass}`}
          >
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                data-testid="live-broadcast-drag-handle"
                onPointerDown={handleDragStartPointer}
                onKeyDown={handleDragHandleKeyDown}
                title={dockButtonTitle}
                aria-label={dockButtonTitle}
                className="flex h-6 w-6 cursor-grab items-center justify-center rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-muted)] hover:border-[var(--sh-accent-text)] hover:text-[var(--sh-text-primary)] active:cursor-grabbing"
              >
                <GripVertical className="h-3 w-3" />
              </button>
              <button
                type="button"
                data-testid="live-broadcast-dock-cycle"
                onClick={handleCycleDockEdge}
                title={dockButtonTitle}
                aria-label={dockButtonTitle}
                className="flex h-6 w-6 items-center justify-center rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-accent-text)] hover:text-[var(--sh-text-primary)]"
              >
                {renderEdgeIcon(edge)}
              </button>
              <button
                type="button"
                onClick={onToggleCollapsed}
                aria-expanded={false}
                aria-label={isNl ? 'Broadcast-strook uitklappen' : 'Expand broadcast strip'}
                title={isNl ? 'Uitklappen' : 'Expand'}
                className="flex h-6 w-6 items-center justify-center rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
              >
                {edge === 'right' ? (
                  <ChevronLeft className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
              <span className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-elevated)] px-1 py-0.5 font-mono text-[9.5px] text-[var(--sh-accent-text)]">
                {games.length}
              </span>
            </div>

            <button
              type="button"
              data-testid="live-broadcast-close-btn"
              onClick={() => void stopBroadcastSession()}
              aria-label={isNl ? 'Sluit live broadcast' : 'Close live broadcast'}
              title={isNl ? 'Sluit broadcast' : 'Close broadcast'}
              className="flex h-6 w-6 items-center justify-center rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-status-danger-border)] hover:bg-[var(--sh-status-danger-bg)] hover:text-[var(--sh-status-danger)]"
            >
              <X className="h-3 w-3" />
            </button>
          </section>
        </>
      );
    }

    return (
      <>
        {dragPreviewOverlay}
        <section
          aria-label={isNl ? 'Live Broadcast Strook' : 'Live Broadcast Strip'}
          data-testid="live-broadcast-strip"
          data-dock-edge={edge}
          className={`broadcast-strip flex h-[34px] w-full min-w-0 shrink-0 items-center justify-between gap-2 overflow-hidden bg-[var(--sh-bg-subtle)] px-2.5 text-[11px] text-[var(--sh-text-primary)] ${edgeBorderClass}`}
        >
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              data-testid="live-broadcast-drag-handle"
              onPointerDown={handleDragStartPointer}
              onKeyDown={handleDragHandleKeyDown}
              title={dockButtonTitle}
              aria-label={dockButtonTitle}
              className="inline-flex h-5 w-5 shrink-0 cursor-grab items-center justify-center rounded-[2px] text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] active:cursor-grabbing"
            >
              <GripVertical className="h-3 w-3" />
            </button>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-[var(--sh-accent-text)]">
              <Radio className="h-2.5 w-2.5" />
              {sourceBadge}
            </span>
            <span className="truncate font-medium text-[var(--sh-text-primary)]">{sourceLabel}</span>
            <span className="shrink-0 font-mono text-[10px] text-[var(--sh-text-muted)]">
              ({games.length})
            </span>
            {alerts.length > 0 && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--sh-text-secondary)]">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: hasCriticalAlert
                      ? 'var(--sh-status-danger)'
                      : 'var(--sh-accent-text)',
                  }}
                />
                <span>
                  {isNl ? `Meldingen (${alerts.length})` : `Alerts (${alerts.length})`}
                </span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-testid="live-broadcast-dock-cycle"
              onClick={handleCycleDockEdge}
              title={dockButtonTitle}
              aria-label={dockButtonTitle}
              className="inline-flex h-6 items-center gap-1 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-1.5 text-[10px] font-medium text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-accent-text)] hover:text-[var(--sh-text-primary)]"
            >
              {renderEdgeIcon(edge)}
              <span className="hidden sm:inline">{getEdgeLabel(edge, isNl)}</span>
            </button>
            <button
              type="button"
              onClick={onOpenModal}
              aria-label={isNl ? 'Open Broadcast-browser' : 'Open Browser'}
              className="inline-flex h-6 items-center gap-1 rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 text-[10.5px] font-medium text-[var(--sh-text-primary)] transition hover:border-[var(--sh-accent-text)]"
            >
              <ExternalLink className="h-2.5 w-2.5 text-[var(--sh-accent-text)]" />
              <span>{isNl ? 'Browser' : 'Open Browser'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-expanded={false}
              aria-label={isNl ? 'Broadcast-strook uitklappen' : 'Expand broadcast strip'}
              className="inline-flex h-6 w-6 items-center justify-center rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              {edge === 'bottom' ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              data-testid="live-broadcast-close-btn"
              onClick={() => void stopBroadcastSession()}
              aria-label={isNl ? 'Stop live broadcast-sessie' : 'Stop live broadcast session'}
              title={isNl ? 'Sluit broadcast' : 'Close broadcast'}
              className="inline-flex h-6 w-6 items-center justify-center rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-status-danger-border)] hover:bg-[var(--sh-status-danger-bg)] hover:text-[var(--sh-status-danger)]"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        </section>
      </>
    );
  }

  const renderControlsCluster = () => (
    <div className="flex shrink-0 items-center gap-1">
      <button
        type="button"
        onClick={() => setFollowLive((v) => !v)}
        aria-pressed={followLive}
        aria-label={
          followLive
            ? isNl
              ? 'Pauzeer live volgen'
              : 'Pause live following'
            : isNl
              ? 'Hervat live volgen'
              : 'Resume live following'
        }
        title={
          followLive
            ? isNl
              ? 'Volgt live (klik om te pauzeren)'
              : 'Following live (click to pause)'
            : isNl
              ? 'Gepauzeerd (klik om te volgen)'
              : 'Paused (click to follow)'
        }
        className={`inline-flex h-5 items-center gap-1 rounded-[3px] border px-1.5 text-[9.5px] font-medium transition ${
          followLive
            ? 'border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] text-[var(--sh-text-primary)]'
            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
        }`}
      >
        {followLive ? (
          <Pause className="h-2.5 w-2.5 text-[var(--sh-accent-text)]" />
        ) : (
          <Play className="h-2.5 w-2.5" />
        )}
        <span>{followLive ? (isNl ? 'Live' : 'Live') : isNl ? 'Pauze' : 'Paused'}</span>
      </button>

      <button
        type="button"
        onClick={onOpenModal}
        aria-label={isNl ? 'Open Broadcast-browser' : 'Open Browser'}
        title={isNl ? 'Open Broadcast-browser' : 'Open Browser'}
        className="inline-flex h-5 items-center gap-1 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-1.5 text-[9.5px] font-medium text-[var(--sh-text-primary)] transition hover:border-[var(--sh-accent-text)] hover:bg-[var(--sh-bg-elevated)]"
      >
        <ExternalLink className="h-2.5 w-2.5 text-[var(--sh-accent-text)]" />
        {!isVertical && <span className="hidden sm:inline">{isNl ? 'Browser' : 'Browser'}</span>}
      </button>

      <button
        type="button"
        data-testid="live-broadcast-dock-cycle"
        onClick={handleCycleDockEdge}
        aria-label={dockButtonTitle}
        title={dockButtonTitle}
        className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-accent-text)] hover:text-[var(--sh-text-primary)]"
      >
        {renderEdgeIcon(edge)}
      </button>

      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-expanded={true}
        aria-label={isNl ? 'Broadcast-strook inklappen' : 'Collapse broadcast strip'}
        title={isNl ? 'Inklappen' : 'Collapse'}
        className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
      >
        {edge === 'right' ? (
          <ChevronRight className="h-3 w-3" />
        ) : edge === 'left' ? (
          <ChevronLeft className="h-3 w-3" />
        ) : edge === 'bottom' ? (
          <ChevronDown className="h-3 w-3" />
        ) : (
          <ChevronUp className="h-3 w-3" />
        )}
      </button>

      <button
        type="button"
        data-testid="live-broadcast-close-btn"
        onClick={() => void stopBroadcastSession()}
        aria-label={isNl ? 'Stop live broadcast-sessie' : 'Stop live broadcast session'}
        title={isNl ? 'Sluit broadcast' : 'Close broadcast'}
        className="inline-flex h-5 w-5 items-center justify-center rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-status-danger-border)] hover:bg-[var(--sh-status-danger-bg)] hover:text-[var(--sh-status-danger)]"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );

  const renderAlertsRow = () => (
    <div
      aria-live="polite"
      data-testid="broadcast-noc-triage-row"
      className="flex min-w-0 items-center gap-1 overflow-x-auto pb-0.5"
    >
      <button
        type="button"
        data-testid="broadcast-alerts-filter-btn"
        onClick={() => setAlertsOnly((v) => !v)}
        aria-pressed={alertsOnly}
        aria-label={
          isNl
            ? `Filter op partijen met meldingen (${alerts.length})`
            : `Filter games with alerts (${alerts.length})`
        }
        className={`inline-flex shrink-0 items-center gap-1 rounded-[3px] border px-1.5 py-0.5 text-[9.5px] font-semibold transition ${
          alertsOnly
            ? 'border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] text-[var(--sh-text-primary)]'
            : alerts.length > 0
              ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] hover:border-[var(--sh-accent-text)]'
              : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-muted)]'
        }`}
      >
        {alerts.length > 0 && (
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{
              backgroundColor: hasCriticalAlert
                ? 'var(--sh-status-danger)'
                : 'var(--sh-accent-text)',
            }}
          />
        )}
        <span>{isNl ? `Meldingen (${alerts.length})` : `Alerts (${alerts.length})`}</span>
      </button>

      <button
        type="button"
        data-testid="broadcast-drama-triage-btn"
        onClick={() => setDramaTriageSort((v) => !v)}
        aria-pressed={dramaTriageSort}
        title={
          isNl
            ? 'NOC Drama-Triage: sorteer live borden op samengestelde Drama-score (ΔWin% × scherpte × tijdnood)'
            : 'NOC Drama Triage: sort live boards by composite Drama score (ΔWin% × sharpness × time pressure)'
        }
        className={`inline-flex shrink-0 items-center gap-1 rounded-[3px] border px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums transition ${
          dramaTriageSort
            ? 'border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] text-[var(--sh-text-primary)]'
            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] text-[var(--sh-text-secondary)] hover:border-[var(--sh-accent-text)] hover:text-[var(--sh-text-primary)]'
        }`}
      >
        <span>{isNl ? 'Drama-Triage' : 'Drama Triage'}</span>
      </button>

      {alerts.slice(0, 4).map((alert) => {
        const targetGame = gameById.get(alert.gameId);
        const isCritical = alert.severity === 'critical';
        const shortKind =
          alert.kind === 'eval-swing'
            ? isNl
              ? 'Eval'
              : 'Eval Swing'
            : isNl
              ? 'Tijdnood'
              : 'Time Trouble';
        const lastName = alert.white.split(',')[0].split(' ')[0];
        return (
          <button
            type="button"
            key={alert.id}
            data-testid={`broadcast-drama-alert-${alert.gameId}`}
            onClick={() => {
              if (targetGame) selectBroadcastGame(targetGame);
            }}
            title={`${alert.headline} — ${alert.detail}`}
            aria-label={`${shortKind}: ${alert.white} vs ${alert.black}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-[3px] border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] px-1.5 py-0.5 text-[9px] font-medium text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-accent-text)] hover:text-[var(--sh-text-primary)]"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full"
              style={{
                backgroundColor: isCritical ? 'var(--sh-status-danger)' : 'var(--sh-accent-text)',
              }}
            />
            <span className="max-w-[92px] truncate">
              {shortKind} · {lastName}
            </span>
            {typeof alert.dramaScore === 'number' && alert.dramaScore > 0 && (
              <span className="font-mono text-[8.5px] tabular-nums text-[var(--sh-text-muted)]">
                D{alert.dramaScore}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const renderGameCard = (game: BroadcastBoardGame) => {
    const snap = snapshotsByGameId.get(game.id) ?? extractBroadcastGameSnapshot(game);
    const liveClk = liveBroadcast.liveClocksByGameId?.[game.id];
    const whiteClockText = liveClk?.white ?? snap.whiteClock;
    const blackClockText = liveClk?.black ?? snap.blackClock;
    const flagFallen = liveClk?.flagFallen ?? null;
    const isSelected = game.id === activeGameId;
    const gameAlerts = alertsByGameId.get(game.id) ?? [];
    const topAlert = gameAlerts[0];

    return (
      <div
        key={game.id}
        className={`flex ${
          isVertical ? 'w-full' : 'h-[78px]'
        } shrink-0 items-center justify-between gap-1 rounded-[4px] border p-1 transition ${
          isSelected
            ? 'border-[var(--sh-accent-text,var(--shamata-accent,#C99A5B))] bg-[var(--sh-bg-elevated)]'
            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-panel)] hover:border-[var(--sh-border-strong)]'
        }`}
      >
        <button
          type="button"
          onClick={() => selectBroadcastGame(game)}
          aria-pressed={isSelected}
          aria-label={
            isNl
              ? `Volg ${game.white} tegen ${game.black} (${game.result})`
              : `Watch ${game.white} vs ${game.black} (${game.result})`
          }
          className="flex h-full min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-[3px] text-left focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--sh-accent-text)]"
        >
          <div className="shrink-0 origin-left scale-95">
            <MiniPreviewBoard
              fen={snap.fen}
              pieceSet={pieceSet}
              boardTheme={boardTheme}
              size={52}
            />
          </div>

          <div
            className={`flex h-full ${
              isVertical ? 'min-w-0 flex-1' : 'w-[142px]'
            } min-w-0 flex-col justify-between py-0.5 pr-1`}
          >
            {/* White player row */}
            <div className="flex min-w-0 items-center justify-between gap-1 text-[10.5px]">
              <span className="truncate font-semibold text-[var(--sh-text-primary)]">
                {game.white}
                {game.whiteElo ? (
                  <span className="ml-1 font-mono text-[9px] font-normal text-[var(--sh-text-muted)]">
                    {game.whiteElo}
                  </span>
                ) : null}
              </span>
              {whiteClockText && (
                <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-[var(--sh-accent-text)]">
                  {whiteClockText}
                </span>
              )}
            </div>

            {/* Black player row */}
            <div className="flex min-w-0 items-center justify-between gap-1 text-[10.5px]">
              <span className="truncate font-semibold text-[var(--sh-text-secondary)]">
                {game.black}
                {game.blackElo ? (
                  <span className="ml-1 font-mono text-[9px] font-normal text-[var(--sh-text-muted)]">
                    {game.blackElo}
                  </span>
                ) : null}
              </span>
              {blackClockText && (
                <span className="shrink-0 font-mono text-[9.5px] tabular-nums text-[var(--sh-accent-text)]">
                  {blackClockText}
                </span>
              )}
            </div>

            {/* Bottom status row: ply/eval + flag/alert + result */}
            <div className="flex min-w-0 items-center justify-between gap-1 text-[9.5px]">
              <div className="flex min-w-0 items-center gap-1">
                {flagFallen ? (
                  <span
                    data-testid={`broadcast-flag-badge-${game.id}`}
                    className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] px-1 py-0 font-mono text-[8.5px] font-semibold tabular-nums text-[var(--sh-status-danger)]"
                  >
                    FLAG · D100
                  </span>
                ) : topAlert ? (
                  <span
                    title={topAlert.headline}
                    data-testid={`broadcast-card-drama-badge-${game.id}`}
                    className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-1 py-0 font-mono text-[8.5px] font-semibold tabular-nums text-[var(--sh-text-secondary)]"
                  >
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          topAlert.severity === 'critical'
                            ? 'var(--sh-status-danger)'
                            : 'var(--sh-accent-text)',
                      }}
                    />
                    <span>
                      {topAlert.kind === 'eval-swing' ? 'Eval' : 'Clk'}
                      {typeof topAlert.dramaScore === 'number' && topAlert.dramaScore > 0
                        ? ` · D${topAlert.dramaScore}`
                        : ''}
                    </span>
                  </span>
                ) : (
                  <span className="truncate font-mono text-[var(--sh-text-muted)]">
                    {Math.ceil(snap.plyCount / 2)}m
                  </span>
                )}
              </div>
              <span className="shrink-0 font-mono font-bold text-[var(--sh-accent-text)]">
                {game.result || '*'}
              </span>
            </div>
          </div>
        </button>

        {/* Sibling 1-click cross-pillar CTA & icon buttons */}
        <div className="flex h-full shrink-0 flex-col justify-between border-l border-[var(--sh-border-subtle)] pl-1.5">
          <button
            type="button"
            data-testid={
              game.id === primaryAnalyzeGameId
                ? 'broadcast-next-step-analyze'
                : `broadcast-next-step-analyze-${game.id}`
            }
            onClick={() =>
              onAnalyzeInStudio ? onAnalyzeInStudio(game) : selectBroadcastGame(game)
            }
            aria-label={`${t(lang, 'nextStepAnalyzeStory')}: ${game.white} – ${game.black}`}
            title={t(lang, 'nextStepAnalyzeStory')}
            className="inline-flex h-[24px] items-center justify-center gap-1 rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 text-[9.5px] font-semibold whitespace-nowrap text-[var(--sh-text-primary)] transition hover:border-[var(--sh-accent-text)]"
          >
            <Microscope className="h-2.5 w-2.5 shrink-0 text-[var(--sh-accent-text)]" />
            <span>{t(lang, 'nextStepAnalyzeStory')}</span>
          </button>
          <div className="flex items-center justify-between gap-0.5">
            <button
              type="button"
              onClick={() =>
                onAddToRepertoire ? onAddToRepertoire(game) : sendGameToRepertoire(game)
              }
              aria-label={
                isNl
                  ? `Opslaan in Repertoire: ${game.white} – ${game.black}`
                  : `Save to Repertoire: ${game.white} – ${game.black}`
              }
              title={isNl ? 'Opslaan in Repertoire' : 'Save to Repertoire'}
              className="flex h-[22px] w-[24px] items-center justify-center rounded-[3px] text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-accent-text)]"
            >
              <BookOpen className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => sendGameToHorizon(game, true)}
              aria-label={
                isNl
                  ? `Open in Horizon Minimax: ${game.white} – ${game.black}`
                  : `Open in Horizon Minimax: ${game.white} – ${game.black}`
              }
              title={isNl ? 'Open in Horizon Minimax' : 'Open in Horizon Minimax'}
              className="flex h-[22px] w-[24px] items-center justify-center rounded-[3px] text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-accent-text)]"
            >
              <Compass className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => void saveGameToDatabase(game)}
              aria-label={
                isNl
                  ? `Opslaan in Database: ${game.white} – ${game.black}`
                  : `Save to Database: ${game.white} – ${game.black}`
              }
              title={isNl ? 'Opslaan in Database' : 'Save to Database'}
              className="flex h-[22px] w-[24px] items-center justify-center rounded-[3px] text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
            >
              <Database className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  if (isVertical) {
    return (
      <>
        {dragPreviewOverlay}
        <section
          aria-label={isNl ? 'Live Broadcast Strook' : 'Live Broadcast Strip'}
          data-testid="live-broadcast-strip"
          data-dock-edge={edge}
          className={`broadcast-strip flex h-full w-[288px] shrink-0 flex-col overflow-hidden bg-[var(--sh-bg-subtle)] text-[var(--sh-text-primary)] ${edgeBorderClass}`}
        >
          <div className="space-y-1.5 border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-2">
            <div className="flex min-w-0 items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  data-testid="live-broadcast-drag-handle"
                  onPointerDown={handleDragStartPointer}
                  onKeyDown={handleDragHandleKeyDown}
                  title={dockButtonTitle}
                  aria-label={dockButtonTitle}
                  className="inline-flex h-5 w-5 shrink-0 cursor-grab items-center justify-center rounded-[2px] text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] active:cursor-grabbing"
                >
                  <GripVertical className="h-3 w-3" />
                </button>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[var(--sh-accent-text)]">
                  <Radio className="h-2.5 w-2.5" />
                  {sourceBadge}
                </span>
                <span
                  title={sourceLabel}
                  className="truncate text-[11px] font-semibold text-[var(--sh-text-primary)]"
                >
                  {sourceLabel}
                </span>
              </div>
              {renderControlsCluster()}
            </div>
            {renderAlertsRow()}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overflow-x-hidden p-2">
            {displayedGames.length === 0 ? (
              <div className="p-2 text-[11px] text-[var(--sh-text-muted)]">
                {alertsOnly
                  ? isNl
                    ? 'Geen actieve partijen met meldingen.'
                    : 'No games currently match active alerts.'
                  : isNl
                    ? 'Wachten op partijen van deze bron...'
                    : 'Waiting for games from this broadcast source...'}
              </div>
            ) : (
              displayedGames.map(renderGameCard)
            )}
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      {dragPreviewOverlay}
      <section
        aria-label={isNl ? 'Live Broadcast Strook' : 'Live Broadcast Strip'}
        data-testid="live-broadcast-strip"
        data-dock-edge={edge}
        className={`broadcast-strip flex h-[90px] max-h-[96px] w-full min-w-0 shrink-0 items-center gap-2 overflow-hidden bg-[var(--sh-bg-subtle)] px-2 py-1 text-[var(--sh-text-primary)] ${edgeBorderClass}`}
      >
        {/* Left: Drag Grip, Source Badge, Controls & Alert Filter Pills */}
        <div className="flex h-full w-[268px] shrink-0 flex-col justify-between overflow-hidden border-r border-[var(--sh-border-subtle)] pr-2">
          <div className="flex min-w-0 items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-1">
              <button
                type="button"
                data-testid="live-broadcast-drag-handle"
                onPointerDown={handleDragStartPointer}
                onKeyDown={handleDragHandleKeyDown}
                title={dockButtonTitle}
                aria-label={dockButtonTitle}
                className="inline-flex h-5 w-4 shrink-0 cursor-grab items-center justify-center rounded-[2px] text-[var(--sh-text-muted)] hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)] active:cursor-grabbing"
              >
                <GripVertical className="h-3 w-3" />
              </button>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-[3px] border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[var(--sh-accent-text)]">
                <Radio className="h-2.5 w-2.5" />
                {sourceBadge}
              </span>
              <span
                title={sourceLabel}
                className="truncate text-[11px] font-semibold text-[var(--sh-text-primary)]"
              >
                {sourceLabel}
              </span>
            </div>

            {renderControlsCluster()}
          </div>

          {renderAlertsRow()}
        </div>

        {/* Right: Horizontally scrollable mini-board cards */}
        <div className="flex h-full min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overflow-y-hidden">
          {displayedGames.length === 0 ? (
            <div className="px-2 text-[11px] text-[var(--sh-text-muted)]">
              {alertsOnly
                ? isNl
                  ? 'Geen actieve partijen met meldingen.'
                  : 'No games currently match active alerts.'
                : isNl
                  ? 'Wachten op partijen van deze bron...'
                  : 'Waiting for games from this broadcast source...'}
            </div>
          ) : (
            displayedGames.map(renderGameCard)
          )}
        </div>
      </section>
    </>
  );
};
