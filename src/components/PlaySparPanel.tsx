import {
  BookmarkPlus,
  Cloud,
  FastForward,
  Flag,
  Handshake,
  Lightbulb,
  Loader2,
  Microscope,
  Play,
  RefreshCw,
  Repeat2,
  Save,
  Settings2,
  Swords,
  Trophy,
  Undo2,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { getTurnFromFen, INITIAL_FEN, normalizeEpd } from '../core/chessRules';
import { t } from '../core/i18n';
import type {
  CloudEngineConfig,
  EngineConfig,
  EnginePaceId,
  LanguageId,
  PieceColor,
  PlayConfig,
  PlaySession,
} from '../types/chess';

interface PlaySparPanelProps {
  lang: LanguageId;
  currentFen: string;
  engines: EngineConfig[];
  cloudEngines: CloudEngineConfig[];
  playSession: PlaySession | null;
  hintLoading: boolean;
  onStartPlaySession: (config: PlayConfig) => void;
  onRematch: (swapColors: boolean) => void;
  onExitToSetup: () => void;
  onResignPlaySession: () => void;
  onOfferDraw: () => void;
  onTakebackPlayMove: () => void;
  onForceEngineMoveNow: () => void;
  onRequestHint: () => void;
  onSaveGamePgn: () => void;
  onSaveGameToLibrary: () => void;
  onSwitchToPostMortem: () => void;
}

export const PlaySparPanel: React.FC<PlaySparPanelProps> = ({
  lang,
  currentFen,
  engines,
  cloudEngines,
  playSession,
  hintLoading,
  onStartPlaySession,
  onRematch,
  onExitToSetup,
  onResignPlaySession,
  onOfferDraw,
  onTakebackPlayMove,
  onForceEngineMoveNow,
  onRequestHint,
  onSaveGamePgn,
  onSaveGameToLibrary,
  onSwitchToPostMortem,
}) => {
  const isNl = lang === 'nl';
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
  const [limitElo, setLimitElo] = useState(true);
  const [eloValue, setEloValue] = useState(1900);
  const [thinkingElapsedSec, setThinkingElapsedSec] = useState(0);

  // Automatically enable "Start from current board position" whenever the user navigates into a loaded game or setup position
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

  const handleStart = () => {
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
      eloLimit: limitElo ? eloValue : null,
      enginePace,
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

  return (
    <div className="flex h-full w-full flex-col bg-[#1E1D1B] text-[#ECE7DF]">
      <div className="flex items-center justify-between border-b border-[#2E2B28] bg-[#1A1917] px-3 py-2">
        <div className="flex items-center gap-2">
          <Swords className="h-4 w-4 text-[#C99A5B]" />
          <span className="text-xs font-semibold text-[#ECE7DF]">{t(lang, 'playSparTitle')}</span>
        </div>

        {playSession && playSession.active && (
          <button
            onClick={onExitToSetup}
            className="flex items-center gap-1 rounded border border-[#35302B] bg-[#24211E] px-2 py-0.5 text-[11px] text-[#CFC8BC] transition hover:border-[#C99A5B] hover:text-[#F5EFE6]"
          >
            <Settings2 className="h-3 w-3 text-[#C99A5B]" />
            <span>{t(lang, 'newGameShort')}</span>
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {playSession && playSession.active ? (
          <div className="space-y-3">
            <div className="space-y-3 rounded-lg border border-[#38322B] bg-[#181715] p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] text-[#9A938A]">
                    {isGameOver ? t(lang, 'finishedGameAgainst') : t(lang, 'activeGameAgainst')}
                  </div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-[#F2ECE1]">
                    {playSession.engineKind === 'cloud' && (
                      <Cloud className="h-3.5 w-3.5 shrink-0 text-[#93C5FD]" />
                    )}
                    <span className="truncate">{playSession.engineName}</span>
                  </div>
                  {playSession.cloudSourceNote && (
                    <div className="mt-0.5 text-[10.5px] text-[#93C5FD]">
                      {playSession.cloudSourceNote}
                    </div>
                  )}
                  <div className="mt-0.5 text-[11px] text-[#9A938A]">
                    {t(lang, 'youPlay')}{' '}
                    <strong className="text-[#E5DDD0]">
                      {playSession.playerColor === 'w' ? t(lang, 'white') : t(lang, 'black')}
                    </strong>
                    {' · '}
                    {playSession.eloLimit
                      ? `~${playSession.eloLimit} Elo`
                      : t(lang, 'fullStrength')}
                    {playSession.timeControl
                      ? ` · ${playSession.timeControl.label}`
                      : ` · ${t(lang, 'noClock')}`}
                  </div>
                </div>

                {isGameOver ? (
                  <span className="rounded-md border border-[#C99A5B]/55 bg-[#2A2319] px-2.5 py-1 font-mono text-sm font-bold text-[#ECC48B]">
                    {resultScoreBadge}
                  </span>
                ) : (
                  <span
                    className={`flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium ${
                      playSession.engineThinking
                        ? 'bg-[#C99A5B]/20 text-[#E7BE84] ring-1 ring-[#C99A5B]/40'
                        : 'bg-[#263228] text-[#9AD0A7] ring-1 ring-[#6FA87C]/35'
                    }`}
                  >
                    {playSession.engineThinking && <Loader2 className="h-3 w-3 animate-spin" />}
                    <span>
                      {playSession.engineThinking
                        ? `${t(lang, 'engineThinking')} (${thinkingElapsedSec.toFixed(1)}s)`
                        : t(lang, 'yourTurn')}
                    </span>
                  </span>
                )}
              </div>

              {playSession.engineError && (
                <div className="rounded border border-[#C85A53]/50 bg-[#2E1A19] px-3 py-2 text-[11.5px] text-[#F4A6A1]">
                  {playSession.engineError}
                </div>
              )}

              {isGameOver && playSession.reason && (
                <div className="flex items-center gap-2 rounded-md border border-[#C99A5B]/45 bg-[#262019] px-3 py-2.5 text-xs text-[#F2DFC2]">
                  <Trophy className="h-4 w-4 shrink-0 text-[#C99A5B]" />
                  <span>{playSession.reason}</span>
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
                      disabled={playSession.engineThinking || hintLoading}
                      className="flex items-center gap-1.5 rounded border border-[#3E372D] bg-[#25211C] px-2.5 py-1.5 text-xs text-[#E7BE84] transition hover:border-[#C99A5B] disabled:opacity-40"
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
                      disabled={playSession.engineThinking}
                      className="flex items-center gap-1.5 rounded border border-[#38332E] bg-[#24211E] px-2.5 py-1.5 text-xs text-[#D8D1C7] transition hover:border-[#C99A5B] disabled:opacity-40"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>{t(lang, 'takebackBtn')}</span>
                    </button>

                    <button
                      onClick={onOfferDraw}
                      className="flex items-center gap-1.5 rounded border border-[#38332E] bg-[#24211E] px-2.5 py-1.5 text-xs text-[#D8D1C7] transition hover:border-[#C99A5B]"
                    >
                      <Handshake className="h-3.5 w-3.5" />
                      <span>{t(lang, 'drawBtn')}</span>
                    </button>

                    <button
                      onClick={onResignPlaySession}
                      className="flex items-center gap-1.5 rounded border border-[#5A302D] bg-[#2B1B1A] px-2.5 py-1.5 text-xs text-[#F09A94] transition hover:bg-[#3A2220]"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>{t(lang, 'resignBtn')}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 border-t border-[#272420] pt-2">
                    <button
                      onClick={onSaveGamePgn}
                      className="flex items-center gap-1.5 rounded border border-[#322E2A] bg-[#1F1E1C] px-2.5 py-1.5 text-[11.5px] text-[#CFC8BC] transition hover:border-[#C99A5B] hover:text-[#F5EFE6]"
                    >
                      <Save className="h-3.5 w-3.5 text-[#C99A5B]" />
                      <span>{t(lang, 'saveAsPgnBtn')}</span>
                    </button>
                    <button
                      onClick={onSwitchToPostMortem}
                      className="flex items-center gap-1.5 rounded border border-[#322E2A] bg-[#1F1E1C] px-2.5 py-1.5 text-[11.5px] text-[#CFC8BC] transition hover:border-[#C99A5B] hover:text-[#F5EFE6]"
                    >
                      <Microscope className="h-3.5 w-3.5 text-[#C99A5B]" />
                      <span>{t(lang, 'analyzePositionBtn')}</span>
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
                      className="flex items-center justify-center gap-1.5 rounded-md border border-[#C99A5B]/55 bg-[#2A241C] px-3 py-2 text-xs font-medium text-[#EBC48D] transition hover:bg-[#352D22]"
                    >
                      <Repeat2 className="h-3.5 w-3.5" />
                      <span>{t(lang, 'swapColorsBtn')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={onSaveGamePgn}
                      className="flex items-center justify-center gap-1.5 rounded border border-[#38332E] bg-[#24221F] px-2.5 py-1.5 text-xs text-[#ECE7DF] transition hover:border-[#C99A5B]"
                    >
                      <Save className="h-3.5 w-3.5 text-[#C99A5B]" />
                      <span>{t(lang, 'saveAsPgnBtn')}</span>
                    </button>
                    <button
                      onClick={onSaveGameToLibrary}
                      className="flex items-center justify-center gap-1.5 rounded border border-[#38332E] bg-[#24221F] px-2.5 py-1.5 text-xs text-[#ECE7DF] transition hover:border-[#C99A5B]"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5 text-[#C99A5B]" />
                      <span>{t(lang, 'saveToLibraryBtn')}</span>
                    </button>
                  </div>

                  <button
                    onClick={onSwitchToPostMortem}
                    className="flex w-full items-center justify-center gap-1.5 rounded border border-[#463D32] bg-[#221F1B] px-3 py-2 text-xs font-medium text-[#F2ECE1] transition hover:border-[#C99A5B] hover:bg-[#2B2620]"
                  >
                    <Microscope className="h-3.5 w-3.5 text-[#C99A5B]" />
                    <span>{t(lang, 'openPostMortemBtn')}</span>
                  </button>

                  <button
                    onClick={onExitToSetup}
                    className="w-full rounded py-1.5 text-center text-[11.5px] text-[#9A938A] transition hover:bg-[#24211E] hover:text-[#ECE7DF]"
                  >
                    {t(lang, 'backToNewGameSetup')}
                  </button>
                </div>
              )}
            </div>

            {isGameOver && (
              <p className="px-1 text-[11px] text-[#8E877E]">{t(lang, 'gameOverReviewTip')}</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#9A938A]">
                {t(lang, 'uciOpponent')}
              </label>
              {engines.length === 0 && cloudEngines.length === 0 ? (
                <div className="rounded border border-[#332E29] bg-[#181715] p-2.5 text-[#9A938A]">
                  {t(lang, 'addEngineFirst')}
                </div>
              ) : (
                <>
                  <select
                    value={effectiveEngineId}
                    onChange={(e) => setSelectedEngineId(e.target.value)}
                    className="w-full rounded border border-[#35302B] bg-[#161514] px-2.5 py-1.5 text-xs text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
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
                      <optgroup label={isNl ? 'Cloud Engines (Gratis & Eigen)' : 'Cloud Engines (Free & Custom)'}>
                        {cloudEngines.map((ce) => (
                          <option key={ce.id} value={ce.id}>
                            {`Cloud · ${ce.name}`}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  {effectiveCloud && (
                    <div className="mt-1.5 flex items-start gap-1.5 rounded border border-[#2F3E4F] bg-[#182028] px-2.5 py-1.5 text-[10.5px] text-[#B8D4F5]">
                      <Cloud className="mt-0.5 h-3 w-3 shrink-0 text-[#93C5FD]" />
                      <span>
                        {effectiveCloud.provider === 'custom'
                          ? effectiveCloud.endpointUrl
                            ? isNl
                              ? `Eigen Secondant-server: ${effectiveCloud.endpointUrl}`
                              : `Custom Secondant endpoint: ${effectiveCloud.endpointUrl}`
                            : isNl
                              ? 'Vul eerst een Endpoint URL in via Engine Beheer -> Cloud Engines.'
                              : 'Configure an Endpoint URL in Engine Manager -> Cloud Engines first.'
                          : engines.length > 0
                            ? isNl
                              ? 'Online opening- & eindspelcache. Buiten de cloud-cache neemt een lokale engine automatisch over.'
                              : 'Online opening & endgame cloud DB. If a position leaves the cloud cache, a local engine seamlessly takes over.'
                            : isNl
                              ? 'Online opening- & eindspelcache. Voeg voor latere stellingen eventueel een lokale of eigen Cloud Engine toe.'
                              : 'Online opening & endgame cloud DB. Add a local or custom Cloud Engine for uncached middlegames.'}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#9A938A]">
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
                    className={`rounded border py-1.5 font-medium transition ${
                      colorChoice === opt.id
                        ? 'border-[#C99A5B] bg-[#2C251D] text-[#F2ECE1]'
                        : 'border-[#2E2B28] bg-[#181715] text-[#9A938A] hover:text-[#ECE7DF]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#9A938A]">
                  {t(lang, 'timeControl')}
                </label>
                <select
                  value={timeId}
                  onChange={(e) => setTimeId(e.target.value)}
                  className="w-full rounded border border-[#35302B] bg-[#161514] px-2 py-1.5 text-xs text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
                >
                  {timeControls.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      {tc.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#9A938A]">
                  {t(lang, 'engineThinkTime')}
                </label>
                <select
                  value={enginePace}
                  onChange={(e) => setEnginePace(e.target.value as EnginePaceId)}
                  className="w-full rounded border border-[#35302B] bg-[#161514] px-2 py-1.5 text-xs text-[#ECE7DF] focus:border-[#C99A5B] focus:outline-none"
                >
                  {enginePaces.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded border border-[#2C2925] bg-[#181715] p-2.5">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="text-[11.5px] font-medium text-[#D8D1C7]">
                  {t(lang, 'limitStrengthLabel')}
                </span>
                <input
                  type="checkbox"
                  checked={limitElo}
                  onChange={(e) => setLimitElo(e.target.checked)}
                  className="accent-[#C99A5B]"
                />
              </label>
              {limitElo && (
                <div className="mt-2">
                  <div className="mb-1 flex justify-between font-mono text-[11px] text-[#C99A5B]">
                    <span>{t(lang, 'targetRating')}</span>
                    <span>{eloValue} Elo</span>
                  </div>
                  <input
                    type="range"
                    min={1350}
                    max={2850}
                    step={50}
                    value={eloValue}
                    onChange={(e) => setEloValue(Number(e.target.value))}
                    className="w-full accent-[#C99A5B]"
                  />
                  <div className="mt-1 flex justify-between text-[10px] text-[#7E776E]">
                    <span>Club (1350)</span>
                    <span>Master (2200)</span>
                    <span>GM (2850)</span>
                  </div>
                </div>
              )}
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-2 rounded border border-[#2C2925] bg-[#181715] p-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-medium text-[#D8D1C7]">
                  <span>{t(lang, 'playFromCurrentPos')}</span>
                  {isProgressedPosition && (
                    <span className="rounded bg-[#2E261B] px-1.5 py-0.5 text-[10px] font-medium text-[#E8BF84]">
                      {currentTurn === 'w' ? t(lang, 'whiteToMoveLabel') : t(lang, 'blackToMoveLabel')}
                    </span>
                  )}
                </div>
                <div className="text-[10.5px] text-[#8E877E]">
                  {isProgressedPosition ? t(lang, 'playFromCurrentPosHint') : t(lang, 'startingPositionLabel')}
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
      </div>

      {/* Always-visible Sticky Action Footer during Setup */}
      {!(playSession && playSession.active) && (
        <div className="shrink-0 border-t border-[#2E2B28] bg-[#1A1917] px-3 py-2.5">
          <button
            disabled={!effectiveEngineId}
            onClick={handleStart}
            className="flex w-full items-center justify-center gap-2 rounded-md bg-[#C99A5B] py-2 text-xs font-semibold text-[#161514] shadow transition hover:bg-[#D6A86A] disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{t(lang, 'startSparringBtn')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
