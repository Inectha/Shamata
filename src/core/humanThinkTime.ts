import type { EnginePaceId } from '../types/chess';

export interface HumanThinkTimeInput {
  fen: string;
  plyCount: number;
  enginePace: EnginePaceId;
  engineRemainingMs: number | null;
  incrementMs?: number;
  elapsedMs: number;
  enabled?: boolean;
  /** Optional RNG returning [0, 1) for deterministic testing. */
  rng?: () => number;
}

export interface HumanThinkTimeResult {
  targetThinkMs: number;
  extraDelayMs: number;
  phase: 'opening' | 'middlegame' | 'endgame';
  inTimeTrouble: boolean;
}

function countNonKingPieces(fen: string): number {
  const placement = (fen || '').trim().split(/\s+/)[0] || '';
  let count = 0;
  for (const ch of placement) {
    if (
      ch === 'P' ||
      ch === 'N' ||
      ch === 'B' ||
      ch === 'R' ||
      ch === 'Q' ||
      ch === 'p' ||
      ch === 'n' ||
      ch === 'b' ||
      ch === 'r' ||
      ch === 'q'
    ) {
      count += 1;
    }
  }
  return count;
}

export function detectThinkPhase(
  fen: string,
  plyCount: number
): 'opening' | 'middlegame' | 'endgame' {
  const nonKingPieces = countNonKingPieces(fen);
  if (nonKingPieces <= 12) return 'endgame';
  if (plyCount < 14) return 'opening';
  return 'middlegame';
}

function baseRangeForPace(
  pace: EnginePaceId,
  phase: 'opening' | 'middlegame' | 'endgame'
): [number, number] {
  switch (pace) {
    case 'fast':
      if (phase === 'opening') return [450, 950];
      if (phase === 'endgame') return [500, 1100];
      return [650, 1450];
    case 'deep':
      if (phase === 'opening') return [900, 1900];
      if (phase === 'endgame') return [1200, 2800];
      return [2200, 4800];
    case 'clock':
    case 'normal':
    default:
      if (phase === 'opening') return [650, 1500];
      if (phase === 'endgame') return [850, 2100];
      return [1300, 3200];
  }
}

/**
 * Computes a realistic human-like think time target and the remaining
 * extra delay (after subtracting actual engine search `elapsedMs`).
 * Includes strict anti-flagging caps when clock time is low.
 */
export function computeHumanThinkTimeMs(
  input: HumanThinkTimeInput
): HumanThinkTimeResult {
  const phase = detectThinkPhase(input.fen, Math.max(0, input.plyCount));
  const elapsedMs = Math.max(0, Math.round(input.elapsedMs || 0));
  const rem = input.engineRemainingMs;
  const incMs = Math.max(0, Math.round(input.incrementMs || 0));
  const enabled = input.enabled !== false;

  if (!enabled) {
    return {
      targetThinkMs: elapsedMs,
      extraDelayMs: 0,
      phase,
      inTimeTrouble: rem !== null && rem < 15000,
    };
  }

  // Hard anti-flag safety: never add artificial delay with <= 2s remaining
  if (rem !== null && rem <= 2000) {
    return {
      targetThinkMs: elapsedMs,
      extraDelayMs: 0,
      phase,
      inTimeTrouble: true,
    };
  }

  const rngFn = input.rng ?? Math.random;
  const r = Math.max(0, Math.min(0.999999, rngFn()));

  let [minMs, maxMs] = baseRangeForPace(input.enginePace, phase);

  // When following the clock, gently scale with remaining time + increment
  if (input.enginePace === 'clock' && rem !== null) {
    const budget = rem * 0.035 + incMs * 0.5;
    const clampedBudget = Math.max(400, Math.min(5200, budget));
    const phaseFactor = phase === 'opening' ? 0.55 : phase === 'endgame' ? 0.8 : 1.0;
    const center = clampedBudget * phaseFactor;
    minMs = Math.max(350, Math.round(center * 0.65));
    maxMs = Math.max(minMs + 150, Math.round(center * 1.25));
  }

  let targetThinkMs = Math.round(minMs + r * (maxMs - minMs));

  let inTimeTrouble = false;
  if (rem !== null) {
    if (rem < 5000) {
      inTimeTrouble = true;
      // Scramble mode: keep very quick (<= 450ms total) and never flag
      const safeCap = Math.max(0, Math.min(450, rem - 1200));
      targetThinkMs = Math.min(targetThinkMs, safeCap);
    } else if (rem < 15000) {
      inTimeTrouble = true;
      // Low clock: speed up significantly while staying human
      const safeCap = Math.max(350, Math.min(1200, Math.round(rem * 0.14)));
      targetThinkMs = Math.min(targetThinkMs, safeCap);
    } else {
      // Never spend more than 20% of remaining clock on an artificial delay
      const safeCap = Math.max(400, rem - 2000, Math.round(rem * 0.2));
      const conservativeCap = Math.min(safeCap, Math.round(rem * 0.2) + incMs);
      targetThinkMs = Math.min(targetThinkMs, Math.max(400, conservativeCap));
    }
  }

  const extraDelayMs = Math.max(0, targetThinkMs - elapsedMs);
  return {
    targetThinkMs,
    extraDelayMs,
    phase,
    inTimeTrouble,
  };
}
