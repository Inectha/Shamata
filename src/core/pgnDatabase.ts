import { makeSquare, makeUci, type Board } from 'chessops';
import { makeFen } from 'chessops/fen';
import { makePgn, parsePgn, startingPosition } from 'chessops/pgn';
import { makeSanAndPlay, parseSan } from 'chessops/san';
import type { DatabaseGameRecord, PositionMoveStat } from '../types/chess';
import { extractPawnStructureKey, normalizeEpd } from './chessRules';

let dbSeq = 1;

function extractPawnKeyFromBoard(board: Board): string {
  const whitePawns: string[] = [];
  const blackPawns: string[] = [];
  for (const sq of board.white.intersect(board.pawn)) {
    whitePawns.push(makeSquare(sq));
  }
  for (const sq of board.black.intersect(board.pawn)) {
    blackPawns.push(makeSquare(sq));
  }
  return `W:${whitePawns.join(',')}|B:${blackPawns.join(',')}`;
}

export function parseMultiGamePgnDatabase(
  pgnText: string,
  maxGames = 5000,
  sourceName = 'GM Classics'
): DatabaseGameRecord[] {
  const parsedGames = parsePgn(pgnText);
  const records: DatabaseGameRecord[] = [];

  for (let i = 0; i < Math.min(parsedGames.length, maxGames); i++) {
    const g = parsedGames[i];
    const startRes = startingPosition(g.headers);
    if (startRes.isErr) continue;

    const pos = startRes.unwrap();
    let currentEpd = normalizeEpd(makeFen(pos.toSetup()));
    const positions: Record<string, { san: string; uci: string }> = {};
    const pawnSet = new Set<string>();
    const previewTokens: string[] = [];
    let hasAnnotations = Boolean(g.comments && g.comments.length > 0);
    let plyCount = 0;

    pawnSet.add(extractPawnKeyFromBoard(pos.board));

    for (const nodeData of g.moves.mainline()) {
      const move = parseSan(pos, nodeData.san);
      if (!move) break;

      const uci = makeUci(move);
      const san = makeSanAndPlay(pos, move);

      if (
        !hasAnnotations &&
        ((nodeData.comments && nodeData.comments.length > 0) ||
          (nodeData.nags && nodeData.nags.length > 0))
      ) {
        hasAnnotations = true;
      }

      if (plyCount < 16) {
        if (plyCount % 2 === 0) {
          previewTokens.push(`${Math.floor(plyCount / 2) + 1}.${san}`);
        } else {
          previewTokens.push(san);
        }
      }

      if (!positions[currentEpd]) {
        positions[currentEpd] = { san, uci };
      }

      currentEpd = normalizeEpd(makeFen(pos.toSetup()));
      plyCount += 1;
      pawnSet.add(extractPawnKeyFromBoard(pos.board));
    }

    // Record final position as well so exact position search finds games ending there
    if (!positions[currentEpd]) {
      positions[currentEpd] = { san: '', uci: '' };
    }

    dbSeq += 1;
    records.push({
      id: `dbg_${dbSeq}`,
      sourceName,
      white: g.headers.get('White') ?? 'White',
      black: g.headers.get('Black') ?? 'Black',
      whiteElo: g.headers.get('WhiteElo'),
      blackElo: g.headers.get('BlackElo'),
      result: g.headers.get('Result') ?? '*',
      date: g.headers.get('Date'),
      event: g.headers.get('Event'),
      site: g.headers.get('Site'),
      round: g.headers.get('Round'),
      eco: g.headers.get('ECO'),
      opening: g.headers.get('Opening'),
      plyCount,
      hasAnnotations,
      movesPreview: previewTokens.join(' '),
      pgn: makePgn(g),
      positions,
      pawnStructures: Array.from(pawnSet),
    });
  }

  return records;
}

export interface DatabaseQueryResult {
  moveStats: PositionMoveStat[];
  matchingGames: DatabaseGameRecord[];
}

export interface DatabasePositionQueryOptions {
  minElo?: number;
  sourceName?: string;
}

function extractYearFromDate(dateStr?: string): number | undefined {
  if (!dateStr) return undefined;
  const match = /^(\d{4})/.exec(dateStr.trim());
  if (!match) return undefined;
  const yr = parseInt(match[1], 10);
  return Number.isFinite(yr) && yr >= 1000 && yr <= 2999 ? yr : undefined;
}

function getGameAvgElo(g: DatabaseGameRecord): number {
  const w = Number(g.whiteElo);
  const b = Number(g.blackElo);
  const hasW = Number.isFinite(w) && w > 0;
  const hasB = Number.isFinite(b) && b > 0;
  if (hasW && hasB) return (w + b) / 2;
  if (hasW) return w;
  if (hasB) return b;
  return 0;
}

