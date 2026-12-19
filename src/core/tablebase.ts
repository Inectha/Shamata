import type { HorizonCandidateLine } from '../types/chess';
import { getTurnFromFen, playUciOnFen } from './chessRules';

export type TablebaseCategory =
  | 'win'
  | 'maybe-win'
  | 'cursed-win'
  | 'draw'
  | 'blessed-loss'
  | 'maybe-loss'
  | 'loss'
  | 'unknown';

export interface TablebaseMoveEntry {
  uci: string;
  san: string;
  category: TablebaseCategory;
  dtz: number | null;
  dtm: number | null;
  zeroing: boolean;
  insufficientMaterial: boolean;
}

export interface TablebaseQueryResult {
  fen: string;
  pieceCount: number;
  source?: 'lichess' | 'local-engine';
  category: TablebaseCategory;
  dtz: number | null;
  dtm: number | null;
  checkmate: boolean;
  stalemate: boolean;
  insufficientMaterial: boolean;
  moves: TablebaseMoveEntry[];
}

interface RawLichessTbMove {
  uci?: string;
  san?: string;
  category?: string;
  dtz?: number | null;
  dtm?: number | null;
  zeroing?: boolean;
  insufficient_material?: boolean;
}

interface RawLichessTbResponse {
  category?: string;
  dtz?: number | null;
  dtm?: number | null;
  checkmate?: boolean;
  stalemate?: boolean;
  insufficient_material?: boolean;
  moves?: RawLichessTbMove[];
}

const tbCache = new Map<string, TablebaseQueryResult>();

export function countPiecesInFen(fen: string): number {
  const boardPart = fen.trim().split(/\s+/)[0] ?? '';
  let count = 0;
  for (let i = 0; i < boardPart.length; i++) {
    const ch = boardPart[i];
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
      count += 1;
    }
  }
  return count;
}

export function isTablebaseEligible(fen: string): boolean {
  const count = countPiecesInFen(fen);
  return count >= 2 && count <= 7;
}

/**
 * Inverses a child-position category into the mover's perspective.
 * Note: Lichess Tablebase API returns move.category from the OPPONENT's perspective after the move,
 * so a move leading to 'loss' for the opponent is a 'win' for the side to move!
 */
export function invertTablebaseCategory(cat?: string): TablebaseCategory {
  switch (cat) {
    case 'loss':
      return 'win';
    case 'maybe-loss':
      return 'maybe-win';
    case 'blessed-loss':
      return 'cursed-win';
    case 'draw':
      return 'draw';
    case 'cursed-win':
      return 'blessed-loss';
    case 'maybe-win':
      return 'maybe-loss';
    case 'win':
      return 'loss';
    default:
      return 'unknown';
  }
}

export function normalizeTablebaseCategory(cat?: string): TablebaseCategory {
  switch (cat) {
    case 'win':
    case 'maybe-win':
    case 'cursed-win':
    case 'draw':
    case 'blessed-loss':
    case 'maybe-loss':
    case 'loss':
      return cat;
    default:
      return 'unknown';
  }
}

function applyFiftyMoveRuleCategory(
  category: TablebaseCategory,
  dtz: number | null
): TablebaseCategory {
  if (dtz !== null && Math.abs(dtz) > 100) {
    if (category === 'win') return 'cursed-win';
    if (category === 'loss') return 'blessed-loss';
  }
  return category;
}

export function parseLichessTablebaseResponse(
  fen: string,
  json: RawLichessTbResponse
): TablebaseQueryResult {
  const pieceCount = countPiecesInFen(fen);
  const rawMoves = Array.isArray(json.moves) ? json.moves : [];
  const moves: TablebaseMoveEntry[] = rawMoves
    .filter((m) => Boolean(m.uci && m.san))
    .map((m) => {
      const moveDtz = typeof m.dtz === 'number' ? Math.abs(m.dtz) : null;
      return {
        uci: m.uci!,
        san: m.san!,
        category: applyFiftyMoveRuleCategory(invertTablebaseCategory(m.category), moveDtz),
        dtz: moveDtz,
        dtm: typeof m.dtm === 'number' ? Math.abs(m.dtm) : null,
        zeroing: Boolean(m.zeroing),
        insufficientMaterial: Boolean(m.insufficient_material),
      };
    });

  const dtz = typeof json.dtz === 'number' ? Math.abs(json.dtz) : null;
  return {
    fen,
    pieceCount,
    source: 'lichess',
    category: applyFiftyMoveRuleCategory(normalizeTablebaseCategory(json.category), dtz),
    dtz,
    dtm: typeof json.dtm === 'number' ? Math.abs(json.dtm) : null,
    checkmate: Boolean(json.checkmate),
    stalemate: Boolean(json.stalemate),
    insufficientMaterial: Boolean(json.insufficient_material),
    moves,
  };
}

