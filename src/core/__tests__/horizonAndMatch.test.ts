import { describe, expect, it } from 'vitest';
import {
  buildTournamentPairings,
  checkMatchAdjudication,
  computeMatchStats,
  computeSprtStatus,
  computeTournamentStandings,
  exportEngineMatchPgn,
  formatContenderDisplayLabel,
  samplePairedBookOpening,
  type EngineMatchGameRecord,
  type EngineMatchState,
  type TournamentGameRecord,
} from '../engineMatch';
import {
  DEFAULT_HORIZON_CONFIG,
  combineEngineEvaluations,
  evalToCappedCp,
  evalToNumericScore,
  mergeHorizonBranches,
  normalizeMateScore,
  parseHorizonProject,
  serializeHorizonProject,
  sortHorizonBranches,
  type HorizonBranchResult,
  type HorizonProjectFile,
} from '../horizonExplorer';
import { INITIAL_FEN } from '../chessRules';

function makeGame(
  gameNumber: number,
  winnerContender: 'A' | 'B' | 'draw',
  pgn = `[Event "Test"]\n\n1. e4 e5 ${winnerContender === 'A' ? '1-0' : winnerContender === 'B' ? '0-1' : '1/2-1/2'}`
): EngineMatchGameRecord {
  return {
    gameNumber,
    whiteContender: gameNumber % 2 === 1 ? 'A' : 'B',
    whiteName: 'Engine A',
    blackName: 'Engine B',
    result: winnerContender === 'A' ? '1-0' : winnerContender === 'B' ? '0-1' : '1/2-1/2',
    winnerContender,
    terminationReason: 'checkmate',
    openingSummary: '1. e4 e5',
    plies: 40,
    durationMs: 1200,
    pgn,
  };
}

function makeBranch(overrides: Partial<HorizonBranchResult> & { candidateUci: string; candidateSan: string }): HorizonBranchResult {
  return {
    directCp: 20,
    directMate: null,
    minimaxCp: 20,
    minimaxMate: null,
    swingCp: 0,
    bestReplySan: 'e5',
    principalLineSan: [overrides.candidateSan, 'e5'],
    principalLineUci: [overrides.candidateUci, 'e7e5'],
    endFen: INITIAL_FEN,
    ...overrides,
  };
}