export function queryDatabaseByPosition(
  games: DatabaseGameRecord[],
  fen: string,
  options?: DatabasePositionQueryOptions
): DatabaseQueryResult {
  const targetEpd = normalizeEpd(fen);
  const minElo = typeof options?.minElo === 'number' && options.minElo > 0 ? options.minElo : 0;
  const sourceName = options?.sourceName?.trim();
  const hasSourceFilter = Boolean(sourceName && sourceName !== 'all');

  const matchingGames: DatabaseGameRecord[] = [];
  const statMap = new Map<
    string,
    {
      san: string;
      uci: string;
      games: number;
      whiteWins: number;
      draws: number;
      blackWins: number;
      eloSum: number;
      eloCount: number;
      lastYear?: number;
    }
  >();

  for (const game of games) {
    if (hasSourceFilter && game.sourceName !== sourceName) continue;
    const avgElo = getGameAvgElo(game);
    if (minElo > 0 && avgElo < minElo) continue;

    const hit = game.positions[targetEpd];
    if (!hit) continue;
    matchingGames.push(game);

    if (!hit.san) continue;
    let entry = statMap.get(hit.san);
    if (!entry) {
      entry = {
        san: hit.san,
        uci: hit.uci,
        games: 0,
        whiteWins: 0,
        draws: 0,
        blackWins: 0,
        eloSum: 0,
        eloCount: 0,
      };
      statMap.set(hit.san, entry);
    }

    entry.games += 1;
    if (game.result === '1-0') entry.whiteWins += 1;
    else if (game.result === '0-1') entry.blackWins += 1;
    else if (game.result === '1/2-1/2') entry.draws += 1;

    if (avgElo > 1000) {
      entry.eloSum += avgElo;
      entry.eloCount += 1;
    }

    const yr = extractYearFromDate(game.date);
    if (yr !== undefined && (entry.lastYear === undefined || yr > entry.lastYear)) {
      entry.lastYear = yr;
    }
  }

  const moveStats: PositionMoveStat[] = Array.from(statMap.values())
    .sort((a, b) => b.games - a.games)
    .map((e) => ({
      san: e.san,
      uci: e.uci,
      games: e.games,
      whiteWins: e.whiteWins,
      draws: e.draws,
      blackWins: e.blackWins,
      avgElo: e.eloCount > 0 ? Math.round(e.eloSum / e.eloCount) : undefined,
      lastYear: e.lastYear,
    }));

  return { moveStats, matchingGames };
}

export function queryDatabaseByPawnStructure(
  games: DatabaseGameRecord[],
  fen: string
): DatabaseGameRecord[] {
  const key = extractPawnStructureKey(fen);
  if (!key) return [];
  return games.filter((g) => g.pawnStructures.includes(key));
}

export type DatabaseScopeMode = 'all' | 'position' | 'pawns' | 'annotated';
export type DatabaseSortColumn =
  | 'index'
  | 'white'
  | 'black'
  | 'elo'
  | 'result'
  | 'eco'
  | 'moves'
  | 'event'
  | 'date';

export interface DatabaseFilterOptions {
  scope: DatabaseScopeMode;
  fen: string;
  query: string;
  result: string; // 'all' | '1-0' | '1/2-1/2' | '0-1'
  minElo: number;
  ecoFilter: string;
  sourceName: string; // 'all' or specific source
  sortBy: DatabaseSortColumn;
  sortDir: 'asc' | 'desc';
}

export function filterAndSortDatabaseGames(
  games: DatabaseGameRecord[],
  opts: DatabaseFilterOptions
): DatabaseGameRecord[] {
  let pool = games;

  if (opts.scope === 'position') {
    const targetEpd = normalizeEpd(opts.fen);
    pool = pool.filter((g) => Boolean(g.positions[targetEpd]));
  } else if (opts.scope === 'pawns') {
    const pawnKey = extractPawnStructureKey(opts.fen);
    pool = pawnKey ? pool.filter((g) => g.pawnStructures.includes(pawnKey)) : [];
  } else if (opts.scope === 'annotated') {
    pool = pool.filter((g) => Boolean(g.hasAnnotations));
  }

  const q = opts.query.trim().toLowerCase();
  const ecoQ = opts.ecoFilter.trim().toLowerCase();

  const filtered = pool.filter((g) => {
    if (opts.sourceName && opts.sourceName !== 'all' && g.sourceName !== opts.sourceName) {
      return false;
    }
    if (opts.result && opts.result !== 'all' && g.result !== opts.result) {
      return false;
    }
    if (opts.minElo > 0 && getGameAvgElo(g) < opts.minElo) {
      return false;
    }
    if (ecoQ && !(g.eco ?? '').toLowerCase().startsWith(ecoQ)) {
      return false;
    }
    if (q) {
      const hay =
        `${g.white} ${g.black} ${g.event ?? ''} ${g.eco ?? ''} ${g.opening ?? ''} ${g.movesPreview ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (opts.sortBy === 'index') {
    return opts.sortDir === 'desc' ? [...filtered].reverse() : filtered;
  }

  const dir = opts.sortDir === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    switch (opts.sortBy) {
      case 'white':
        return a.white.localeCompare(b.white) * dir;
      case 'black':
        return a.black.localeCompare(b.black) * dir;
      case 'elo':
        return (getGameAvgElo(a) - getGameAvgElo(b)) * dir;
      case 'result':
        return a.result.localeCompare(b.result) * dir;
      case 'eco':
        return (a.eco ?? '').localeCompare(b.eco ?? '') * dir;
      case 'moves':
        return (a.plyCount - b.plyCount) * dir;
      case 'event':
        return (a.event ?? '').localeCompare(b.event ?? '') * dir;
      case 'date':
        return (a.date ?? '').localeCompare(b.date ?? '') * dir;
      default:
        return 0;
    }
  });
}
