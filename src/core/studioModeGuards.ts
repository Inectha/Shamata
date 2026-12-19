import type { PieceColor, PlaySession } from '../types/chess';

export interface BoardInteractionInput {
  isMatchRunning: boolean;
  activeBotGameId: string | null;
  siteHeader?: string;
  isReviewRunning: boolean;
  playSessionActive: boolean;
  playSessionStatus?: PlaySession['status'];
  playSessionEngineThinking?: boolean;
  playSessionPendingCoachAlert?: boolean;
  playSessionPlayerColor?: PieceColor;
  isAtLatestPlayNode: boolean;
  turn: PieceColor;
}

export interface BoardInteractionState {
  isBotLiveOnBoard: boolean;
  isPlayingSparring: boolean;
  isActivelyPlaying: boolean;
  canMove: boolean;
}

function matchesExactGameId(siteHeader: string | undefined, gameId: string | null): boolean {
  if (!siteHeader || !gameId) return false;
  const escaped = gameId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(?:^|[/?#\\s])${escaped}(?:$|[/?#\\s])`);
  return pattern.test(siteHeader);
}

/**
 * Computes board lock and interaction flags for DockBoardPanel.
 * Post-sparring games (active=true, status !== 'playing') must unlock the board
 * so the user can immediately explore variations.
 */
export function computeBoardInteractionState(
  input: BoardInteractionInput
): BoardInteractionState {
  const isBotLiveOnBoard = matchesExactGameId(input.siteHeader, input.activeBotGameId);
  const isPlayingSparring = Boolean(
    input.playSessionActive && input.playSessionStatus === 'playing'
  );
  const isActivelyPlaying = Boolean(isPlayingSparring || input.isMatchRunning);

  const canMove =
    !input.isMatchRunning &&
    !isBotLiveOnBoard &&
    !input.isReviewRunning &&
    (!isPlayingSparring ||
      Boolean(
        input.playSessionActive &&
          !input.playSessionEngineThinking &&
          !input.playSessionPendingCoachAlert &&
          input.isAtLatestPlayNode &&
          input.turn === input.playSessionPlayerColor
      ));

  return {
    isBotLiveOnBoard,
    isPlayingSparring,
    isActivelyPlaying,
    canMove,
  };
}