/**
 * Converts local UCI engine + optional Syzygy MultiPV lines into a full WDL/DTM endgame table
 * when internet / tablebase.lichess.ovh is unavailable.
 */
export function buildOfflineTablebaseFallback(
  fen: string,
  lines: HorizonCandidateLine[]
): TablebaseQueryResult | null {
  if (!lines || lines.length === 0) return null;
  const turn = getTurnFromFen(fen);
  const sign = turn === 'w' ? 1 : -1;

  const classifyFromEval = (scoreCp: number | null, scoreMate: number | null): TablebaseCategory => {
    if (typeof scoreMate === 'number' && scoreMate !== 0) {
      return scoreMate * sign > 0 ? 'win' : 'loss';
    }
    if (typeof scoreCp === 'number') {
      const moverCp = scoreCp * sign;
      if (moverCp >= 400) return 'win';
      if (moverCp <= -400) return 'loss';
      if (Math.abs(moverCp) <= 25) return 'draw';
      return 'unknown';
    }
    return 'unknown';
  };

  const moves: TablebaseMoveEntry[] = [];
  for (const l of lines) {
    const uci = l.uciMove;
    if (!uci || uci.length < 4) continue;
    const played = playUciOnFen(fen, uci);
    if (!played) continue;
    moves.push({
      uci,
      san: played.san,
      category: classifyFromEval(l.scoreCp, l.scoreMate),
      dtz: null,
      dtm: typeof l.scoreMate === 'number' ? Math.abs(l.scoreMate) : null,
      zeroing: false,
      insufficientMaterial: false,
    });
  }

  if (moves.length === 0) return null;
  return {
    fen,
    pieceCount: countPiecesInFen(fen),
    source: 'local-engine',
    category: moves[0].category,
    dtz: null,
    dtm: moves[0].dtm,
    checkmate: false,
    stalemate: false,
    insufficientMaterial: false,
    moves,
  };
}

export async function querySyzygyTablebase(
  fen: string,
  signal?: AbortSignal,
  offlineFallback?: {
    enginePath?: string;
    syzygyPath?: string;
    evalLines?: (req: {
      enginePath: string;
      fen: string;
      multiPv: number;
      movetimeMs: number;
      syzygyPath?: string;
    }) => Promise<HorizonCandidateLine[]>;
  }
): Promise<TablebaseQueryResult | null> {
  if (!isTablebaseEligible(fen)) return null;
  const cacheKey = `${fen}|${offlineFallback?.enginePath ?? ''}`;
  const cached = tbCache.get(cacheKey);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    const url = `https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`;
    const res = await fetch(url, { signal: controller.signal });
    if (res.ok) {
      const json = (await res.json()) as RawLichessTbResponse;
      const parsed = parseLichessTablebaseResponse(fen, json);
      if (tbCache.size >= 150) {
        const oldest = tbCache.keys().next().value;
        if (oldest) tbCache.delete(oldest);
      }
      tbCache.set(cacheKey, parsed);
      return parsed;
    }
  } catch {
    // Fall through to offline local Syzygy / UCI engine fallback
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  if (signal?.aborted) return null;

  if (offlineFallback?.enginePath && offlineFallback.evalLines) {
    try {
      const lines = await offlineFallback.evalLines({
        enginePath: offlineFallback.enginePath,
        fen,
        multiPv: 25,
        movetimeMs: 650,
        syzygyPath: offlineFallback.syzygyPath,
      });
      if (signal?.aborted) return null;
      const offlineRes = buildOfflineTablebaseFallback(fen, lines);
      if (offlineRes) {
        tbCache.set(cacheKey, offlineRes);
        return offlineRes;
      }
    } catch {
      return null;
    }
  }

  return null;
}
