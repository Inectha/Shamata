import { describe, expect, it } from 'vitest';
import {
  build360DrillSession,
  deterministicChoicePair,
  evaluateDrill360Attempt,
  extractFirstYourPlanItems,
  isTrivialOnePlyHangingDrop,
} from '../drill360';
import { importPgnToTree } from '../gameTree';
import {
  computeBroadcastAlerts,
  computeBroadcastDramaScore,
  hasEvalSwingAutoExpired,
  splitBroadcastRoundPgn,
} from '../liveBroadcasts';

describe('Shamata v2.1 — 360 Decision Drill, "Eerst Jouw Plan" & NOC Auto-Expiring Drama-Triage', () => {
  it('enforces 20%–30% quiet_control mix, !isTrivialOnePlyHangingDrop filter, and deterministic EPD choice shuffle', () => {
    const session = build360DrillSession([], 12);
    expect(session.length).toBe(12);

    const quietCount = session.filter((it) => it.kind === 'quiet_control').length;
    const quietRatio = quietCount / session.length;
    expect(quietRatio).toBeGreaterThanOrEqual(0.2);
    expect(quietRatio).toBeLessThanOrEqual(0.3);

    for (const item of session) {
      if (item.kind === 'blunder_preventer' && item.blunderMoveUci) {
        expect(isTrivialOnePlyHangingDrop(item.fen, item.blunderMoveUci)).toBe(false);
        expect(item.choices).toHaveLength(2);
      }
    }

    // Trivial 1-ply unprovoked hanging knight drop onto pawn-defended g5 is rejected
    const blindKnightDropFen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    expect(isTrivialOnePlyHangingDrop(blindKnightDropFen, 'f3g5')).toBe(true);
    expect(isTrivialOnePlyHangingDrop(blindKnightDropFen, 'f1b5')).toBe(false);

    // Deterministic EPD shuffle produces identical order across calls regardless of move counter
    const pair1 = deterministicChoicePair(
      'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
      'f1b5',
      'f1c4'
    );
    const pair2 = deterministicChoicePair(
      'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 9 14',
      'f1b5',
      'f1c4'
    );
    expect(pair1).toEqual(pair2);

    const quietItem = session.find((it) => it.kind === 'quiet_control')!;
    expect(evaluateDrill360Attempt(quietItem, 'quiet_solid').correct).toBe(true);
    expect(evaluateDrill360Attempt(quietItem, quietItem.acceptedMovesUci[0]).correct).toBe(true);
  });

  it('extracts spoiler-locked "Eerst Jouw Plan" turning points from annotated PGN variations', () => {
    const pgn = [
      '[Event "First Your Plan Spec"]',
      '[White "Club White"]',
      '[Black "Club Black"]',
      '[Result "*"]',
      '',
      '1. e4 { [%eval 0.25] } 1... e5 { [%eval 0.25] } 2. f3 $4 { [%eval -1.45] } (2. Nf3 { [%eval 0.28] } 2... Nc6) 2... Nf6 *',
    ].join('\n');

    const tree = importPgnToTree(pgn)!;
    expect(tree).not.toBeNull();
    const items = extractFirstYourPlanItems(tree);
    expect(items.length).toBe(1);
    expect(items[0].playedSan).toBe('f3');
    expect(items[0].bestSan).toBe('Nf3');
    expect(items[0].evalSpoilerLocked).toBe(true);
    expect(items[0].archetype).toBe('quiet_structural_flaw');
  });

  it('computes Broadcast Drama Score and auto-expires old (>= 6 plies), bounced-back (>= 60%), or stabilized eval swings', () => {
    const highDrama = computeBroadcastDramaScore({
      deltaWinPct: 28,
      sharpness: 78,
      clockSeconds: 38,
    });
    const calmDrama = computeBroadcastDramaScore({
      deltaWinPct: 6,
      sharpness: 20,
      clockSeconds: 2400,
    });
    expect(highDrama).toBeGreaterThan(calmDrama);
    expect(highDrama).toBeGreaterThanOrEqual(45);

    // 1. >= 6 plies elapsed since swing -> auto-expired
    expect(
      hasEvalSwingAutoExpired(
        [
          { ply: 2, cp: 20 },
          { ply: 3, cp: -220 },
          { ply: 9, cp: -230 },
        ],
        20,
        -220,
        3,
        9
      )
    ).toBe(true);

    // 2. >= 60% Win% recovery bounce-back -> auto-expired
    expect(
      hasEvalSwingAutoExpired(
        [
          { ply: 2, cp: 25 },
          { ply: 3, cp: -240 },
          { ply: 4, cp: -10 },
        ],
        25,
        -240,
        3,
        4
      )
    ).toBe(true);

    // 3. Stabilized plateau over >= 3 subsequent plies -> auto-expired
    expect(
      hasEvalSwingAutoExpired(
        [
          { ply: 2, cp: 10 },
          { ply: 3, cp: 220 },
          { ply: 4, cp: 222 },
          { ply: 5, cp: 219 },
          { ply: 6, cp: 223 },
        ],
        10,
        220,
        3,
        6
      )
    ).toBe(true);

    // 4. Fresh active crisis vs expired old swing in computeBroadcastAlerts
    const roundPgn = [
      '[Event "NOC Triage"]',
      '[White "Fresh Crisis"]',
      '[Black "Defender"]',
      '[Result "*"]',
      '',
      '1. e4 { [%eval 0.20] [%clk 0:03:00] } 1... e5 { [%eval 0.22] [%clk 0:03:00] } 2. f3 { [%eval -2.40] [%clk 0:00:42] } *',
      '',
      '[Event "NOC Triage"]',
      '[White "Old Expired"]',
      '[Black "Converted"]',
      '[Result "*"]',
      '',
      '1. e4 { [%eval 0.20] } 1... e5 { [%eval 0.22] } 2. f3 { [%eval -2.40] } 2... Nf6 { [%eval -2.35] } 3. Nc3 { [%eval -2.38] } 3... Bc5 { [%eval -2.42] } 4. Bc4 { [%eval -2.40] } 4... d6 { [%eval -2.41] } 5. d3 { [%eval -2.39] } *',
    ].join('\n');

    const games = splitBroadcastRoundPgn(roundPgn);
    const alerts = computeBroadcastAlerts(games);
    const evalAlerts = alerts.filter((a) => a.kind === 'eval-swing');
    expect(evalAlerts.length).toBe(1);
    expect(evalAlerts[0].white).toBe('Fresh Crisis');
    expect(evalAlerts[0].dramaScore).toBeGreaterThan(0);
  });
});
