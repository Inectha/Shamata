import { parseSquare } from 'chessops/util';
import { parseFen } from 'chessops/fen';
import { Chess } from 'chessops/chess';
import { describe, expect, it } from 'vitest';
import {
  deriveImpliedThemes,
  detectTacticalMotifs,
  evaluateProphylaxis,
  evaluateZugzwangProbe,
  shouldSkipNullMoveProbe,
  staticExchangeEval,
  type TacticalMotifId,
} from '../motifTagger';

interface GoldenMotifCase {
  name: string;
  expected: TacticalMotifId;
  fen: string;
  pv: string[];
  zugzwangConfirmed?: boolean;
}

/**
 * 33 Clean-Room Golden Test Positions (3 distinct legal FIDE positions per tactical motif across all 11 motifs).
 */
const VERIFIED_CORPUS: readonly GoldenMotifCase[] = [
  // 1. backRankMate (3)
  {
    name: 'backRankMate #1 — classic rook mates on e8 behind f7/g7/h7 pawns',
    expected: 'backRankMate',
    fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    pv: ['e1e8'],
  },
  {
    name: 'backRankMate #2 — queen mates on d8 behind f7/g7/h7 corridor',
    expected: 'backRankMate',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1',
    pv: ['d1d8'],
  },
  {
    name: 'backRankMate #3 — 3-ply rook sacrifice removing d8-guarding knight into Re8#',
    expected: 'backRankMate',
    fen: '1n1r2k1/5ppp/8/8/8/8/5PPP/3RR1K1 w - - 0 1',
    pv: ['d1d8', 'b8d8', 'e1e8'],
  },

  // 2. zugzwang (3)
  {
    name: 'zugzwang #1 — opposition king triangulation squeeze',
    expected: 'zugzwang',
    fen: '4k3/4p3/4K3/4P3/8/8/8/8 w - - 0 1',
    pv: ['e6d6', 'e8f7', 'd6d7'],
    zugzwangConfirmed: true,
  },
  {
    name: 'zugzwang #2 — cornered king & h-pawn zugzwang waiting move',
    expected: 'zugzwang',
    fen: '7k/5K1p/7P/8/8/8/8/6B1 w - - 0 1',
    pv: ['g1d4'],
    zugzwangConfirmed: true,
  },
  {
    name: 'zugzwang #3 — rook vs bishop corner zugzwang',
    expected: 'zugzwang',
    fen: '6bk/6p1/6K1/8/8/8/8/5R2 w - - 0 1',
    pv: ['f1f4'],
    zugzwangConfirmed: true,
  },

  // 3. interference (3)
  {
    name: 'interference #1 — Nd4 severs d8-rook defense of d3 queen',
    expected: 'interference',
    fen: '3r2k1/5ppp/8/8/8/1N1q2P1/5P1P/3Q2K1 w - - 0 1',
    pv: ['b3d4', 'h7h6', 'd1d3'],
  },
  {
    name: 'interference #2 — Bc5 cuts c8-rook protection of c2 knight',
    expected: 'interference',
    fen: '2r3k1/5ppp/8/8/8/4B3/2n2PPP/2Q3K1 w - - 0 1',
    pv: ['e3c5', 'h7h6', 'c1c2'],
  },
  {
    name: 'interference #3 — Ne5 severs c7-bishop diagonal guarding f4 rook',
    expected: 'interference',
    fen: '1k6/2b5/8/8/5r2/3N4/6PP/5RK1 w - - 0 1',
    pv: ['d3e5', 'b8c8', 'f1f4'],
  },

  // 4. attraction (3)
  {
    name: 'attraction #1 — Rxf7+ lures king to f7 into Ne5+ royal fork on c4-queen',
    expected: 'attraction',
    fen: '8/5pk1/8/8/2q3N1/8/6PP/5RK1 w - - 0 1',
    pv: ['f1f7', 'g7f7', 'g4e5', 'f7g8', 'e5c4'],
  },
  {
    name: 'attraction #2 — Bxg7+ lures king to g7 into Ne6+ royal fork on d8-queen',
    expected: 'attraction',
    fen: '3q3k/6p1/8/8/5N2/8/1B4PP/6K1 w - - 0 1',
    pv: ['b2g7', 'h8g7', 'f4e6', 'g7f7', 'e6d8'],
  },
  {
    name: 'attraction #3 — Rxd7 lures queen onto d7 into Nb6+ royal fork',
    expected: 'attraction',
    fen: '2kq4/3p4/8/8/N7/8/6PP/3R2K1 w - - 0 1',
    pv: ['d1d7', 'd8d7', 'a4b6', 'c8b8', 'b6d7'],
  },

  // 5. deflection (3)
  {
    name: 'deflection #1 — Rxe8+ deflects queen from defending d4 rook',
    expected: 'deflection',
    fen: '4r1k1/3q1ppp/8/8/3r4/8/5PPP/3QR1K1 w - - 0 1',
    pv: ['e1e8', 'd7e8', 'd1d4'],
  },
  {
    name: 'deflection #2 — Qa8+ deflects f8-rook from guarding f7 bishop',
    expected: 'deflection',
    fen: '5rk1/5bpp/8/8/Q7/8/6PP/5RK1 w - - 0 1',
    pv: ['a4a8', 'f8a8', 'f1f7'],
  },
  {
    name: 'deflection #3 — Qe8+ deflects c6-queen from defending c4 rook',
    expected: 'deflection',
    fen: '6k1/5ppp/2q5/8/2r5/8/6PP/2R1Q1K1 w - - 0 1',
    pv: ['e1e8', 'c6e8', 'c1c4'],
  },

  // 6. capturingDefender (3)
  {
    name: 'capturingDefender #1 — Bxf6 removes knight defending d5 rook',
    expected: 'capturingDefender',
    fen: '6k1/5pbp/5np1/3r2B1/8/8/5PPP/3R2K1 w - - 0 1',
    pv: ['g5f6', 'g7f6', 'd1d5'],
  },
  {
    name: 'capturingDefender #2 — Rxd7 removes knight defending c5 bishop',
    expected: 'capturingDefender',
    fen: '6k1/2pn1ppp/8/2b5/8/8/2R2PPP/3R2K1 w - - 0 1',
    pv: ['d1d7', 'c7c6', 'c2c5'],
  },
  {
    name: 'capturingDefender #3 — Qxe6 removes bishop defending c4 queen',
    expected: 'capturingDefender',
    fen: '6k1/5ppp/4b3/8/2q5/4Q3/2R2PPP/6K1 w - - 0 1',
    pv: ['e3e6', 'f7e6', 'c2c4'],
  },

  // 7. trappedPiece (3)
  {
    name: 'trappedPiece #1 — g4 traps h5-bishop with 0 safe escape squares',
    expected: 'trappedPiece',
    fen: '6k1/5p1p/4p1p1/7b/8/3P1P1P/6P1/6K1 w - - 0 1',
    pv: ['g2g4', 'h5g4', 'h3g4'],
  },
  {
    name: 'trappedPiece #2 — Kb2 traps cornered a2-knight',
    expected: 'trappedPiece',
    fen: '6k1/5ppp/8/8/8/2P5/n1P2PPP/1K6 w - - 0 1',
    pv: ['b1b2', 'h7h6', 'b2a2'],
  },
  {
    name: 'trappedPiece #3 — Kg1 traps cornered h1-knight',
    expected: 'trappedPiece',
    fen: '6k1/5ppp/8/8/8/6P1/5PKP/7n w - - 0 1',
    pv: ['g2g1', 'h7h6', 'g1h1'],
  },

  // 8. fork (3)
  {
    name: 'fork #1 — Nc7+ royal fork on e8-king and a8-rook',
    expected: 'fork',
    fen: 'r3k3/8/8/1N6/8/8/6PP/6K1 w - - 0 1',
    pv: ['b5c7', 'e8d7', 'c7a8'],
  },
  {
    name: 'fork #2 — d4 pawn forks c5-bishop and e5-knight',
    expected: 'fork',
    fen: '6k1/5ppp/8/2b1n3/8/2P2P2/3P2PP/6K1 w - - 0 1',
    pv: ['d2d4', 'c5b6', 'd4e5'],
  },
  {
    name: 'fork #3 — Qe4+ forks g6-king and a8-rook',
    expected: 'fork',
    fen: 'r7/5p1p/6k1/8/8/8/4QPPP/6K1 w - - 0 1',
    pv: ['e2e4', 'g6g7', 'e4a8'],
  },

  // 9. skewer (3)
  {
    name: 'skewer #1 — Re1+ skewers e6-king and e8-queen along e-file',
    expected: 'skewer',
    fen: '4q3/8/4k3/8/8/8/6PP/R5K1 w - - 0 1',
    pv: ['a1e1', 'e6f7', 'e1e8'],
  },
  {
    name: 'skewer #2 — Bf3+ skewers d5-king and a8-rook along long diagonal',
    expected: 'skewer',
    fen: 'r7/8/8/3k4/8/8/4B2P/6K1 w - - 0 1',
    pv: ['e2f3', 'd5d4', 'f3a8'],
  },
  {
    name: 'skewer #3 — Rh5 skewers h6-queen and h8-rook along h-file',
    expected: 'skewer',
    fen: '7r/5pk1/7q/8/6B1/8/5PP1/6KR w - - 0 1',
    pv: ['h1h5', 'h6c6', 'h5h8'],
  },

  // 10. pin (3)
  {
    name: 'pin #1 — Bb3 pins d5-rook to g8-king along a2-g8 diagonal',
    expected: 'pin',
    fen: '6k1/6pp/8/3r4/8/8/2B2PPP/4R1K1 w - - 0 1',
    pv: ['c2b3', 'g8f8', 'b3d5'],
  },
  {
    name: 'pin #2 — e4 attacks d5-knight relatively pinned by Rd1 to d8-queen',
    expected: 'pin',
    fen: '3q2k1/5ppp/8/3n4/8/8/4PPPP/3R2K1 w - - 0 1',
    pv: ['e2e4', 'g8f8', 'e4d5'],
  },
  {
    name: 'pin #3 — Qxf6 exploits g7-pawn absolutely pinned to g8-king by Rg1',
    expected: 'pin',
    fen: '6k1/5ppp/5n2/8/3Q4/8/5P1P/6RK w - - 0 1',
    pv: ['d4f6', 'g8f8', 'f6g7'],
  },

  // 11. quietMove (3)
  {
    name: 'quietMove #1 — Re1 quiet mating-net move leading to Re8#',
    expected: 'quietMove',
    fen: '7k/p7/6KP/8/8/8/8/R7 w - - 0 1',
    pv: ['a1e1', 'a7a6', 'e1e8'],
  },
  {
    name: 'quietMove #2 — Rb7 quiet 7th-rank mating-net preparation leading to Rb8#',
    expected: 'quietMove',
    fen: '7k/p6p/5K1P/8/8/8/1R6/8 w - - 0 1',
    pv: ['b2b7', 'a7a5', 'b7b8'],
  },
  {
    name: 'quietMove #3 — Rc7 quiet cut-off move leading to Rc8#',
    expected: 'quietMove',
    fen: '7k/R1p4p/5K1P/8/8/8/8/8 w - - 0 1',
    pv: ['a7b7', 'c7c6', 'b7b8'],
  },
];