describe('engineMatch pure helpers', () => {
  it('computeMatchStats returns neutral baseline for 0 games', () => {
    expect(computeMatchStats([])).toEqual({
      completedGames: 0,
      winsA: 0,
      draws: 0,
      winsB: 0,
      pointsA: 0,
      pointsB: 0,
      scorePctA: 50,
      eloDiffA: null,
      eloErrorMargin: null,
      losPctA: null,
    });
  });

  it('computeMatchStats calculates W/D/L, scorePct, eloDiff, error bar, and LOS', () => {
    const games = [
      makeGame(1, 'A'),
      makeGame(2, 'A'),
      makeGame(3, 'draw'),
      makeGame(4, 'B'),
      makeGame(5, 'A'),
      makeGame(6, 'draw'),
    ];
    const stats = computeMatchStats(games);
    expect(stats.completedGames).toBe(6);
    expect(stats.winsA).toBe(3);
    expect(stats.draws).toBe(2);
    expect(stats.winsB).toBe(1);
    expect(stats.pointsA).toBe(4);
    expect(stats.pointsB).toBe(2);
    expect(stats.scorePctA).toBe(66.7);
    expect(stats.eloDiffA).toBe(120);
    expect(stats.eloErrorMargin).toBeGreaterThan(0);
    expect(stats.losPctA).toBeCloseTo(84.1, 1);
  });

  it('computeMatchStats handles all-draw series and extreme 100%/0% clamping', () => {
    const twoDraws = computeMatchStats([makeGame(1, 'draw'), makeGame(2, 'draw')]);
    expect(twoDraws.scorePctA).toBe(50);
    expect(twoDraws.eloDiffA).toBeCloseTo(0);
    expect(twoDraws.eloErrorMargin).toBeNull();
    expect(twoDraws.losPctA).toBe(50);

    const allWins = computeMatchStats([makeGame(1, 'A'), makeGame(2, 'A'), makeGame(3, 'A'), makeGame(4, 'A')]);
    expect(allWins.scorePctA).toBe(100);
    expect(allWins.eloDiffA).toBe(920);
    expect(allWins.losPctA).toBeGreaterThan(95);

    const allLosses = computeMatchStats([makeGame(1, 'B'), makeGame(2, 'B')]);
    expect(allLosses.scorePctA).toBe(0);
    expect(allLosses.eloDiffA).toBe(-920);
    expect(allLosses.losPctA).toBeLessThan(10);
  });

  it('checkMatchAdjudication enforces resign and draw thresholds', () => {
    expect(
      checkMatchAdjudication([800, 820, 850, 900], 20, {
        adjudicateDraw: true,
        adjudicateResign: true,
      }).adjudicated
    ).toBe(false);

    expect(
      checkMatchAdjudication([750, 760, 800, 900], 24, {
        adjudicateDraw: true,
        adjudicateResign: true,
      })
    ).toMatchObject({ adjudicated: true, result: '1-0', winnerColor: 'w' });

    expect(
      checkMatchAdjudication([-750, -800, -900, -1000], 24, {
        adjudicateDraw: false,
        adjudicateResign: true,
      })
    ).toMatchObject({ adjudicated: true, result: '0-1', winnerColor: 'b' });

    expect(
      checkMatchAdjudication([0, 5, -5, 10, -10, 0], 80, {
        adjudicateDraw: true,
        adjudicateResign: true,
      })
    ).toMatchObject({ adjudicated: true, result: '1/2-1/2', winnerColor: 'draw' });

    expect(
      checkMatchAdjudication([0, 5, -5, 10, -10, 0], 79, {
        adjudicateDraw: true,
        adjudicateResign: true,
      }).adjudicated
    ).toBe(false);
  });

  it('samplePairedBookOpening plays deterministic weighted moves and stops on errors', async () => {
    const res = await samplePairedBookOpening(
      INITIAL_FEN,
      2,
      async (fen) => {
        if (fen === INITIAL_FEN) {
          return [
            { uci: 'e2e4', san: 'e4', weight: 10, percent: 50, learn: 0, bookName: 'test.bin' },
            { uci: 'd2d4', san: 'd4', weight: 10, percent: 50, learn: 0, bookName: 'test.bin' },
          ];
        }
        return [{ uci: 'e7e5', san: 'e5', weight: 5, percent: 100, learn: 0, bookName: 'test.bin' }];
      },
      () => 0.1
    );
    expect(res.uciMoves).toEqual(['e2e4', 'e7e5']);
    expect(res.sanMoves).toEqual(['e4', 'e5']);

    const empty = await samplePairedBookOpening(INITIAL_FEN, 4, async () => {
      throw new Error('book unavailable');
    });
    expect(empty.uciMoves).toEqual([]);
    expect(empty.finalFen).toBe(INITIAL_FEN);
  });

  it('formatContenderDisplayLabel formats name, eloLimit, and stylePreset cleanly', () => {
    expect(formatContenderDisplayLabel({ engineId: '1', name: 'Shamata', eloLimit: null })).toBe('Shamata');
    expect(formatContenderDisplayLabel({ engineId: '1', name: '  ', eloLimit: null })).toBe('Engine');
    expect(formatContenderDisplayLabel({ engineId: '1', name: 'Shamata', eloLimit: 2200 })).toBe(
      'Shamata · 2200 Elo'
    );
    expect(
      formatContenderDisplayLabel({
        engineId: '1',
        name: 'Shamata',
        eloLimit: 1800,
        stylePreset: 'Aggressive',
      })
    ).toBe('Shamata · 1800 Elo · Aggressive');
  });

  it('exportEngineMatchPgn joins non-empty PGNs with blank lines', () => {
    const baseState = {
      matchId: 'm1',
      status: 'finished',
      pauseAfterCurrentGame: false,
      config: {} as EngineMatchState['config'],
      currentGameNumber: 2,
      currentWhiteContender: 'A',
      pairedOpeningFen: INITIAL_FEN,
      pairedOpeningMovesUci: [],
      pairedOpeningMovesSan: [],
      games: [],
      telemetry: {
        thinkingContender: null,
        depth: 0,
        nps: 0,
        evalWhiteCp: null,
        lastMoveSan: '',
        whiteTimeMs: 0,
        blackTimeMs: 0,
      },
      startedAt: 0,
    } satisfies EngineMatchState;

    expect(exportEngineMatchPgn(baseState)).toBe('');
    expect(
      exportEngineMatchPgn({
        ...baseState,
        games: [makeGame(1, 'A', '  [Event "G1"]\n\n1-0  '), makeGame(2, 'B', '[Event "G2"]\n\n0-1')],
      })
    ).toBe('[Event "G1"]\n\n1-0\n\n[Event "G2"]\n\n0-1');
  });
});

