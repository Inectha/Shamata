import {
  AlertTriangle,
  Award,
  BookmarkPlus,
  Bot,
  Cloud,
  Download,
  FastForward,
  FileText,
  Flag,
  Handshake,
  Lightbulb,
  Loader2,
  Microscope,
  Pause,
  Play,
  RefreshCw,
  Repeat2,
  Save,
  Settings2,
  ShieldCheck,
  Square,
  Swords,
  Trophy,
  Undo2,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { getTurnFromFen, INITIAL_FEN, normalizeEpd } from '../core/chessRules';
import { computeAdaptiveTargetElo, isProvisionalRating } from '../core/eloRating';
import { formatEval } from '../core/gmMetrics';
import {
  computeMatchStats,
  computeSprtStatus,
  formatContenderDisplayLabel,
  type EngineMatchConfig,
  type EngineMatchGameRecord,
  type EngineMatchOpeningMode,
  type EngineMatchState,
  type EngineMatchTimeMode,
} from '../core/engineMatch';
import { t } from '../core/i18n';
import type {
  AdaptiveEloOffset,
  BlunderCoachSensitivity,
  CloudEngineConfig,
  EngineConfig,
  EnginePaceId,
  LanguageId,
  PieceColor,
  PlayConfig,
  PlayerRatingLedger,
  PlaySession,
  SparringEloMode,
} from '../types/chess';

interface PlaySparPanelProps {
  mode?: 'all' | 'sparring' | 'match';
  lang: LanguageId;
  currentFen: string;
  engines: EngineConfig[];
  cloudEngines: CloudEngineConfig[];
  playSession: PlaySession | null;
  hintLoading: boolean;
  ratingLedger: PlayerRatingLedger;
  engineMatch: EngineMatchState | null;
  hasOpeningBooks: boolean;
  onOpenRatingModal: () => void;
  onStartPlaySession: (config: PlayConfig) => void;
  onRematch: (swapColors: boolean) => void;
  onExitToSetup: () => void;
  onResignPlaySession: () => void;
  onOfferDraw: () => void;
  onTakebackPlayMove: () => void;
  onForceEngineMoveNow: () => void;
  onRequestHint: () => void;
  onCoachTakeback: () => void;
  onCoachPlayAnyway: () => void;
  onSaveGamePgn: () => void;
  onSaveGameToLibrary: () => void;
  onSwitchToPostMortem: () => void;
  onAnalyzeInStudio?: () => void;
  onStartEngineMatch: (config: EngineMatchConfig) => void;
  onTogglePauseMatchAfterGame: () => void;
  onStopEngineMatch: () => void;
  onExitEngineMatchToSetup: () => void;
  onSelectMatchGame: (game: EngineMatchGameRecord) => void;
  onExportMatchPgn: () => void;
  onExportMatchPdf: () => void;
}

function formatClockMs(ms: number): string {
  const safeSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export const PlaySparPanel: React.FC<PlaySparPanelProps> = ({
  mode = 'all',
  lang,
  currentFen,
  engines,
  cloudEngines,
  playSession,
  hintLoading,
  ratingLedger,
  engineMatch,
  hasOpeningBooks,
  onOpenRatingModal,
  onStartPlaySession,
  onRematch,
  onExitToSetup,
  onResignPlaySession,
  onOfferDraw,
  onTakebackPlayMove,
  onForceEngineMoveNow,
  onRequestHint,
  onCoachTakeback,
  onCoachPlayAnyway,
  onSaveGamePgn,
  onSaveGameToLibrary,
  onSwitchToPostMortem,
  onAnalyzeInStudio,
  onStartEngineMatch,
  onTogglePauseMatchAfterGame,
  onStopEngineMatch,
  onExitEngineMatchToSetup,
  onSelectMatchGame,
  onExportMatchPgn,
  onExportMatchPdf,
}) => {
  const isNl = lang === 'nl';
  const [panelTabState, setPanelTab] = useState<'sparring' | 'match'>(
    mode === 'match' ? 'match' : 'sparring'
  );
  const panelTab: 'sparring' | 'match' =
    mode === 'match' ? 'match' : mode === 'sparring' ? 'sparring' : panelTabState;

  // Auto-focus active tab when session or match starts
  useEffect(() => {
    if (engineMatch && (engineMatch.status === 'running' || engineMatch.status === 'paused')) {
      setPanelTab('match');
    } else if (playSession?.active) {
      setPanelTab('sparring');
    }
  }, [engineMatch, playSession?.active]);

  // --- Human vs. Engine Sparring State ---
  const [selectedEngineId, setSelectedEngineId] = useState<string>(
    engines[0]?.id ?? cloudEngines[0]?.id ?? ''
  );
  const [colorChoice, setColorChoice] = useState<'w' | 'b' | 'random'>('w');
  const isProgressedPosition = useMemo(
    () => normalizeEpd(currentFen) !== normalizeEpd(INITIAL_FEN),
    [currentFen]
  );
  const currentTurn = useMemo(() => getTurnFromFen(currentFen), [currentFen]);
  const [fromCurrentPos, setFromCurrentPos] = useState<boolean>(isProgressedPosition);
  const [timeId, setTimeId] = useState('10+5');
  const [enginePace, setEnginePace] = useState<EnginePaceId>('normal');
  const [humanThinkTime, setHumanThinkTime] = useState<boolean>(() => {
    try {
      return localStorage.getItem('shamata_human_think_time') !== 'false';
    } catch {
      return true;
    }
  });
  const handleToggleHumanThinkTime = (next: boolean) => {
    setHumanThinkTime(next);
    try {
      localStorage.setItem('shamata_human_think_time', String(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const [eloMode, setEloMode] = useState<SparringEloMode>('adaptive');
  const [adaptiveOffset, setAdaptiveOffset] = useState<AdaptiveEloOffset>(0);
  const [eloValue, setEloValue] = useState(1900);
  const [wantRated, setWantRated] = useState(true);
  const [coachSensitivity, setCoachSensitivity] = useState<BlunderCoachSensitivity>('blunders');
  const [thinkingElapsedSec, setThinkingElapsedSec] = useState(0);

  // --- Engine Match Setup State ---
  const [contenderAEngineId, setContenderAEngineId] = useState<string>(engines[0]?.id ?? '');
  const [contenderAEloLimit, setContenderAEloLimit] = useState<number | null>(null);
  const [contenderAStyle, setContenderAStyle] = useState<string>('');

  const [contenderBEngineId, setContenderBEngineId] = useState<string>(
    engines[1]?.id ?? engines[0]?.id ?? ''
  );
  const [contenderBEloLimit, setContenderBEloLimit] = useState<number | null>(
    engines.length === 1 ? 2100 : null
  );
  const [contenderBStyle, setContenderBStyle] = useState<string>('');

  const [matchTotalGames, setMatchTotalGames] = useState<number>(4);
  const [matchSwapColors, setMatchSwapColors] = useState<boolean>(true);
  const [matchTimeMode, setMatchTimeMode] = useState<EngineMatchTimeMode>('clock');
  const [matchMovetimeMs, setMatchMovetimeMs] = useState<number>(1000);
  const [matchClockPreset, setMatchClockPreset] = useState<string>('1+1');
  const [matchOpeningMode, setMatchOpeningMode] = useState<EngineMatchOpeningMode>(
    hasOpeningBooks ? 'book' : 'startpos'
  );
  const [matchBookPlies, setMatchBookPlies] = useState<number>(8);
  const [matchEqualizeHw, setMatchEqualizeHw] = useState<boolean>(true);
  const [matchThreads, setMatchThreads] = useState<number>(1);
  const [matchHashMb, setMatchHashMb] = useState<number>(64);
  const [matchAdjudicateDraw, setMatchAdjudicateDraw] = useState<boolean>(true);
  const [matchAdjudicateResign, setMatchAdjudicateResign] = useState<boolean>(true);
  const [matchSprtEnabled, setMatchSprtEnabled] = useState<boolean>(false);
  const [matchSprtElo0, setMatchSprtElo0] = useState<number>(0);
  const [matchSprtElo1, setMatchSprtElo1] = useState<number>(10);

  useEffect(() => {
    if (!contenderAEngineId && engines[0]) setContenderAEngineId(engines[0].id);
    if (!contenderBEngineId && (engines[1] || engines[0])) {
      setContenderBEngineId((engines[1] ?? engines[0]).id);
    }
  }, [contenderAEngineId, contenderBEngineId, engines]);

  useEffect(() => {
    setFromCurrentPos(isProgressedPosition);
  }, [currentFen, isProgressedPosition]);

  const timeControls = [
    {
      id: 'none',
      label: isNl ? 'Geen klok (Ontspannen / Studie)' : 'No Clock (Casual / Study)',
      value: null,
    },
    {
      id: '3+2',
      label: '3 + 2 Blitz',
      value: { label: '3+2', initialSec: 180, incrementSec: 2 },
    },
    {
      id: '5+3',
      label: '5 + 3 Blitz',
      value: { label: '5+3', initialSec: 300, incrementSec: 3 },
    },
    {
      id: '10+5',
      label: '10 + 5 Rapid',
      value: { label: '10+5', initialSec: 600, incrementSec: 5 },
    },
    {
      id: '15+10',
      label: isNl ? '15 + 10 Klassiek' : '15 + 10 Classical',
      value: { label: '15+10', initialSec: 900, incrementSec: 10 },
    },
  ];

  const matchClockPresets = [
    { id: '0.5+0.5', label: '30s + 0.5s Bullet', initialSec: 30, incrementSec: 0.5 },
    { id: '1+1', label: '1m + 1s Bullet', initialSec: 60, incrementSec: 1 },
    { id: '3+2', label: '3m + 2s Blitz', initialSec: 180, incrementSec: 2 },
    { id: '5+3', label: '5m + 3s Blitz', initialSec: 300, incrementSec: 3 },
  ];

  const enginePaces: Array<{ id: EnginePaceId; label: string }> = [
    { id: 'fast', label: isNl ? 'Vlot (~0.7s)' : 'Fast (~0.7s)' },
    { id: 'normal', label: isNl ? 'Normaal (~1.5s)' : 'Normal (~1.5s)' },
    { id: 'deep', label: isNl ? 'Diep (~3.5s)' : 'Deep (~3.5s)' },
    { id: 'clock', label: isNl ? 'Volg klok (max 5s)' : 'Follow clock (max 5s)' },
  ];

  const selectedLocal = engines.find((e) => e.id === selectedEngineId);
  const selectedCloud = !selectedLocal
    ? cloudEngines.find((c) => c.id === selectedEngineId)
    : undefined;
  const effectiveEngineId =
    selectedLocal?.id ?? selectedCloud?.id ?? engines[0]?.id ?? cloudEngines[0]?.id ?? '';
  const effectiveKind: 'local' | 'cloud' = selectedLocal
    ? 'local'
    : selectedCloud
      ? 'cloud'
      : engines[0]
        ? 'local'
        : 'cloud';
  const effectiveCloud = cloudEngines.find((c) => c.id === effectiveEngineId);

  const adaptiveTargetElo = useMemo(
    () => computeAdaptiveTargetElo(ratingLedger.currentElo, adaptiveOffset),
    [adaptiveOffset, ratingLedger.currentElo]
  );

  const resolvedEloLimit =
    eloMode === 'adaptive' ? adaptiveTargetElo : eloMode === 'manual' ? eloValue : null;

  const ratedDisallowedReason = useMemo(() => {
    if (effectiveKind === 'cloud') {
      return isNl
        ? 'Cloud-engines hebben geen gekalibreerde UCI_Elo'
        : 'Cloud engines do not expose calibrated UCI_Elo';
    }
    if (fromCurrentPos && isProgressedPosition) {
      return isNl
        ? 'Partijen vanuit een eigen bordstelling zijn altijd Unrated'
        : 'Games from custom board positions are always Unrated';
    }
    if (eloMode === 'full') {
      return isNl
        ? 'Kies Adaptief of Handmatig Elo voor een eerlijke Rated berekening'
        : 'Select Adaptive or Manual Elo for Rated game calculation';
    }
    return undefined;
  }, [effectiveKind, eloMode, fromCurrentPos, isNl, isProgressedPosition]);

  const effectiveRated = wantRated && !ratedDisallowedReason;

  useEffect(() => {
    if (!playSession?.engineThinking || !playSession.thinkingStartedAt) {
      setThinkingElapsedSec(0);
      return;
    }
    const tick = () => {
      const elapsed = Math.max(0, (Date.now() - playSession.thinkingStartedAt!) / 1000);
      setThinkingElapsedSec(elapsed);
    };
    tick();
    const id = setInterval(tick, 150);
    return () => clearInterval(id);
  }, [playSession?.engineThinking, playSession?.thinkingStartedAt]);

  const handleStartSparring = () => {
    if (!effectiveEngineId) return;
    const playerColor: PieceColor =
      colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    const tc = timeControls.find((tcItem) => tcItem.id === timeId)?.value ?? null;

    onStartPlaySession({
      engineId: effectiveEngineId,
      engineKind: effectiveKind,
      playerColor,
      startFromCurrentPosition: fromCurrentPos,
      timeControl: tc,
      eloLimit: resolvedEloLimit,
      eloMode,
      adaptiveOffset,
      rated: effectiveRated,
      unratedReason: effectiveRated
        ? undefined
        : ratedDisallowedReason || (isNl ? 'Vrije trainingspartij' : 'Unrated training game'),
      coachSensitivity: effectiveRated ? 'off' : coachSensitivity,
      enginePace,
      humanThinkTime,
    });
  };

  const handleStartMatch = () => {
    const engA = engines.find((e) => e.id === contenderAEngineId) ?? engines[0];
    const engB = engines.find((e) => e.id === contenderBEngineId) ?? engines[0];
    if (!engA || !engB) return;

    const clockSpec =
      matchClockPresets.find((p) => p.id === matchClockPreset) ?? matchClockPresets[1];

    onStartEngineMatch({
      contenderA: {
        engineId: engA.id,
        name: engA.name,
        eloLimit: contenderAEloLimit,
        stylePreset: contenderAStyle || undefined,
      },
      contenderB: {
        engineId: engB.id,
        name: engB.name,
        eloLimit: contenderBEloLimit,
        stylePreset: contenderBStyle || undefined,
      },
      totalGames: matchTotalGames,
      swapColors: matchSwapColors,
      timeMode: matchTimeMode,
      movetimeMs: matchMovetimeMs,
      clockInitialSec: clockSpec.initialSec,
      clockIncrementSec: clockSpec.incrementSec,
      openingMode: matchOpeningMode,
      customStartFen: matchOpeningMode === 'current' ? currentFen : undefined,
      bookDepthPlies: matchBookPlies,
      equalizeHardware: matchEqualizeHw,
      sharedThreads: matchThreads,
      sharedHashMb: matchHashMb,
      adjudicateDraw: matchAdjudicateDraw,
      adjudicateResign: matchAdjudicateResign,
      sprt: matchSprtEnabled
        ? {
            enabled: true,
            elo0: matchSprtElo0,
            elo1: Math.max(matchSprtElo0 + 1, matchSprtElo1),
            alpha: 0.05,
            beta: 0.05,
            minGames: 20,
          }
        : undefined,
    });
  };

  const isGameOver = Boolean(playSession && playSession.active && playSession.status !== 'playing');
  const resultScoreBadge =
    playSession?.winner === 'w'
      ? '1 – 0'
      : playSession?.winner === 'b'
        ? '0 – 1'
        : playSession?.winner === 'draw'
          ? '½ – ½'
          : '*';

  const lastHistoryEntry =
    ratingLedger.history.length > 0
      ? ratingLedger.history[ratingLedger.history.length - 1]
      : null;

  const matchStats = useMemo(
    () => (engineMatch ? computeMatchStats(engineMatch.games) : null),
    [engineMatch]
  );
  const matchSprt = useMemo(
    () =>
      engineMatch?.config.sprt?.enabled
        ? computeSprtStatus(engineMatch.games, engineMatch.config.sprt, engineMatch.config.swapColors)
        : null,
    [engineMatch]
  );

  const isShamataEngine = (engineId: string) => {
    const eng = engines.find((e) => e.id === engineId);
    if (!eng) return false;
    const lower = `${eng.name} ${eng.path}`.toLowerCase();
    return lower.includes('shamata');
  };

  return (
    <div className="flex h-full w-full flex-col bg-[var(--sh-bg-panel)] text-[var(--sh-text-primary)]">
      {/* Header + Mode Switcher */}
      <div className="border-b border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-sh-accent-text" />
            <span className="text-xs font-semibold text-[var(--sh-text-primary)]">{t(lang, 'playSparTitle')}</span>
          </div>

          {panelTab === 'sparring' && playSession && playSession.active && (
            <button
              onClick={onExitToSetup}
              className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
            >
              <Settings2 className="h-3 w-3 text-sh-accent-text" />
              <span>{t(lang, 'newGameShort')}</span>
            </button>
          )}

          {panelTab === 'match' && engineMatch && engineMatch.status !== 'running' && (
            <button
              onClick={onExitEngineMatchToSetup}
              className="flex items-center gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
            >
              <Settings2 className="h-3 w-3 text-sh-accent-text" />
              <span>{isNl ? 'Nieuwe Match' : 'New Match'}</span>
            </button>
          )}
        </div>

        {/* Mode Tabs: only shown when mode === 'all' */}
        {mode === 'all' && (
          <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-md border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-0.5 text-[11px]">
            <button
              onClick={() => setPanelTab('sparring')}
              className={`flex items-center justify-center gap-1.5 rounded py-1 font-medium transition ${
                panelTab === 'sparring'
                  ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] ring-1 ring-[#C99A5B]'
                  : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
              }`}
            >
              <Swords className="h-3 w-3 text-sh-accent-text" />
              <span>{isNl ? 'Mens vs. Engine' : 'Human vs. Engine'}</span>
            </button>
            <button
              onClick={() => setPanelTab('match')}
              className={`flex items-center justify-center gap-1.5 rounded py-1 font-medium transition ${
                panelTab === 'match'
                  ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] ring-1 ring-[#C99A5B]'
                  : 'text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
              }`}
            >
              <Bot className="h-3 w-3 text-sh-accent-text" />
              <span>Engine Match</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5 text-xs">
        {panelTab === 'sparring' ? (
          <>
            {/* Compact Player Rating Bar */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5 shrink-0 text-sh-accent-text" />
                  <span className="text-[11px] text-[var(--sh-text-muted)]">
                    {isNl ? 'Jouw Spelers-Elo:' : 'Your Player Elo:'}
                  </span>
                  <span className="font-mono text-sm font-bold text-sh-accent-text">
                    {ratingLedger.currentElo}
                  </span>
                  {lastHistoryEntry && (
                    <span
                      className={`rounded px-1 py-0.5 font-mono text-[10px] font-semibold ${
                        lastHistoryEntry.delta > 0
                          ? 'bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
                          : lastHistoryEntry.delta < 0
                            ? 'bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)]'
                            : 'bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
                      }`}
                    >
                      {lastHistoryEntry.delta > 0
                        ? `+${lastHistoryEntry.delta}`
                        : lastHistoryEntry.delta}
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--sh-text-muted)]">
                  {isProvisionalRating(ratingLedger.ratedGamesCount)
                    ? isNl
                      ? `Voorlopig (${ratingLedger.ratedGamesCount}/10) · Piek ${ratingLedger.peakElo}`
                      : `Provisional (${ratingLedger.ratedGamesCount}/10) · Peak ${ratingLedger.peakElo}`
                    : isNl
                      ? `Gevestigd (${ratingLedger.ratedGamesCount} partijen) · Piek ${ratingLedger.peakElo}`
                      : `Established (${ratingLedger.ratedGamesCount} games) · Peak ${ratingLedger.peakElo}`}
                </div>
              </div>
              <button
                onClick={onOpenRatingModal}
                className="shrink-0 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--sh-text-primary)] transition hover:border-sh-accent"
              >
                {isNl ? 'Dossier' : 'Dossier'}
              </button>
            </div>

            {playSession && playSession.active ? (
              <div className="space-y-3">
                <div className="space-y-3 rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--sh-text-muted)]">
                        <span>
                          {isGameOver
                            ? t(lang, 'finishedGameAgainst')
                            : t(lang, 'activeGameAgainst')}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[9.5px] font-semibold ${
                            playSession.rated
                              ? 'border-[var(--sh-accent-text)]/50 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
                              : 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
                          }`}
                          title={playSession.unratedReason || undefined}
                        >
                          {playSession.rated ? 'RATED' : 'UNRATED'}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-[var(--sh-text-primary)]">
                        {playSession.engineKind === 'cloud' && (
                          <Cloud className="h-3.5 w-3.5 shrink-0 text-[var(--sh-text-secondary)]" />
                        )}
                        <span className="truncate">{playSession.engineName}</span>
                      </div>
                      {playSession.cloudSourceNote && (
                        <div className="mt-0.5 text-[10.5px] text-[var(--sh-text-secondary)]">
                          {playSession.cloudSourceNote}
                        </div>
                      )}
                      <div className="mt-0.5 text-[11px] text-[var(--sh-text-muted)]">
                        {t(lang, 'youPlay')}{' '}
                        <strong className="text-[var(--sh-text-primary)]">
                          {playSession.playerColor === 'w' ? t(lang, 'white') : t(lang, 'black')}
                        </strong>
                        {' · '}
                        {playSession.appliedOpponentElo ?? playSession.eloLimit
                          ? `~${playSession.appliedOpponentElo ?? playSession.eloLimit} Elo`
                          : t(lang, 'fullStrength')}
                        {playSession.timeControl
                          ? ` · ${playSession.timeControl.label}`
                          : ` · ${t(lang, 'noClock')}`}
                      </div>
                      {!playSession.rated && playSession.unratedReason && (
                        <div className="mt-0.5 text-[10px] text-[var(--sh-text-muted)]">
                          {playSession.unratedReason}
                        </div>
                      )}
                    </div>

                    {isGameOver ? (
                      <span className="rounded-md border border-[#8A6A3E] bg-[var(--sh-bg-elevated)] px-2.5 py-1 font-mono text-sm font-bold text-sh-accent-text">
                        {resultScoreBadge}
                      </span>
                    ) : (
                      <span
                        className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-medium ${
                          playSession.engineThinking
                            ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
                            : 'border-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_45%,transparent)] bg-[color-mix(in_srgb,var(--shamata-accent,#C99A5B)_14%,transparent)] text-[var(--shamata-accent,#C99A5B)]'
                        }`}
                      >
                        {playSession.engineThinking && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        <span>
                          {playSession.engineThinking
                            ? `${t(lang, 'engineThinking')} (${thinkingElapsedSec.toFixed(1)}s)`
                            : t(lang, 'yourTurn')}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Blunder Coach Intercept Banner */}
                  {!isGameOver && playSession.pendingCoachAlert && (
                    <div className="space-y-2 rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] p-3">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sh-accent-text)]" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11.5px] font-semibold text-[var(--sh-text-primary)]">
                            {isNl ? 'Blunder-Coach' : 'Blunder Coach'}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[var(--sh-text-secondary)]">
                            {isNl
                              ? `Jouw zet ${playSession.pendingCoachAlert.playerMoveSan} verliest ca. ${(playSession.pendingCoachAlert.dropCp / 100).toFixed(1)} pionnen waarde.`
                              : `Your move ${playSession.pendingCoachAlert.playerMoveSan} drops ~${(playSession.pendingCoachAlert.dropCp / 100).toFixed(1)} pawns in evaluation.`}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          onClick={onCoachTakeback}
                          className="flex items-center gap-1 rounded border border-[var(--sh-primary-border)] bg-[var(--sh-primary-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--sh-text-primary)] transition hover:bg-[var(--sh-primary-bg-hover)]"
                        >
                          <Undo2 className="h-3 w-3" />
                          <span>{isNl ? 'Neem zet terug' : 'Take Back Move'}</span>
                        </button>
                        <button
                          onClick={onCoachPlayAnyway}
                          className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] px-2.5 py-1 text-[11px] text-[var(--sh-text-primary)] transition hover:border-[var(--sh-accent-text)]"
                        >
                          {isNl ? 'Toch spelen' : 'Play Anyway'}
                        </button>
                      </div>
                    </div>
                  )}

                  {playSession.engineError && (
                    <div className="rounded border border-[var(--sh-status-danger-border)] bg-[var(--sh-status-danger-bg)] px-3 py-2 text-[11.5px] text-[var(--sh-status-danger)]">
                      {playSession.engineError}
                    </div>
                  )}

                  {isGameOver && playSession.reason && (
                    <div className="space-y-1.5 rounded-md border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-3 py-2.5 text-xs text-[var(--sh-text-primary)]">
                      <div className="flex items-center gap-2">
                        <Trophy className="h-4 w-4 shrink-0 text-[var(--sh-accent-text)]" />
                        <span>{playSession.reason}</span>
                      </div>
                      {playSession.ratingChange && (
                        <div className="flex items-center justify-between border-t border-[var(--sh-border-subtle)] pt-1.5 font-mono text-[11px]">
                          <span className="font-sans text-[var(--sh-text-secondary)]">
                            {isNl ? 'Nieuwe Spelers-Elo:' : 'Updated Player Elo:'}
                          </span>
                          <span>
                            {playSession.ratingChange.before} →{' '}
                            <strong className="text-[var(--sh-accent-text)]">
                              {playSession.ratingChange.after}
                            </strong>{' '}
                            (
                            <span
                              className={
                                playSession.ratingChange.delta >= 0
                                  ? 'text-[var(--sh-accent-text)]'
                                  : 'text-[var(--sh-text-muted)]'
                              }
                            >
                              {playSession.ratingChange.delta >= 0
                                ? `+${playSession.ratingChange.delta}`
                                : playSession.ratingChange.delta}
                            </span>
                            , K={playSession.ratingChange.kFactor})
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {!isGameOver ? (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap gap-1.5">
                        {playSession.engineThinking && (
                          <button
                            onClick={onForceEngineMoveNow}
                            className="flex items-center gap-1.5 rounded bg-[#C99A5B] px-2.5 py-1.5 text-xs font-semibold text-[#161514] hover:bg-[#D8AA6B]"
                          >
                            <FastForward className="h-3.5 w-3.5" />
                            <span>{t(lang, 'moveNowBtn')}</span>
                          </button>
                        )}

                        <button
                          onClick={onRequestHint}
                          disabled={
                            playSession.engineThinking ||
                            hintLoading ||
                            Boolean(playSession.pendingCoachAlert)
                          }
                          title={
                            playSession.rated
                              ? isNl
                                ? 'Let op: Hint zet partij om naar Unrated'
                                : 'Note: Requesting a Hint converts game to Unrated'
                              : undefined
                          }
                          className="flex items-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] transition hover:border-[var(--shamata-accent,#C99A5B)] hover:text-[var(--shamata-accent,#C99A5B)] disabled:opacity-40"
                        >
                          {hintLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Lightbulb className="h-3.5 w-3.5" />
                          )}
                          <span>{t(lang, 'hintBtn')}</span>
                        </button>

                        <button
                          onClick={onTakebackPlayMove}
                          disabled={
                            playSession.engineThinking || Boolean(playSession.pendingCoachAlert)
                          }
                          title={
                            playSession.rated
                              ? isNl
                                ? 'Let op: Terugname zet partij om naar Unrated'
                                : 'Note: Takeback converts game to Unrated'
                              : undefined
                          }
                          className="flex items-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--sh-text-secondary)] transition hover:border-sh-accent disabled:opacity-40"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          <span>{t(lang, 'takebackBtn')}</span>
                        </button>

                        <button
                          onClick={onOfferDraw}
                          className="flex items-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--sh-text-secondary)] transition hover:border-sh-accent"
                        >
                          <Handshake className="h-3.5 w-3.5" />
                          <span>{t(lang, 'drawBtn')}</span>
                        </button>

                        <button
                          onClick={onResignPlaySession}
                          className="flex items-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-status-danger-border)] hover:bg-[var(--sh-status-danger-bg)] hover:text-[var(--sh-status-danger)]"
                        >
                          <Flag className="h-3.5 w-3.5" />
                          <span>{t(lang, 'resignBtn')}</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5 border-t border-[var(--sh-border-subtle)] pt-2">
                        <button
                          onClick={onSaveGamePgn}
                          className="flex items-center gap-1.5 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5 text-[11.5px] text-[var(--sh-text-secondary)] transition hover:border-sh-accent hover:text-[var(--sh-text-primary)]"
                        >
                          <Save className="h-3.5 w-3.5 text-sh-accent-text" />
                          <span>{t(lang, 'saveAsPgnBtn')}</span>
                        </button>
                        <button
                          type="button"
                          data-testid="spar-next-step-analyze"
                          onClick={onAnalyzeInStudio ?? onSwitchToPostMortem}
                          className="flex items-center gap-1.5 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--sh-text-primary)] transition hover:border-sh-accent"
                        >
                          <Microscope className="h-3.5 w-3.5 text-sh-accent-text" />
                          <span>{t(lang, 'nextStepAnalyzeInStudio')}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => onRematch(false)}
                          className="flex items-center justify-center gap-1.5 rounded-md bg-[#C99A5B] px-3 py-2 text-xs font-semibold text-[#161514] transition hover:bg-[#D7A86A]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>{t(lang, 'rematchBtn')}</span>
                        </button>
                        <button
                          onClick={() => onRematch(true)}
                          className="flex items-center justify-center gap-1.5 rounded-md border border-[#8A6A3E] bg-[var(--sh-bg-elevated)] px-3 py-2 text-xs font-medium text-[#EBC48D] transition hover:bg-[var(--sh-bg-elevated)]"
                        >
                          <Repeat2 className="h-3.5 w-3.5" />
                          <span>{t(lang, 'swapColorsBtn')}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={onSaveGamePgn}
                          className="flex items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] transition hover:border-sh-accent"
                        >
                          <Save className="h-3.5 w-3.5 text-sh-accent-text" />
                          <span>{t(lang, 'saveAsPgnBtn')}</span>
                        </button>
                        <button
                          onClick={onSaveGameToLibrary}
                          className="flex items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] transition hover:border-sh-accent"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5 text-sh-accent-text" />
                          <span>{t(lang, 'saveToLibraryBtn')}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        data-testid="spar-next-step-analyze"
                        onClick={onAnalyzeInStudio ?? onSwitchToPostMortem}
                        className="flex w-full items-center justify-center gap-1.5 rounded border border-[#C99A5B]/60 bg-[var(--sh-bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--sh-text-primary)] transition hover:border-sh-accent hover:bg-[var(--sh-bg-elevated)]"
                      >
                        <Microscope className="h-3.5 w-3.5 text-sh-accent-text" />
                        <span>{t(lang, 'nextStepAnalyzeInStudio')}</span>
                      </button>

                      <button
                        onClick={onExitToSetup}
                        className="w-full rounded py-1.5 text-center text-[11.5px] text-[var(--sh-text-muted)] transition hover:bg-[var(--sh-bg-elevated)] hover:text-[var(--sh-text-primary)]"
                      >
                        {t(lang, 'backToNewGameSetup')}
                      </button>
                    </div>
                  )}
                </div>

                {isGameOver && (
                  <p className="px-1 text-[11px] text-[var(--sh-text-muted)]">{t(lang, 'gameOverReviewTip')}</p>
                )}
              </div>
            ) : (
              /* Sparring Setup Form */
              <div className="space-y-2">
                <div>
                  <label className="mb-0.5 block text-[11px] font-medium text-[var(--sh-text-muted)]">
                    {t(lang, 'uciOpponent')}
                  </label>
                  {engines.length === 0 && cloudEngines.length === 0 ? (
                    <div className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2.5 text-[var(--sh-text-muted)]">
                      {t(lang, 'addEngineFirst')}
                    </div>
                  ) : (
                    <>
                      <select
                        value={effectiveEngineId}
                        onChange={(e) => setSelectedEngineId(e.target.value)}
                        className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                      >
                        {engines.length > 0 && (
                          <optgroup label={isNl ? 'Lokale UCI Engines' : 'Local UCI Engines'}>
                            {engines.map((eng) => (
                              <option key={eng.id} value={eng.id}>
                                {eng.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {cloudEngines.length > 0 && (
                          <optgroup
                            label={
                              isNl
                                ? 'Cloud Engines (Gratis & Eigen)'
                                : 'Cloud Engines (Free & Custom)'
                            }
                          >
                            {cloudEngines.map((ce) => (
                              <option key={ce.id} value={ce.id}>
                                {`Cloud · ${ce.name}`}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                      {effectiveCloud && (
                        <div className="mt-1.5 flex items-start gap-1.5 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] px-2.5 py-1.5 text-[10.5px] text-[var(--sh-text-secondary)]">
                          <Cloud className="mt-0.5 h-3 w-3 shrink-0 text-[var(--sh-accent-text)]" />
                          <span>
                            {effectiveCloud.provider === 'custom'
                              ? effectiveCloud.endpointUrl
                                ? isNl
                                  ? `Eigen Secondant-server: ${effectiveCloud.endpointUrl}`
                                  : `Custom Secondant endpoint: ${effectiveCloud.endpointUrl}`
                                : isNl
                                  ? 'Vul eerst een Endpoint URL in via Engine Beheer -> Cloud Engines.'
                                  : 'Configure an Endpoint URL in Engine Manager -> Cloud Engines first.'
                              : isNl
                                ? 'Online opening- & eindspelcache. Buiten de cache neemt een lokale engine automatisch over.'
                                : 'Online opening & endgame cloud DB. Local engine takes over outside cache.'}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Strength Mode: Adaptive | Manual | Full */}
                <div className="space-y-1.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[var(--sh-text-secondary)]">
                      {isNl ? 'Speelsterkte Engine' : 'Engine Playing Strength'}
                    </span>
                    {resolvedEloLimit && (
                      <span className="font-mono text-[11px] font-bold text-sh-accent-text">
                        ~{resolvedEloLimit} Elo
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        {
                          id: 'adaptive' as const,
                          label: isNl ? 'Adaptief' : 'Adaptive',
                        },
                        {
                          id: 'manual' as const,
                          label: isNl ? 'Handmatig' : 'Manual',
                        },
                        {
                          id: 'full' as const,
                          label: isNl ? 'Max Sterkte' : 'Full Power',
                        },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setEloMode(m.id)}
                        className={`rounded border py-1 text-[11px] font-medium transition ${
                          eloMode === m.id
                            ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {eloMode === 'adaptive' && (
                    <div className="space-y-1.5 pt-0.5">
                      <div className="text-[10.5px] text-[var(--sh-text-muted)]">
                        {isNl
                          ? `Past zich automatisch aan jouw berekende Elo (${ratingLedger.currentElo}) aan:`
                          : `Automatically matches your calculated Elo (${ratingLedger.currentElo}):`}
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { offset: -75 as AdaptiveEloOffset, label: isNl ? '−75 Mild' : '−75 Mild' },
                            { offset: 0 as AdaptiveEloOffset, label: isNl ? 'Gelijk (0)' : 'Equal (0)' },
                            { offset: 75 as AdaptiveEloOffset, label: isNl ? '+75 Uitdagend' : '+75 Stretch' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.offset}
                            onClick={() => setAdaptiveOffset(opt.offset)}
                            className={`rounded border py-1 text-[10.5px] font-medium transition ${
                              adaptiveOffset === opt.offset
                                ? 'border-[#8A6A3E] bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                                : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {eloMode === 'manual' && (
                    <div className="pt-1">
                      <input
                        type="range"
                        min={800}
                        max={2850}
                        step={50}
                        value={eloValue}
                        onChange={(e) => setEloValue(Number(e.target.value))}
                        className="w-full accent-[#C99A5B]"
                      />
                      <div className="mt-0.5 flex justify-between text-[10px] text-[var(--sh-text-muted)]">
                        <span>800</span>
                        <span>Club (1600)</span>
                        <span>IM/GM (2850)</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Rated Toggle + Blunder Coach */}
                <div className="space-y-1.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2">
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(ratedDisallowedReason)}
                        onClick={() => setWantRated(false)}
                        className={`rounded border px-2 py-1.5 text-[11px] font-medium transition ${
                          !effectiveRated
                            ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                        }`}
                      >
                        <span className="inline-flex items-center justify-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 opacity-75" />
                          <span>{isNl ? 'Training + Coach' : 'Training + Coach'}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(ratedDisallowedReason)}
                        onClick={() => setWantRated(true)}
                        className={`rounded border px-2 py-1.5 text-[11px] font-medium transition disabled:opacity-40 ${
                          effectiveRated
                            ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                        }`}
                      >
                        <span className="inline-flex items-center justify-center gap-1.5">
                          <Award className="h-3.5 w-3.5 shrink-0 opacity-75" />
                          <span>{isNl ? 'Rated Elo-partij' : 'Rated Elo Game'}</span>
                        </span>
                      </button>
                    </div>
                    <div className="text-[10px] text-[var(--sh-text-muted)]">
                      {ratedDisallowedReason
                        ? ratedDisallowedReason
                        : effectiveRated
                          ? isNl
                            ? 'Berekent na afloop je nieuwe Elo (schakel naar Training voor Blunder-Coach & Hints).'
                            : 'Updates your Player Elo after the game (switch to Training for Blunder Coach & Hints).'
                          : isNl
                            ? 'Vrij oefenen met Blunder-Coach en directe Hints.'
                            : 'Unrated practice with Blunder Coach and live Hints.'}
                    </div>
                  </div>

                  {!effectiveRated && (
                    <div className="border-t border-[var(--sh-border-subtle)] pt-1.5">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[11px] font-medium text-[var(--sh-text-secondary)]">
                          {isNl ? 'Blunder-Coach' : 'Blunder Coach'}
                        </span>
                        <span className="text-[10px] text-[var(--sh-text-muted)]">
                          {isNl ? 'Waarschuwt bij fouten' : 'Warns on drops'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'off' as const, label: isNl ? 'Uit' : 'Off' },
                            { id: 'mistakes' as const, label: isNl ? 'Fouten (≥1.2)' : 'Mistakes (≥1.2)' },
                            { id: 'blunders' as const, label: 'Blunders (≥2.2)' },
                          ] as const
                        ).map((c) => (
                          <button
                            key={c.id}
                            onClick={() => setCoachSensitivity(c.id)}
                            className={`rounded border py-1 text-[10.5px] font-medium transition ${
                              coachSensitivity === c.id
                                ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                                : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Color & Clocks */}
                <div>
                  <label className="mb-0.5 block text-[11px] font-medium text-[var(--sh-text-muted)]">
                    {t(lang, 'yourColor')}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: 'w' as const, label: t(lang, 'white') },
                      { id: 'random' as const, label: t(lang, 'randomColor') },
                      { id: 'b' as const, label: t(lang, 'black') },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setColorChoice(opt.id)}
                        className={`rounded border py-1 font-medium transition ${
                          colorChoice === opt.id
                            ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)]'
                            : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)] hover:text-[var(--sh-text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-0.5 block text-[11px] font-medium text-[var(--sh-text-muted)]">
                      {t(lang, 'timeControl')}
                    </label>
                    <select
                      value={timeId}
                      onChange={(e) => setTimeId(e.target.value)}
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                    >
                      {timeControls.map((tc) => (
                        <option key={tc.id} value={tc.id}>
                          {tc.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] font-medium text-[var(--sh-text-muted)]">
                      {t(lang, 'engineThinkTime')}
                    </label>
                    <select
                      value={enginePace}
                      onChange={(e) => setEnginePace(e.target.value as EnginePaceId)}
                      className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                    >
                      {enginePaces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2 py-1.5">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium text-[var(--sh-text-secondary)]">
                      {isNl ? 'Menselijke bedenktijd' : 'Human-like think time'}
                    </div>
                    <div className="text-[10.5px] text-[var(--sh-text-muted)]">
                      {isNl
                        ? 'Natuurlijk tempo per spelfase & klok (voorkomt directe zetten)'
                        : 'Natural pacing by game phase & clock (avoids instant moves)'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={humanThinkTime}
                    onChange={(e) => handleToggleHumanThinkTime(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[#C99A5B]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2 py-1.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-medium text-[var(--sh-text-secondary)]">
                      <span>{t(lang, 'playFromCurrentPos')}</span>
                      {isProgressedPosition && (
                        <span className="rounded bg-[var(--sh-bg-elevated)] px-1.5 py-0.5 text-[10px] font-medium text-sh-accent-text">
                          {currentTurn === 'w'
                            ? t(lang, 'whiteToMoveLabel')
                            : t(lang, 'blackToMoveLabel')}
                        </span>
                      )}
                    </div>
                    <div className="text-[10.5px] text-[var(--sh-text-muted)]">
                      {isProgressedPosition
                        ? t(lang, 'playFromCurrentPosHint')
                        : t(lang, 'startingPositionLabel')}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={fromCurrentPos}
                    onChange={(e) => setFromCurrentPos(e.target.checked)}
                    className="h-4 w-4 shrink-0 accent-[#C99A5B]"
                  />
                </label>
              </div>
            )}
          </>
        ) : (
          /* ================= ENGINE MATCH STUDIO TAB ================= */
          <>
            {engineMatch && matchStats ? (
              <div className="space-y-3">
                {/* Live Match Scoreboard */}
                <div className="space-y-2.5 rounded-lg border border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-sh-accent-text">
                      {engineMatch.status === 'running'
                        ? isNl
                          ? `Partij ${engineMatch.currentGameNumber} / ${engineMatch.config.totalGames}`
                          : `Game ${engineMatch.currentGameNumber} / ${engineMatch.config.totalGames}`
                        : engineMatch.status === 'finished'
                          ? isNl
                            ? `Match Voltooid (${engineMatch.games.length} partijen)`
                            : `Match Completed (${engineMatch.games.length} games)`
                          : isNl
                            ? 'Match Gestopt'
                            : 'Match Stopped'}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        engineMatch.status === 'running'
                          ? 'border-[var(--sh-accent-text)]/55 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
                          : 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-secondary)]'
                      }`}
                    >
                      {engineMatch.status.toUpperCase()}
                    </span>
                  </div>

                  {/* Contender A vs B Score Row */}
                  <div className="rounded-md border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[var(--sh-text-primary)]">
                        A: {formatContenderDisplayLabel(engineMatch.config.contenderA)}
                      </span>
                      <span className="shrink-0 font-mono text-sm font-bold text-sh-accent-text">
                        {matchStats.pointsA}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[var(--sh-text-primary)]">
                        B: {formatContenderDisplayLabel(engineMatch.config.contenderB)}
                      </span>
                      <span className="shrink-0 font-mono text-sm font-bold text-sh-accent-text">
                        {matchStats.pointsB}
                      </span>
                    </div>

                    {/* W / D / L & Elo Diff Summary */}
                    <div className="mt-2 space-y-1.5 border-t border-[var(--sh-border-subtle)] pt-2 text-[10.5px] text-[var(--sh-text-muted)]">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span>
                          W/D/L (A):{' '}
                          <strong className="font-mono tabular-nums text-[var(--sh-text-primary)]">
                            +{matchStats.winsA} ={matchStats.draws} −{matchStats.winsB}
                          </strong>{' '}
                          <span className="font-mono tabular-nums">
                            ({matchStats.scorePctA.toFixed(1)}%)
                          </span>
                        </span>
                        {matchStats.eloDiffA !== null && (
                          <span className="font-mono tabular-nums text-sh-accent-text">
                            ΔElo {matchStats.eloDiffA >= 0 ? `+${matchStats.eloDiffA}` : matchStats.eloDiffA}
                            {matchStats.eloErrorMargin !== null
                              ? ` ±${matchStats.eloErrorMargin}`
                              : ''}
                            {matchStats.losPctA !== null
                              ? ` · LOS ${matchStats.losPctA.toFixed(0)}%`
                              : ''}
                          </span>
                        )}
                      </div>
                      {(() => {
                        const total = matchStats.winsA + matchStats.draws + matchStats.winsB;
                        if (total <= 0) return null;
                        const wPct = (matchStats.winsA / total) * 100;
                        const dPct = (matchStats.draws / total) * 100;
                        const lPct = (matchStats.winsB / total) * 100;
                        return (
                          <div className="space-y-1">
                            <div
                              className="flex h-2 w-full overflow-hidden rounded-full border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)]"
                              aria-label={`Win ${wPct.toFixed(0)}%, Draw ${dPct.toFixed(0)}%, Loss ${lPct.toFixed(0)}%`}
                            >
                              <div style={{ width: `${wPct}%` }} className="bg-[#5F9E75]" />
                              <div style={{ width: `${dPct}%` }} className="bg-[#8E877E]" />
                              <div style={{ width: `${lPct}%` }} className="bg-[#C85A53]" />
                            </div>
                            {matchStats.losPctA !== null && (
                              <div className="flex items-center gap-2 text-[9.5px]">
                                <span className="shrink-0 font-mono text-[var(--sh-text-muted)]">LOS</span>
                                <div className="relative h-1.5 flex-1 overflow-hidden rounded-full border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)]">
                                  <div
                                    style={{ width: `${Math.max(0, Math.min(100, matchStats.losPctA))}%` }}
                                    className={`h-full transition-all duration-300 ${
                                      matchStats.losPctA >= 95 ? 'bg-[#5F9E75]' : 'bg-[#C99A5B]'
                                    }`}
                                  />
                                  <div
                                    title="95% confidence threshold"
                                    className="pointer-events-none absolute top-0 bottom-0 left-[95%] w-[1.5px] bg-[var(--dv-activegroup-visiblepanel-tab-color,#ECE7DF)] opacity-75"
                                  />
                                </div>
                                <span className="w-8 shrink-0 text-right font-mono tabular-nums text-[var(--sh-text-secondary)]">
                                  {matchStats.losPctA.toFixed(0)}%
                                </span>
                              </div>
                            )}
                            {matchSprt && (
                              <div
                                data-testid="engine-match-sprt"
                                className="flex flex-wrap items-center justify-between gap-1.5 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2 py-1 text-[10px]"
                              >
                                <span className="font-mono tabular-nums text-[var(--sh-text-secondary)]">
                                  SPRT [{engineMatch.config.sprt?.elo0 ?? 0},{' '}
                                  {engineMatch.config.sprt?.elo1 ?? 10}] · LLR{' '}
                                  <strong className="text-[var(--sh-text-primary)]">
                                    {matchSprt.llr >= 0
                                      ? `+${matchSprt.llr.toFixed(2)}`
                                      : matchSprt.llr.toFixed(2)}
                                  </strong>{' '}
                                  [{matchSprt.lowerBound.toFixed(2)},{' '}
                                  {matchSprt.upperBound.toFixed(2)}]
                                </span>
                                <span
                                  className={`rounded border px-1.5 py-0.2 font-mono text-[9px] font-semibold ${
                                    matchSprt.status === 'H1'
                                      ? 'border-[var(--sh-accent-text)]/55 bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
                                      : matchSprt.status === 'H0'
                                        ? 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-surface)] text-[var(--sh-text-muted)]'
                                        : 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-accent-text)]'
                                  }`}
                                >
                                  {matchSprt.status === 'H1'
                                    ? 'PASS H1'
                                    : matchSprt.status === 'H0'
                                      ? 'FAIL H0'
                                      : `LIVE (${matchSprt.pairsCount}p)`}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Live Clocks & Telemetry */}
                  {engineMatch.status === 'running' && (
                    <div className="space-y-1.5 rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] p-2 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="truncate text-[var(--sh-text-secondary)]">
                          ⬜{' '}
                          {engineMatch.currentWhiteContender === 'A'
                            ? engineMatch.config.contenderA.name
                            : engineMatch.config.contenderB.name}
                        </span>
                        {engineMatch.config.timeMode === 'clock' && (
                          <span className="font-mono font-semibold text-[var(--sh-text-primary)]">
                            {formatClockMs(engineMatch.telemetry.whiteTimeMs)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="truncate text-[var(--sh-text-secondary)]">
                          ⬛{' '}
                          {engineMatch.currentWhiteContender === 'A'
                            ? engineMatch.config.contenderB.name
                            : engineMatch.config.contenderA.name}
                        </span>
                        {engineMatch.config.timeMode === 'clock' && (
                          <span className="font-mono font-semibold text-[var(--sh-text-primary)]">
                            {formatClockMs(engineMatch.telemetry.blackTimeMs)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between border-t border-[var(--sh-border-subtle)] pt-1 font-mono text-[10px] text-[var(--sh-text-muted)]">
                        <span>
                          D{engineMatch.telemetry.depth} ·{' '}
                          {engineMatch.telemetry.nps > 0
                            ? `${Math.round(engineMatch.telemetry.nps / 1000)} kN/s`
                            : '...'}
                        </span>
                        <span className="tabular-nums">
                          {engineMatch.telemetry.evalWhiteCp !== null
                            ? `Eval ${formatEval(engineMatch.telemetry.evalWhiteCp, null)}`
                            : ''}
                          {engineMatch.telemetry.lastMoveSan
                            ? ` · ${engineMatch.telemetry.lastMoveSan}`
                            : ''}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Match Controls */}
                  {engineMatch.status === 'running' ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={onTogglePauseMatchAfterGame}
                        className={`flex items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-medium transition ${
                          engineMatch.pauseAfterCurrentGame
                            ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                            : 'border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] text-[var(--sh-text-primary)] hover:border-sh-accent'
                        }`}
                      >
                        <Pause className="h-3.5 w-3.5" />
                        <span>
                          {engineMatch.pauseAfterCurrentGame
                            ? isNl
                              ? 'Stopt na deze partij'
                              : 'Stopping after game'
                            : isNl
                              ? 'Stop na partij'
                              : 'Stop after game'}
                        </span>
                      </button>
                      <button
                        onClick={onStopEngineMatch}
                        className="flex items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--sh-text-secondary)] transition hover:border-[var(--sh-status-danger-border)] hover:bg-[var(--sh-status-danger-bg)] hover:text-[var(--sh-status-danger)]"
                      >
                        <Square className="h-3 w-3" />
                        <span>{isNl ? 'Breek direct af' : 'Abort Now'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          onClick={onExportMatchPgn}
                          disabled={engineMatch.games.length === 0}
                          className="flex items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--sh-text-primary)] transition hover:border-sh-accent disabled:opacity-40"
                        >
                          <Download className="h-3.5 w-3.5 text-sh-accent-text" />
                          <span>Export .PGN</span>
                        </button>
                        <button
                          onClick={onExportMatchPdf}
                          disabled={engineMatch.games.length === 0}
                          className="flex items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-2.5 py-1.5 text-[11px] text-[var(--sh-text-primary)] transition hover:border-sh-accent disabled:opacity-40"
                        >
                          <FileText className="h-3.5 w-3.5 text-sh-accent-text" />
                          <span>{isNl ? 'Match PDF' : 'Match PDF'}</span>
                        </button>
                      </div>
                      <button
                        onClick={onSwitchToPostMortem}
                        className="flex w-full items-center justify-center gap-1.5 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-elevated)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--sh-text-primary)] transition hover:border-sh-accent"
                      >
                        <Microscope className="h-3.5 w-3.5 text-sh-accent-text" />
                        <span>
                          {isNl
                            ? 'Open huidige matchpartij in Analyse'
                            : 'Open current match game in Analysis'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Completed Match Games List */}
                <div className="rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)]">
                  <div className="border-b border-[var(--sh-border-subtle)] px-3 py-1.5 text-[11px] font-semibold text-[var(--sh-text-secondary)]">
                    {isNl ? 'Gespeelde Matchpartijen' : 'Completed Match Games'} (
                    {engineMatch.games.length})
                  </div>
                  {engineMatch.games.length === 0 ? (
                    <div className="px-3 py-4 text-center text-[11px] text-[var(--sh-text-muted)]">
                      {isNl ? 'Partij 1 is bezig...' : 'Game 1 in progress...'}
                    </div>
                  ) : (
                    <div className="max-h-52 divide-y divide-[var(--sh-border-subtle)] overflow-y-auto">
                      {engineMatch.games.map((g) => (
                        <button
                          key={g.gameNumber}
                          onClick={() => onSelectMatchGame(g)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] transition hover:bg-[var(--sh-bg-elevated)]"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-[var(--sh-text-primary)]">
                              #{g.gameNumber} {g.whiteName} – {g.blackName}
                            </div>
                            <div className="truncate text-[10px] text-[var(--sh-text-muted)]">
                              {g.plies} plies · {g.terminationReason}
                            </div>
                          </div>
                          <span className="shrink-0 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-sh-accent-text">
                            {g.result}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Engine Match Setup Form */
              <div className="space-y-2.5">
                {engines.length === 0 ? (
                  <div className="rounded border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-3 text-[var(--sh-text-muted)]">
                    {t(lang, 'addEngineFirst')}
                  </div>
                ) : (
                  <>
                    {/* Contender A */}
                    <div className="space-y-1.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-sh-accent-text">
                          Contender A
                        </span>
                        <span className="text-[10px] text-[var(--sh-text-muted)]">Slot A</span>
                      </div>
                      <select
                        value={contenderAEngineId}
                        onChange={(e) => setContenderAEngineId(e.target.value)}
                        className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1.5 text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                      >
                        {engines.map((eng) => (
                          <option key={eng.id} value={eng.id}>
                            {eng.name}
                          </option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={contenderAEloLimit === null ? 'full' : String(contenderAEloLimit)}
                          onChange={(e) =>
                            setContenderAEloLimit(
                              e.target.value === 'full' ? null : Number(e.target.value)
                            )
                          }
                          className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)]"
                        >
                          <option value="full">{isNl ? 'Volle sterkte' : 'Full strength'}</option>
                          {[1400, 1600, 1800, 2000, 2100, 2200, 2400, 2600].map((el) => (
                            <option key={el} value={el}>
                              {el} Elo
                            </option>
                          ))}
                        </select>
                        {isShamataEngine(contenderAEngineId) ? (
                          <select
                            value={contenderAStyle}
                            onChange={(e) => setContenderAStyle(e.target.value)}
                            className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)]"
                          >
                            <option value="">{isNl ? 'Stijl: Standaard' : 'Style: Default'}</option>
                            <option value="Solid">Solid</option>
                            <option value="Balanced">Balanced</option>
                            <option value="Aggressive">Aggressive</option>
                            <option value="Tal">Tal</option>
                          </select>
                        ) : (
                          <div className="flex items-center px-2 text-[10px] text-[var(--sh-text-muted)]">
                            UCI Standaard
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Contender B */}
                    <div className="space-y-1.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[var(--sh-text-primary)]">
                          Contender B
                        </span>
                        <span className="text-[10px] text-[var(--sh-text-muted)]">Slot B</span>
                      </div>
                      <select
                        value={contenderBEngineId}
                        onChange={(e) => setContenderBEngineId(e.target.value)}
                        className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1.5 text-xs text-[var(--sh-text-primary)] focus:border-sh-accent focus:outline-none"
                      >
                        {engines.map((eng) => (
                          <option key={eng.id} value={eng.id}>
                            {eng.name}
                          </option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={contenderBEloLimit === null ? 'full' : String(contenderBEloLimit)}
                          onChange={(e) =>
                            setContenderBEloLimit(
                              e.target.value === 'full' ? null : Number(e.target.value)
                            )
                          }
                          className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)]"
                        >
                          <option value="full">{isNl ? 'Volle sterkte' : 'Full strength'}</option>
                          {[1400, 1600, 1800, 2000, 2100, 2200, 2400, 2600].map((el) => (
                            <option key={el} value={el}>
                              {el} Elo
                            </option>
                          ))}
                        </select>
                        {isShamataEngine(contenderBEngineId) ? (
                          <select
                            value={contenderBStyle}
                            onChange={(e) => setContenderBStyle(e.target.value)}
                            className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[11px] text-[var(--sh-text-secondary)]"
                          >
                            <option value="">{isNl ? 'Stijl: Standaard' : 'Style: Default'}</option>
                            <option value="Solid">Solid</option>
                            <option value="Balanced">Balanced</option>
                            <option value="Aggressive">Aggressive</option>
                            <option value="Tal">Tal</option>
                          </select>
                        ) : (
                          <div className="flex items-center px-2 text-[10px] text-[var(--sh-text-muted)]">
                            UCI Standaard
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Games, Time Mode & Opening */}
                    <div className="space-y-2 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[10.5px] text-[var(--sh-text-muted)]">
                            {isNl ? 'Aantal partijen' : 'Number of games'}
                          </label>
                          <select
                            value={matchTotalGames}
                            onChange={(e) => setMatchTotalGames(Number(e.target.value))}
                            className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs text-[var(--sh-text-primary)]"
                          >
                            {[2, 4, 6, 10, 20, 40, 100].map((n) => (
                              <option key={n} value={n}>
                                {n} {isNl ? 'partijen' : 'games'}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[10.5px] text-[var(--sh-text-muted)]">
                            {isNl ? 'Tijdmodus' : 'Time mode'}
                          </label>
                          <select
                            value={matchTimeMode}
                            onChange={(e) =>
                              setMatchTimeMode(e.target.value as EngineMatchTimeMode)
                            }
                            className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs text-[var(--sh-text-primary)]"
                          >
                            <option value="clock">
                              {isNl ? 'Schaakklok (Inc)' : 'Chess Clock (Inc)'}
                            </option>
                            <option value="movetime">
                              {isNl ? 'Vast per zet' : 'Fixed time / move'}
                            </option>
                          </select>
                        </div>
                      </div>

                      {matchTimeMode === 'clock' ? (
                        <div>
                          <label className="mb-1 block text-[10.5px] text-[var(--sh-text-muted)]">
                            {isNl ? 'Match-klok' : 'Match clock'}
                          </label>
                          <select
                            value={matchClockPreset}
                            onChange={(e) => setMatchClockPreset(e.target.value)}
                            className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs text-[var(--sh-text-primary)]"
                          >
                            {matchClockPresets.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="mb-1 block text-[10.5px] text-[var(--sh-text-muted)]">
                            {isNl ? 'Denktijd per zet' : 'Think time per move'}
                          </label>
                          <select
                            value={matchMovetimeMs}
                            onChange={(e) => setMatchMovetimeMs(Number(e.target.value))}
                            className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs text-[var(--sh-text-primary)]"
                          >
                            <option value={250}>0.25 sec (Ultra-fast)</option>
                            <option value={500}>0.5 sec</option>
                            <option value={1000}>1.0 sec</option>
                            <option value={2000}>2.0 sec</option>
                            <option value={3500}>3.5 sec</option>
                          </select>
                        </div>
                      )}

                      <div>
                        <label className="mb-1 block text-[10.5px] text-[var(--sh-text-muted)]">
                          {isNl ? 'Openingsbron' : 'Opening source'}
                        </label>
                        <select
                          value={matchOpeningMode}
                          onChange={(e) =>
                            setMatchOpeningMode(e.target.value as EngineMatchOpeningMode)
                          }
                          className="w-full rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-xs text-[var(--sh-text-primary)]"
                        >
                          {hasOpeningBooks && (
                            <option value="book">
                              {isNl
                                ? `Gepaard Polyglot-boek (${matchBookPlies} plies)`
                                : `Paired Polyglot Book (${matchBookPlies} plies)`}
                            </option>
                          )}
                          <option value="startpos">
                            {isNl ? 'Standaard beginstelling' : 'Standard Start Position'}
                          </option>
                          <option value="current">
                            {isNl ? 'Huidige bordstelling' : 'Current Board Position'}
                          </option>
                        </select>
                        {matchOpeningMode === 'book' && (
                          <div className="mt-1 flex items-center justify-between text-[10.5px] text-[var(--sh-text-muted)]">
                            <span>{isNl ? 'Boekdiepte:' : 'Book depth:'}</span>
                            <div className="flex gap-1">
                              {[6, 8, 12].map((pl) => (
                                <button
                                  key={pl}
                                  onClick={() => setMatchBookPlies(pl)}
                                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                                    matchBookPlies === pl
                                      ? 'border-sh-accent bg-[var(--sh-bg-elevated)] text-sh-accent-text'
                                      : 'border-[var(--sh-border-subtle)] bg-[var(--sh-bg-subtle)] text-[var(--sh-text-muted)]'
                                  }`}
                                >
                                  {pl}p
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Fairness & Adjudication Checkboxes */}
                    <div className="space-y-1.5 rounded-lg border border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] p-2.5 text-[11px]">
                      <label className="flex cursor-pointer items-center justify-between">
                        <span className="text-[var(--sh-text-secondary)]">
                          {isNl
                            ? 'Wissel kleuren elke partij (gepaard)'
                            : 'Alternate colors every game (paired)'}
                        </span>
                        <input
                          type="checkbox"
                          checked={matchSwapColors}
                          onChange={(e) => setMatchSwapColors(e.target.checked)}
                          className="accent-[#C99A5B]"
                        />
                      </label>

                      <label className="flex cursor-pointer items-center justify-between">
                        <span className="text-[var(--sh-text-secondary)]">
                          {isNl
                            ? `Gelijke Threads (${matchThreads}) & Hash (${matchHashMb} MB)`
                            : `Equalize Threads (${matchThreads}) & Hash (${matchHashMb} MB)`}
                        </span>
                        <input
                          type="checkbox"
                          checked={matchEqualizeHw}
                          onChange={(e) => setMatchEqualizeHw(e.target.checked)}
                          className="accent-[#C99A5B]"
                        />
                      </label>

                      {matchEqualizeHw && (
                        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                          <select
                            value={matchThreads}
                            onChange={(e) => setMatchThreads(Number(e.target.value))}
                            className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[10.5px] text-[var(--sh-text-secondary)]"
                          >
                            {[1, 2, 4].map((th) => (
                              <option key={th} value={th}>
                                {th} Thread{th > 1 ? 's' : ''}
                              </option>
                            ))}
                          </select>
                          <select
                            value={matchHashMb}
                            onChange={(e) => setMatchHashMb(Number(e.target.value))}
                            className="rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[10.5px] text-[var(--sh-text-secondary)]"
                          >
                            {[32, 64, 128, 256].map((mb) => (
                              <option key={mb} value={mb}>
                                {mb} MB Hash
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      <label className="flex cursor-pointer items-center justify-between">
                        <span className="text-[var(--sh-text-secondary)]">
                          {isNl
                            ? 'Remise- & opgave-adjudicatie (±7.50 / 0.10)'
                            : 'Draw & resign adjudication (±7.50 / 0.10)'}
                        </span>
                        <input
                          type="checkbox"
                          checked={matchAdjudicateDraw && matchAdjudicateResign}
                          onChange={(e) => {
                            setMatchAdjudicateDraw(e.target.checked);
                            setMatchAdjudicateResign(e.target.checked);
                          }}
                          className="accent-[#C99A5B]"
                        />
                      </label>

                      <label className="flex cursor-pointer items-center justify-between border-t border-[var(--sh-border-subtle)] pt-1.5">
                        <span className="text-[var(--sh-text-secondary)]">
                          {isNl ? 'SPRT Early Stop (Pentanomial)' : 'SPRT Early Stop (Pentanomial)'}
                        </span>
                        <input
                          type="checkbox"
                          data-testid="match-sprt-toggle"
                          checked={matchSprtEnabled}
                          onChange={(e) => setMatchSprtEnabled(e.target.checked)}
                          className="accent-[#C99A5B]"
                        />
                      </label>

                      {matchSprtEnabled && (
                        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                          <label className="flex items-center justify-between gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[10.5px] text-[var(--sh-text-muted)]">
                            <span>Elo0</span>
                            <input
                              type="number"
                              data-testid="match-sprt-elo0"
                              value={matchSprtElo0}
                              onChange={(e) => setMatchSprtElo0(Number(e.target.value))}
                              className="w-14 bg-transparent text-right font-mono text-[var(--sh-text-primary)] focus:outline-none"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-1 rounded border border-[var(--sh-border-strong)] bg-[var(--sh-bg-subtle)] px-2 py-1 text-[10.5px] text-[var(--sh-text-muted)]">
                            <span>Elo1</span>
                            <input
                              type="number"
                              data-testid="match-sprt-elo1"
                              value={matchSprtElo1}
                              onChange={(e) => setMatchSprtElo1(Number(e.target.value))}
                              className="w-14 bg-transparent text-right font-mono text-[var(--sh-text-primary)] focus:outline-none"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Sticky Footer Action Button */}
      {panelTab === 'sparring' && !(playSession && playSession.active) && (
        <div className="shrink-0 border-t border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-2">
          <button
            disabled={!effectiveEngineId}
            onClick={handleStartSparring}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#C99A5B] py-2 text-xs font-semibold text-[#161514] shadow transition hover:bg-[#D6A86A] disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {effectiveRated
                ? isNl
                  ? 'Start Rated Sparring'
                  : 'Start Rated Sparring'
                : t(lang, 'startSparringBtn')}
            </span>
          </button>
        </div>
      )}

      {panelTab === 'match' && !engineMatch && (
        <div className="shrink-0 border-t border-[var(--sh-border-subtle)] bg-[var(--sh-bg-surface)] px-2.5 py-2">
          <button
            disabled={engines.length === 0}
            onClick={handleStartMatch}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#C99A5B] py-2 text-xs font-semibold text-[#161514] shadow transition hover:bg-[#D6A86A] disabled:opacity-40"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{isNl ? 'Start Engine Match' : 'Start Engine Match'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