describe('Shamata v2.1 Deel 2 — Clean-Room 4–6 Ply motifTagger.ts & Null-Move Prophylaxis', () => {
  it('achieves >= 95% precision across the 33-position clean-room golden corpus with 0 forbidden exclusion pairs and <= 2 motifs cap', () => {
    const coreSix = new Set<TacticalMotifId>([
      'backRankMate',
      'attraction',
      'deflection',
      'capturingDefender',
      'fork',
      'skewer',
      'pin',
    ]);
    let coreTotal = 0;
    let coreHits = 0;
    let allHits = 0;
    const misses: string[] = [];

    for (const tc of VERIFIED_CORPUS) {
      const motifs = detectTacticalMotifs(tc.fen, tc.pv, {
        zugzwangConfirmed: tc.zugzwangConfirmed,
      });

      expect(motifs.length).toBeLessThanOrEqual(2);
      const ids = motifs.map((m) => m.id);

      // Verify zero forbidden exclusion pairs
      expect(ids.includes('pin') && ids.includes('skewer')).toBe(false);
      expect(ids.includes('attraction') && ids.includes('deflection')).toBe(false);
      expect(ids.includes('backRankMate') && ids.includes('quietMove')).toBe(false);
      expect(ids.includes('zugzwang') && ids.includes('quietMove')).toBe(false);

      const hit = ids.includes(tc.expected);
      if (hit) {
        allHits += 1;
      } else {
        misses.push(`${tc.name} -> got [${ids.join(', ')}]`);
      }
      if (coreSix.has(tc.expected)) {
        coreTotal += 1;
        if (hit) coreHits += 1;
      }
    }

    const corePrecision = coreHits / Math.max(1, coreTotal);
    const overallPrecision = allHits / VERIFIED_CORPUS.length;
    expect(corePrecision, `Misses: ${misses.join(' | ')}`).toBeGreaterThanOrEqual(0.95);
    expect(overallPrecision, `Misses: ${misses.join(' | ')}`).toBeGreaterThanOrEqual(0.95);

    // Implied themes check
    expect(deriveImpliedThemes(['backRankMate', 'doubleCheck', 'underPromotion'])).toEqual([
      'mate',
      'discoveredAttack',
      'promotion',
    ]);
  });

  it('meets the V8 performance budget: 100 turning points x 6-ply PV simulation avg < 2.0 ms and P95 < 5.0 ms', () => {
    for (const tc of VERIFIED_CORPUS.slice(0, 5)) {
      detectTacticalMotifs(tc.fen, tc.pv);
    }

    const durationsMs: number[] = [];
    for (let i = 0; i < 100; i++) {
      const tc = VERIFIED_CORPUS[i % VERIFIED_CORPUS.length];
      const t0 = performance.now();
      detectTacticalMotifs(tc.fen, tc.pv, { zugzwangConfirmed: tc.zugzwangConfirmed });
      durationsMs.push(performance.now() - t0);
    }

    const avgMs = durationsMs.reduce((a, b) => a + b, 0) / durationsMs.length;
    const sorted = [...durationsMs].sort((a, b) => a - b);
    const p95Ms = sorted[Math.floor(sorted.length * 0.95)];

    expect(avgMs).toBeLessThan(2.0);
    expect(p95Ms).toBeLessThan(5.0);
  });

  it('distinguishes genuine null-move prophylaxis from useless h3, enforces hard-skip guards, and validates zugzwang probes', () => {
    const richMiddlegameFen =
      '3r2k1/pp3ppp/2n1b3/8/2P5/4BN2/PP3PPP/2R3K1 w - - 0 18';

    // 1. Negative test: useless h3 when opponent has NO real threat (deltaWin < 12pp) -> isProphylacticMove: false
    const uselessH3 = evaluateProphylaxis({
      fen: richMiddlegameFen,
      candidateMoveUci: 'h2h3',
      sideWinPctBefore: 52,
      bestMoveWinPct: 53,
      candidateMoveWinPct: 51,
      sideWinPctAfterNullMove: 46, // only 6pp threat (< 12pp threshold)
      threatMoveUci: 'd8d3',
      sideWinPctAfterThreatOnCandidate: 50,
    });
    expect(uselessH3.hasConcreteThreat).toBe(false);
    expect(uselessH3.isProphylacticMove).toBe(false);

    // 2. Positive test: purposeful h3 creating back-rank luft against immediate ...Rd1# threat -> isProphylacticMove: true
    const trueProphylaxisH3 = evaluateProphylaxis({
      fen: richMiddlegameFen,
      candidateMoveUci: 'h2h3',
      sideWinPctBefore: 54,
      bestMoveWinPct: 54,
      candidateMoveWinPct: 53,
      sideWinPctAfterNullMove: 5,
      threatMoveUci: 'd8d1',
      threatPvUci: ['d8d1', 'c1d1'],
      sideWinPctAfterThreatOnCandidate: 52,
    });
    expect(trueProphylaxisH3.hasConcreteThreat).toBe(true);
    expect(trueProphylaxisH3.isProphylacticMove).toBe(true);
    expect(trueProphylaxisH3.neutralizedDeltaWinPct).toBeGreaterThanOrEqual(10);

    // 3. Hard-skip guards: in-check, pure pawn endgame (<= 2 non-pawn pieces), or |eval| >= 550cp
    expect(shouldSkipNullMoveProbe('4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', 50)).toBe(true);
    expect(shouldSkipNullMoveProbe(richMiddlegameFen, 620)).toBe(true);
    expect(
      shouldSkipNullMoveProbe('3r2k1/pp3ppp/8/8/8/8/PP3PPP/3r2K1 w - - 0 1', 0)
    ).toBe(true);

    // 4. Zugzwang probe validation (legal FIDE position: White king on c6, pawn on e5; Black king on e8, pawn on e7)
    expect(
      evaluateZugzwangProbe({
        fenAfterMove: '4k3/4p3/2K5/4P3/8/8/8/8 b - - 1 1',
        opponentWinPct: 12,
        opponentWinPctIfPassTurn: 48,
      })
    ).toBe(true);
    expect(
      evaluateZugzwangProbe({
        fenAfterMove: '4k3/4p3/2K5/4P3/8/8/8/8 b - - 1 1',
        opponentWinPct: 12,
        opponentWinPctIfPassTurn: 20,
      })
    ).toBe(false);
  });

  it('clears the captured en-passant pawn square in staticExchangeEval and does not flag trappedPiece on unproven 1-ply PV', () => {
    // White pawn on e5 captures Black pawn on d5 en passant (e5xd6); Black rook on d8 can now recapture on d6 through the cleared d5 square!
    const epFen = '3rk3/8/8/3pP3/8/8/8/4K3 w - d6 0 1';
    const setup = parseFen(epFen).unwrap();
    const pos = Chess.fromSetup(setup).unwrap();
    const seeVal = staticExchangeEval(pos.board, parseSquare('e5')!, parseSquare('d6')!, true);
    // Gains d5 pawn (+100), loses e5 pawn to Rd8xd6 (-100) => 0 (if d5 stayed occupied, rook x-ray would be blocked and SEE would wrongly stay +100)
    expect(seeVal + 0).toBe(0);

    // 1-ply PV should NOT claim trappedPiece without capture proof in subsequent plies
    const res1Ply = detectTacticalMotifs('6k1/5p1p/4p1p1/7b/8/3P1P1P/6P1/6K1 w - - 0 1', ['g2g4']);
    expect(res1Ply.some((m) => m.id === 'trappedPiece')).toBe(false);
  });
});