describe('horizonExplorer pure helpers', () => {
  it('normalizeMateScore handles null/NaN and mate-0 polarity', () => {
    expect(normalizeMateScore(null)).toBeNull();
    expect(normalizeMateScore(Number.NaN)).toBeNull();
    expect(normalizeMateScore(0, 'w')).toBe(-1);
    expect(normalizeMateScore(0, 'b')).toBe(1);
    expect(normalizeMateScore(3, 'w')).toBe(3);
    expect(normalizeMateScore(-2, 'b')).toBe(-2);
  });

  it('evalToNumericScore and evalToCappedCp rank mates and clamp centipawns', () => {
    expect(evalToNumericScore(null, null)).toBe(0);
    expect(evalToNumericScore(150, null)).toBe(150);
    expect(evalToNumericScore(null, 2)).toBeGreaterThan(evalToNumericScore(null, 5));
    expect(evalToNumericScore(null, -2)).toBeLessThan(evalToNumericScore(null, -5));

    expect(evalToCappedCp(2500, null, 1500)).toBe(1500);
    expect(evalToCappedCp(-2500, null, 1500)).toBe(-1500);
    expect(evalToCappedCp(null, 2, 1500)).toBe(1600);
    expect(evalToCappedCp(null, -2, 1500)).toBe(-1600);
  });

  it('sortHorizonBranches orders by side to move and demotes forbidden branches', () => {
    const branches = [
      makeBranch({ candidateUci: 'e2e4', candidateSan: 'e4', minimaxCp: 80, tag: 'forbidden' }),
      makeBranch({ candidateUci: 'd2d4', candidateSan: 'd4', minimaxCp: 30 }),
      makeBranch({ candidateUci: 'c2c4', candidateSan: 'c4', minimaxCp: 50 }),
    ];
    expect(sortHorizonBranches(branches, 'w').map((b) => b.candidateSan)).toEqual(['c4', 'd4', 'e4']);
    expect(sortHorizonBranches(branches, 'b').map((b) => b.candidateSan)).toEqual(['d4', 'c4', 'e4']);
  });

  it('combineEngineEvaluations supports primary, conservative, and average consensus', () => {
    expect(combineEngineEvaluations([], 'w', 'average')).toEqual({ scoreCp: null, scoreMate: null });

    const single = [{ scoreCp: 42, scoreMate: null }];
    expect(combineEngineEvaluations(single, 'w', 'average')).toEqual({ scoreCp: 42, scoreMate: null });

    const pair = [
      { scoreCp: 100, scoreMate: null },
      { scoreCp: -20, scoreMate: null },
    ];
    expect(combineEngineEvaluations(pair, 'w', 'primary')).toEqual({ scoreCp: 100, scoreMate: null });
    expect(combineEngineEvaluations(pair, 'w', 'conservative')).toEqual({ scoreCp: -20, scoreMate: null });
    expect(combineEngineEvaluations(pair, 'b', 'conservative')).toEqual({ scoreCp: 100, scoreMate: null });
    expect(combineEngineEvaluations(pair, 'w', 'average')).toEqual({ scoreCp: 40, scoreMate: null });

    const bothMate = [
      { scoreCp: null, scoreMate: 2 },
      { scoreCp: null, scoreMate: 4 },
    ];
    expect(combineEngineEvaluations(bothMate, 'w', 'average')).toEqual({ scoreCp: null, scoreMate: 3 });

    const mixedMateCp = [
      { scoreCp: null, scoreMate: 2 },
      { scoreCp: 800, scoreMate: null },
    ];
    const mixed = combineEngineEvaluations(mixedMateCp, 'w', 'average');
    expect(mixed.scoreMate).toBeNull();
    expect(mixed.scoreCp).toBe(1200);
  });

  it('serializeHorizonProject / parseHorizonProject round-trips and rejects invalid payloads', () => {
    const project: HorizonProjectFile = {
      format: 'shamata-horizon-v1',
      savedAt: 1700000000000,
      title: 'Test Study',
      rootFen: INITIAL_FEN,
      config: DEFAULT_HORIZON_CONFIG,
      nodesEvaluated: 12,
      branches: [makeBranch({ candidateUci: 'e2e4', candidateSan: 'e4', tag: 'interesting', note: 'Main line' })],
    };

    const parsed = parseHorizonProject(`\uFEFF${serializeHorizonProject(project)}`);
    expect(parsed).not.toBeNull();
    expect(parsed?.title).toBe('Test Study');
    expect(parsed?.branches[0].tag).toBe('interesting');
    expect(parsed?.branches[0].note).toBe('Main line');

    expect(parseHorizonProject('not json')).toBeNull();
    expect(parseHorizonProject(JSON.stringify({ ...project, format: 'wrong' }))).toBeNull();
    expect(parseHorizonProject(JSON.stringify({ ...project, rootFen: 'invalid-fen' }))).toBeNull();
  });

  it('computeSprtStatus computes pentanomial LLR and only stops on completed pairs after minGames', () => {
    const mkGame = (n: number, winner: 'A' | 'B' | 'draw'): EngineMatchGameRecord => ({
      gameNumber: n,
      whiteContender: n % 2 === 1 ? 'A' : 'B',
      whiteName: 'A',
      blackName: 'B',
      result: winner === 'A' ? '1-0' : winner === 'B' ? '0-1' : '1/2-1/2',
      winnerContender: winner,
      terminationReason: 'mate',
      openingSummary: 'book',
      plies: 40,
      durationMs: 1000,
      pgn: '',
    });

    const games20: EngineMatchGameRecord[] = Array.from({ length: 20 }, (_, i) =>
      mkGame(i + 1, i % 4 === 0 ? 'draw' : 'A')
    );
    const res = computeSprtStatus(
      games20,
      { enabled: true, elo0: 0, elo1: 10, alpha: 0.05, beta: 0.05, minGames: 20 },
      true
    );
    expect(res.pairsCount).toBe(10);
    expect(res.llr).toBeGreaterThan(2.94);
    expect(res.status).toBe('H1');

    const resOdd = computeSprtStatus(
      [...games20, mkGame(21, 'A')],
      { enabled: true, elo0: 0, elo1: 10, alpha: 0.05, beta: 0.05, minGames: 20 },
      true
    );
    expect(resOdd.status).toBe('running');
  });

  it('buildTournamentPairings and computeTournamentStandings rank Gauntlet/Round-Robin via Bradley-Terry', () => {
    const contenders = [
      { engineId: 'e1', name: 'Shamata', eloLimit: null },
      { engineId: 'e2', name: 'Challenger1', eloLimit: null },
      { engineId: 'e3', name: 'Challenger2', eloLimit: null },
    ];
    expect(buildTournamentPairings('gauntlet', contenders, 4)).toHaveLength(2);
    expect(buildTournamentPairings('round-robin', contenders, 4)).toHaveLength(3);

    const games: TournamentGameRecord[] = [
      {
        engineAId: 'e1',
        engineBId: 'e2',
        gameNumber: 1,
        whiteContender: 'A',
        whiteName: 'Shamata',
        blackName: 'Challenger1',
        result: '1-0',
        winnerContender: 'A',
        terminationReason: 'mate',
        openingSummary: 'book',
        plies: 30,
        durationMs: 500,
        pgn: '',
      },
      {
        engineAId: 'e2',
        engineBId: 'e3',
        gameNumber: 2,
        whiteContender: 'A',
        whiteName: 'Challenger1',
        blackName: 'Challenger2',
        result: '1-0',
        winnerContender: 'A',
        terminationReason: 'mate',
        openingSummary: 'book',
        plies: 30,
        durationMs: 500,
        pgn: '',
      },
    ];
    const standings = computeTournamentStandings(contenders, games);
    expect(standings.map((s) => s.engineId)).toEqual(['e1', 'e2', 'e3']);
    expect(standings[0].elo).toBeGreaterThan(standings[1].elo);
    expect(standings[1].elo).toBeGreaterThan(standings[2].elo);
  });

  it('mergeHorizonBranches preserves manual tags/notes and retains older candidates', () => {
    const existing = [
      makeBranch({ candidateUci: 'e2e4', candidateSan: 'e4', minimaxCp: 20, tag: 'forced', note: 'Keep this' }),
      makeBranch({ candidateUci: 'g1f3', candidateSan: 'Nf3', minimaxCp: 10 }),
    ];
    const incoming = [
      makeBranch({ candidateUci: 'e2e4', candidateSan: 'e4', minimaxCp: 55 }),
      makeBranch({ candidateUci: 'd2d4', candidateSan: 'd4', minimaxCp: 40 }),
    ];

    const merged = mergeHorizonBranches(existing, incoming, 'w');
    expect(merged.map((b) => b.candidateSan)).toEqual(['e4', 'd4', 'Nf3']);
    expect(merged[0].minimaxCp).toBe(55);
    expect(merged[0].tag).toBe('forced');
    expect(merged[0].note).toBe('Keep this');
  });
});
