import { describe, expect, it } from 'vitest';
import {
  buildShdbStyleErrorReport,
  ebShrink,
  findWeakestDiagnosticDimension,
  wilsonCI,
  type DiagnosticGameInput,
} from '../playerDiagnosticReport';

function makeEvaluatedGame(idx: number, opts?: { withClock?: boolean; win?: boolean }): DiagnosticGameInput {
  const withClock = opts?.withClock ?? true;
  const clk = (s: string) => (withClock ? ` [%clk ${s}]` : '');
  const tcHeader = withClock ? '[TimeControl "300+0"]\n' : '';
  const result = opts?.win === false ? '0-1' : '1-0';
  return {
    id: `g_${idx}`,
    white: 'Test Hero',
    black: `Rival ${idx}`,
    whiteElo: '1900',
    blackElo: '1880',
    result,
    date: `2026.01.${String((idx % 28) + 1).padStart(2, '0')}`,
    eco: 'C50',
    pgn: [
      `[Event "Diagnostic Sample ${idx}"]`,
      '[White "Test Hero"]',
      `[Black "Rival ${idx}"]`,
      tcHeader.trimEnd(),
      `[Result "${result}"]`,
      '',
      `1. e4 {[%eval 0.25]${clk('0:04:55')}} 1... e5 {[%eval 0.25]${clk('0:04:55')}} 2. Nf3 {[%eval 0.28]${clk('0:04:50')}} 2... Nc6 {[%eval 0.28]${clk('0:04:48')}} 3. Bc4 {[%eval 0.30]${clk('0:04:40')}} 3... Nf6 {[%eval 0.30]${clk('0:04:40')}} 4. d3 {[%eval 0.25]${clk('0:00:35')}} 4... Bc5 {[%eval 1.90]${clk('0:03:00')}} 5. Nc3 {[%eval 2.10]${clk('0:00:25')}} ${result}`,
    ]
      .filter((l) => l !== '')
      .join('\n'),
    shamataFrames: [
      {
        ply: 5,
        risk: 40,
        minCandRisk: 20,
        objCp: 30,
        practicalCp: 48,
        oppGap: 110,
        fragility: 65,
        sharpness: 60,
        deltaWinPct: 2,
        isTimeTrouble: false,
      },
      {
        ply: 7,
        risk: 62,
        minCandRisk: 30,
        objCp: 25,
        practicalCp: 40,
        oppGap: 150,
        fragility: 72,
        sharpness: 75,
        deltaWinPct: idx % 3 === 0 ? 22 : 3,
        isTimeTrouble: withClock,
      },
    ],
  };
}

describe('Shamata v2.2 Deel 3 — Offline SHDB v3 Style & Error Report', () => {
  it('computes exact Wilson Score 95% CI and Empirical Bayes shrinkage reference vectors', () => {
    const ci = wilsonCI(6, 10);
    expect(Math.abs(ci.lower - 31.3)).toBeLessThanOrEqual(0.2);
    expect(Math.abs(ci.upper - 83.2)).toBeLessThanOrEqual(0.2);

    const shrunkSmall = ebShrink(9, 10, 0.6, 12);
    expect(Math.abs(shrunkSmall - 73.6)).toBeLessThanOrEqual(0.2);

    const shrunkLarge = ebShrink(135, 150, 0.6, 12);
    expect(Math.abs(shrunkLarge - 87.8)).toBeLessThanOrEqual(0.2);
  });

  it('dims insufficient samples (endgame n=4 < 12 => insufficient & shrunkValue === null)', () => {
    const games = [
      makeEvaluatedGame(1),
      makeEvaluatedGame(2),
      makeEvaluatedGame(3),
      makeEvaluatedGame(4),
    ];
    const report = buildShdbStyleErrorReport({
      playerName: 'Test Hero',
      colorFilter: 'white',
      games,
      lang: 'en',
    });

    const endgame = report.dimensions.find((d) => d.id === 'endgame')!;
    expect(endgame.sampleSize).toBeLessThan(12);
    expect(endgame.confidenceTier).toBe('insufficient');
    expect(endgame.shrunkValue).toBeNull();
    expect(endgame.ciLower).toBeNull();
    expect(endgame.ciUpper).toBeNull();

    const opening = report.dimensions.find((d) => d.id === 'opening')!;
    expect(opening.confidenceTier).toBe('insufficient');
    expect(opening.shrunkValue).toBeNull();
    expect(report.phaseClockGrid).toHaveLength(6);
  });

  it('handles missing [%clk] cleanly without crashing (time_management insufficient, clockFragility null)', () => {
    const games = Array.from({ length: 18 }, (_, i) =>
      makeEvaluatedGame(i + 1, { withClock: false })
    );
    const report = buildShdbStyleErrorReport({
      playerName: 'Test Hero',
      colorFilter: 'white',
      games,
      lang: 'en',
    });

    expect(report.clockCoveragePct).toBe(0);
    const timeDim = report.dimensions.find((d) => d.id === 'time_management')!;
    expect(timeDim.confidenceTier).toBe('insufficient');
    expect(timeDim.shrunkValue).toBeNull();
    expect(report.riskSignature.clockFragility).toBeNull();

    const opening = report.dimensions.find((d) => d.id === 'opening')!;
    expect(opening.confidenceTier).toBe('indicative');
    expect(opening.shrunkValue).not.toBeNull();
    const weakest = findWeakestDiagnosticDimension(report);
    expect(weakest).not.toBeNull();
  });
});
