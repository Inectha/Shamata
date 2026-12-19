import { describe, expect, it } from 'vitest';
import { computeHumanThinkTimeMs, detectThinkPhase } from '../humanThinkTime';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MIDDLE_FEN = 'r1bq1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 4 9';
const ENDGAME_FEN = '8/5pk1/6p1/3p4/3P4/5K2/5PP1/8 w - - 0 42';

describe('humanThinkTime', () => {
  it('detects opening, middlegame, and endgame phases', () => {
    expect(detectThinkPhase(START_FEN, 0)).toBe('opening');
    expect(detectThinkPhase(MIDDLE_FEN, 18)).toBe('middlegame');
    expect(detectThinkPhase(ENDGAME_FEN, 84)).toBe('endgame');
  });

  it('returns 0 extra delay when disabled', () => {
    const res = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 18,
      enginePace: 'normal',
      engineRemainingMs: 60000,
      elapsedMs: 120,
      enabled: false,
      rng: () => 0.5,
    });
    expect(res.extraDelayMs).toBe(0);
    expect(res.targetThinkMs).toBe(120);
  });

  it('subtracts actual engine elapsedMs from target think time', () => {
    const fastSearch = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 18,
      enginePace: 'normal',
      engineRemainingMs: 300000,
      elapsedMs: 50,
      rng: () => 0.5,
    });
    expect(fastSearch.phase).toBe('middlegame');
    expect(fastSearch.targetThinkMs).toBe(2250);
    expect(fastSearch.extraDelayMs).toBe(2200);

    const slowSearch = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 18,
      enginePace: 'normal',
      engineRemainingMs: 300000,
      elapsedMs: 3000,
      rng: () => 0.5,
    });
    expect(slowSearch.extraDelayMs).toBe(0);
  });

  it('protects against flagging in time trouble (< 15s, < 5s, <= 2s)', () => {
    const under2s = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 30,
      enginePace: 'deep',
      engineRemainingMs: 1900,
      elapsedMs: 100,
      rng: () => 0.9,
    });
    expect(under2s.inTimeTrouble).toBe(true);
    expect(under2s.extraDelayMs).toBe(0);

    const under5s = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 30,
      enginePace: 'deep',
      engineRemainingMs: 4200,
      elapsedMs: 50,
      rng: () => 0.9,
    });
    expect(under5s.inTimeTrouble).toBe(true);
    expect(under5s.targetThinkMs).toBeLessThanOrEqual(450);

    const under15s = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 30,
      enginePace: 'deep',
      engineRemainingMs: 10000,
      elapsedMs: 100,
      rng: () => 0.9,
    });
    expect(under15s.inTimeTrouble).toBe(true);
    expect(under15s.targetThinkMs).toBeLessThanOrEqual(1200);
  });

  it('thinks shorter in opening than middlegame for the same pace and rng', () => {
    const opening = computeHumanThinkTimeMs({
      fen: START_FEN,
      plyCount: 2,
      enginePace: 'normal',
      engineRemainingMs: null,
      elapsedMs: 0,
      rng: () => 0.5,
    });
    const middle = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 20,
      enginePace: 'normal',
      engineRemainingMs: null,
      elapsedMs: 0,
      rng: () => 0.5,
    });
    expect(opening.targetThinkMs).toBeLessThan(middle.targetThinkMs);
  });

  it('respects enginePace ordering (fast < normal < deep)', () => {
    const fast = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 20,
      enginePace: 'fast',
      engineRemainingMs: null,
      elapsedMs: 0,
      rng: () => 0.5,
    });
    const normal = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 20,
      enginePace: 'normal',
      engineRemainingMs: null,
      elapsedMs: 0,
      rng: () => 0.5,
    });
    const deep = computeHumanThinkTimeMs({
      fen: MIDDLE_FEN,
      plyCount: 20,
      enginePace: 'deep',
      engineRemainingMs: null,
      elapsedMs: 0,
      rng: () => 0.5,
    });
    expect(fast.targetThinkMs).toBeLessThan(normal.targetThinkMs);
    expect(normal.targetThinkMs).toBeLessThan(deep.targetThinkMs);
  });
});
