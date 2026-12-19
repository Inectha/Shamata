import type {
  LichessCompletedGameRecord,
  LichessLiveGameState,
} from '../types/chess';
import { getSoundKindForSan } from './chessRules';
import type { ChessSoundKind } from './soundEffects';

export type SoundKind = ChessSoundKind;

export interface LichessSoundTrackerState {
  gameId: string;
  moveCount: number;
  status?: string;
}

const ACTIVE_LICHESS_STATUSES = new Set(['created', 'started']);

function isActiveLichessStatus(status?: string): boolean {
  return !status || ACTIVE_LICHESS_STATUSES.has(status);
}

export function computeLichessBotSoundAction(params: {
  activePreset: string;
  activeGames: LichessLiveGameState[];
  recentGames: LichessCompletedGameRecord[];
  selectedLiveGameId: string | null;
  prev: LichessSoundTrackerState | null;
}): {
  sound: SoundKind | null;
  nextState: LichessSoundTrackerState | null;
} {
  const { activePreset, activeGames, recentGames, selectedLiveGameId, prev } = params;

  if (activePreset !== 'lichess-bot') {
    return { sound: null, nextState: null };
  }

  const targetGame =
    activeGames.find((g) => g.gameId === selectedLiveGameId) ?? activeGames[0] ?? null;

  const nextTargetState: LichessSoundTrackerState | null = targetGame
    ? {
        gameId: targetGame.gameId,
        moveCount: targetGame.uciMoves.length,
        status: targetGame.status,
      }
    : null;

  if (prev) {
    const prevInActive = activeGames.find((g) => g.gameId === prev.gameId) ?? null;
    const prevWasActive = isActiveLichessStatus(prev.status);
    const finishedInRecent =
      !prevInActive && recentGames.some((g) => g.gameId === prev.gameId);
    const finishedInActive =
      prevInActive !== null && !isActiveLichessStatus(prevInActive.status);

    if (prevWasActive && (finishedInRecent || finishedInActive)) {
      return {
        sound: 'gameEnd',
        nextState: nextTargetState,
      };
    }
  }

  if (!targetGame || !isActiveLichessStatus(targetGame.status)) {
    return {
      sound: null,
      nextState: nextTargetState,
    };
  }

  const moveSound: SoundKind = targetGame.lastMoveSan
    ? getSoundKindForSan(targetGame.lastMoveSan)
    : 'move';

  if (prev && prev.gameId === targetGame.gameId && targetGame.uciMoves.length > prev.moveCount) {
    return {
      sound: moveSound,
      nextState: nextTargetState,
    };
  }

  if (
    (!prev || prev.gameId !== targetGame.gameId) &&
    targetGame.uciMoves.length > 0 &&
    targetGame.uciMoves.length <= 2
  ) {
    return {
      sound: moveSound,
      nextState: nextTargetState,
    };
  }

  return {
    sound: null,
    nextState: nextTargetState,
  };
}

export function resolveFollowedBotEvalCp(params: {
  activePreset: string;
  activeGames: LichessLiveGameState[];
  selectedLiveGameId: string | null;
  siteHeader?: string;
  currentFen: string;
}): number | null {
  const { activePreset, activeGames, selectedLiveGameId, siteHeader, currentFen } = params;
  if (activePreset !== 'lichess-bot' || activeGames.length === 0) {
    return null;
  }

  const targetGame =
    activeGames.find((g) => g.gameId === selectedLiveGameId) ?? activeGames[0] ?? null;
  if (!targetGame || targetGame.lastEvalWhiteCp === null) {
    return null;
  }

  if (
    siteHeader &&
    siteHeader.includes('lichess.org/') &&
    !siteHeader.includes(targetGame.gameId)
  ) {
    return null;
  }

  if (currentFen !== targetGame.currentFen) {
    return null;
  }

  return targetGame.lastEvalWhiteCp;
}
