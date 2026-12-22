import type { EBoardLedIntent } from './eboard/types';
import type { PieceColor, PlaySession } from '../types/chess';

export interface SpoilerLockInput {
  blindCalcMode?: boolean;
  firstPlanEvalSpoilerLocked?: boolean;
  drill360Active?: boolean;
  drill360Revealed?: boolean;
  srsDrillActive?: boolean;
  srsDrillRevealed?: boolean;
}

/**
 * An SRS/Line drill card only reveals spoiler evaluations/hints when the user
 * explicitly got it wrong or requested hint level >= 2. Advancing to card #2
 * keeps `feedback: 'correct'` (and `good_alternative` keeps retrying) — neither
 * should unlock spoiler evals, arrows, or hint LEDs.
 */
export function isSrsDrillSpoilerRevealed(
  drill: { feedback?: string; hintLevel?: number } | null | undefined
): boolean {
  return Boolean(drill && (drill.feedback === 'wrong' || (drill.hintLevel ?? 0) >= 2));
}

export interface SpoilerLockState {
  evalSpoilerLocked: boolean;
  reason: 'none' | 'blind-calc' | 'first-plan' | 'drill-360' | 'srs-drill';
  hideEvalBar: boolean;
  hideEngineArrows: boolean;
  hideThreatArrow: boolean;
  hideHintArrow: boolean;
  hideRefutationArrows: boolean;
  hideAnalysisInsights: boolean;
  hideRawTelemetry: boolean;
  allowedLedIntents: ReadonlyArray<EBoardLedIntent>;
}

const SPOILER_LOCKED_LED_INTENTS: ReadonlyArray<EBoardLedIntent> = [
  'move',
  'error',
  'desync',
  'sync',
  'promote',
];

const UNLOCKED_LED_INTENTS: ReadonlyArray<EBoardLedIntent> = [
  'move',
  'hint',
  'error',
  'desync',
  'sync',
  'eval',
  'promote',
];

export function computeSpoilerLockState(input: SpoilerLockInput): SpoilerLockState {
  let reason: SpoilerLockState['reason'] = 'none';
  if (input.blindCalcMode) {
    reason = 'blind-calc';
  } else if (input.firstPlanEvalSpoilerLocked) {
    reason = 'first-plan';
  } else if (input.drill360Active && !input.drill360Revealed) {
    reason = 'drill-360';
  } else if (input.srsDrillActive && !input.srsDrillRevealed) {
    reason = 'srs-drill';
  }

  const evalSpoilerLocked = reason !== 'none';
  return {
    evalSpoilerLocked,
    reason,
    hideEvalBar: evalSpoilerLocked,
    hideEngineArrows: evalSpoilerLocked,
    hideThreatArrow: evalSpoilerLocked,
    hideHintArrow: evalSpoilerLocked,
    hideRefutationArrows: evalSpoilerLocked,
    hideAnalysisInsights: evalSpoilerLocked,
    hideRawTelemetry: evalSpoilerLocked,
    allowedLedIntents: evalSpoilerLocked ? SPOILER_LOCKED_LED_INTENTS : UNLOCKED_LED_INTENTS,
  };
}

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
