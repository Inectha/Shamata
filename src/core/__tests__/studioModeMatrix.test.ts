import { describe, expect, it } from 'vitest';
import { computeBoardInteractionState } from '../studioModeGuards';
import type { PlaySession } from '../../types/chess';

describe('Studio Mode & Board Lock State Matrix (v1.2.4 regression guards)', () => {
  it('unlocks board immediately after sparring ends (post-sparring variation exploration)', () => {
    const finishedStatuses: PlaySession['status'][] = [
      'checkmate',
      'stalemate',
      'draw',
      'timeout',
      'resigned',
    ];

    for (const status of finishedStatuses) {
      const state = computeBoardInteractionState({
        isMatchRunning: false,
        activeBotGameId: null,
        siteHeader: undefined,
        isReviewRunning: false,
        playSessionActive: true,
        playSessionStatus: status,
        playSessionEngineThinking: false,
        playSessionPendingCoachAlert: false,
        playSessionPlayerColor: 'w',
        isAtLatestPlayNode: true,
        turn: 'b',
      });
      expect(state.isPlayingSparring).toBe(false);
      expect(state.isActivelyPlaying).toBe(false);
      expect(state.canMove).toBe(true);
    }
  });

  it('locks board during active sparring when engine is thinking, coach alert is open, or not at latest node', () => {
    const base = {
      isMatchRunning: false,
      activeBotGameId: null,
      isReviewRunning: false,
      playSessionActive: true,
      playSessionStatus: 'playing' as const,
      playSessionEngineThinking: false,
      playSessionPendingCoachAlert: false,
      playSessionPlayerColor: 'w' as const,
      isAtLatestPlayNode: true,
      turn: 'w' as const,
    };

    expect(computeBoardInteractionState(base).canMove).toBe(true);
    expect(
      computeBoardInteractionState({ ...base, playSessionEngineThinking: true }).canMove
    ).toBe(false);
    expect(
      computeBoardInteractionState({ ...base, playSessionPendingCoachAlert: true }).canMove
    ).toBe(false);
    expect(
      computeBoardInteractionState({ ...base, isAtLatestPlayNode: false }).canMove
    ).toBe(false);
    expect(computeBoardInteractionState({ ...base, turn: 'b' }).canMove).toBe(false);
  });

  it('scopes isBotLiveOnBoard strictly to matching active bot gameId in Site header', () => {
    const otherLichessGame = computeBoardInteractionState({
      isMatchRunning: false,
      activeBotGameId: 'BOT_GAME_123',
      siteHeader: 'https://lichess.org/OTHER_999',
      isReviewRunning: false,
      playSessionActive: false,
      isAtLatestPlayNode: true,
      turn: 'w',
    });
    expect(otherLichessGame.isBotLiveOnBoard).toBe(false);
    expect(otherLichessGame.canMove).toBe(true);

    const matchingBotGame = computeBoardInteractionState({
      isMatchRunning: false,
      activeBotGameId: 'BOT_GAME_123',
      siteHeader: 'https://lichess.org/BOT_GAME_123',
      isReviewRunning: false,
      playSessionActive: false,
      isAtLatestPlayNode: true,
      turn: 'w',
    });
    expect(matchingBotGame.isBotLiveOnBoard).toBe(true);
    expect(matchingBotGame.canMove).toBe(false);

    // Prefix/substring collision must NOT lock an unrelated game
    const prefixCollision = computeBoardInteractionState({
      isMatchRunning: false,
      activeBotGameId: 'BOT_GAME_12',
      siteHeader: 'https://lichess.org/BOT_GAME_123',
      isReviewRunning: false,
      playSessionActive: false,
      isAtLatestPlayNode: true,
      turn: 'w',
    });
    expect(prefixCollision.isBotLiveOnBoard).toBe(false);
    expect(prefixCollision.canMove).toBe(true);
  });

  it('locks board during active Engine Match or Batch Game Review', () => {
    expect(
      computeBoardInteractionState({
        isMatchRunning: true,
        activeBotGameId: null,
        isReviewRunning: false,
        playSessionActive: false,
        isAtLatestPlayNode: true,
        turn: 'w',
      }).canMove
    ).toBe(false);

    expect(
      computeBoardInteractionState({
        isMatchRunning: false,
        activeBotGameId: null,
        isReviewRunning: true,
        playSessionActive: false,
        isAtLatestPlayNode: true,
        turn: 'w',
      }).canMove
    ).toBe(false);
  });
});
