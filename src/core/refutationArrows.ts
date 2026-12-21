import type { BoardArrow } from '../types/chess';
import { buildRefutationBoardArrows } from './broadcastAnalysis';
import { playUciOnFen } from './chessRules';

export interface RefutationOverlayOptions {
  maxMoves?: number;
  color?: string;
}

export interface RefutationOverlayResult {
  sanMoves: string[];
  arrows: BoardArrow[];
}

const DEFAULT_MAX_REFUTATION_MOVES = 4;

/**
 * Formats a 0-based refutation ply index as relative move-pair notation:
 * 0 -> "1.", 1 -> "1…", 2 -> "2.", 3 -> "2…"
 */
export function formatRefutationPlyLabel(plyIndex: number): string {
  const safeIdx = Math.max(0, Math.trunc(plyIndex));
  const pairNum = Math.floor(safeIdx / 2) + 1;
  return safeIdx % 2 === 0 ? `${pairNum}.` : `${pairNum}…`;
}

/**
 * Formats a sequence of refutation SAN moves with matching relative move-pair
 * labels so the board clear pill matches the SVG arrow badges.
 */
export function formatRefutationSanPreview(sanMoves: string[]): string {
  if (!Array.isArray(sanMoves) || sanMoves.length === 0) return '';
  return sanMoves
    .slice(0, DEFAULT_MAX_REFUTATION_MOVES)
    .map((san, idx) => `${formatRefutationPlyLabel(idx)} ${san}`)
    .join(' ');
}

/**
 * Builds a capped (1..4 ply) dashed, numbered ("1".."4" backwards-compatible `label`,
 * plus chess move-pair `displayLabel` "1.", "1…", "2.", "2…") refutation arrow overlay
 * by delegating UCI-to-square resolution to `buildRefutationBoardArrows` / `playUciOnFen`.
 */
export function buildRefutationOverlayArrows(
  fen: string,
  refutationLineUci: string[],
  options?: RefutationOverlayOptions
): RefutationOverlayResult {
  if (!fen || !Array.isArray(refutationLineUci) || refutationLineUci.length === 0) {
    return { sanMoves: [], arrows: [] };
  }

  const rawMax =
    typeof options?.maxMoves === 'number' && Number.isFinite(options.maxMoves)
      ? Math.trunc(options.maxMoves)
      : DEFAULT_MAX_REFUTATION_MOVES;
  const maxMoves = Math.min(4, Math.max(1, rawMax));

  const built = buildRefutationBoardArrows(fen, refutationLineUci, maxMoves);
  if (built.arrows.length === 0) {
    return { sanMoves: [], arrows: [] };
  }

  const overrideColor = options?.color?.trim();
  const arrows: BoardArrow[] = built.arrows.map((arrow, idx) => ({
    ...arrow,
    ...(overrideColor ? { color: overrideColor } : {}),
    dashed: true,
    label: String(idx + 1),
    displayLabel: formatRefutationPlyLabel(idx),
    isOpponentReply: idx % 2 === 1,
  }));

  return {
    sanMoves: built.sanMoves,
    arrows,
  };
}

/**
 * Derives SAN move labels along a BoardArrow sequence starting from `fen`
 * using the canonical `playUciOnFen` chessops resolver (no duplicate parser).
 */
export function deriveRefutationSanMoves(fen: string, arrows: BoardArrow[]): string[] {
  if (!fen || !Array.isArray(arrows) || arrows.length === 0) return [];
  const sanMoves: string[] = [];
  let curFen = fen;

  for (const arrow of arrows.slice(0, 4)) {
    const baseUci = `${arrow.from}${arrow.to}`.trim().toLowerCase();
    if (!baseUci) break;
    const played =
      playUciOnFen(curFen, baseUci) ?? playUciOnFen(curFen, `${baseUci}q`);
    if (!played) break;
    sanMoves.push(played.san);
    curFen = played.fen;
  }

  return sanMoves;
}
