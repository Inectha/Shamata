import type {
  BroadcastUrlFetchResult,
  GameHeaders,
  GameTree,
  LanguageId,
  MoveNode,
  PieceColor,
} from '../types/chess';
import { INITIAL_FEN, getTurnFromFen, normalizeEpd, playUciOnFen } from './chessRules';
import {
  extractPgnCommentMeta,
  getMainlineNodes,
  getPathNodes,
  importPgnToTree,
} from './gameTree';

export const DEFAULT_BROADCAST_BASE_URL = 'https://lichess.org';

export interface BroadcastRoundSummary {
  id: string;
  name: string;
  ongoing?: boolean;
  finished?: boolean;
  startsAt?: number;
  url?: string;
}

export interface BroadcastTournamentSummary {
  id: string;
  name: string;
  description?: string;
  rounds: BroadcastRoundSummary[];
}

export interface BroadcastBoardGame {
  id: string;
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  result: string;
  site?: string;
  opening?: string;
  eco?: string;
  pgn: string;
}

export type BroadcastTournamentStatus = 'live' | 'upcoming' | 'finished';
export type BroadcastGameResultFilter = 'all' | 'ongoing' | 'decided';
export type BroadcastGameSortBy = 'default' | 'elo-desc' | 'ongoing-first';

export function buildBroadcastListUrl(baseUrl = DEFAULT_BROADCAST_BASE_URL, count = 100): string {
  const safeCount = Math.max(1, Math.min(100, Math.round(count)));
  return `${baseUrl.replace(/\/+$/, '')}/api/broadcast?nb=${safeCount}`;
}

export function buildBroadcastTopUrl(baseUrl = DEFAULT_BROADCAST_BASE_URL, page = 1): string {
  const safePage = Math.max(1, Math.round(page));
  return `${baseUrl.replace(/\/+$/, '')}/api/broadcast/top?page=${safePage}`;
}

export function buildBroadcastSearchUrl(baseUrl = DEFAULT_BROADCAST_BASE_URL, query: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/broadcast/search?q=${encodeURIComponent(query.trim())}`;
}

export function buildBroadcastRoundPgnUrl(
  baseUrl = DEFAULT_BROADCAST_BASE_URL,
  roundId: string
): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/broadcast/round/${encodeURIComponent(roundId)}.pgn`;
}

export function buildBroadcastStreamRoundPgnUrl(
  baseUrl = DEFAULT_BROADCAST_BASE_URL,
  roundId: string
): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/stream/broadcast/round/${encodeURIComponent(roundId)}.pgn`;
}

export function buildBroadcastRoundNdjsonUrl(
  baseUrl = DEFAULT_BROADCAST_BASE_URL,
  roundId: string
): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/broadcast/round/${encodeURIComponent(roundId)}.ndjson`;
}

function normalizeBroadcastEntry(raw: unknown): BroadcastTournamentSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as {
    id?: unknown;
    name?: unknown;
    description?: unknown;
    tour?: { id?: unknown; name?: unknown; description?: unknown };
    rounds?: Array<{
      id?: unknown;
      name?: unknown;
      ongoing?: unknown;
      finished?: unknown;
      startsAt?: unknown;
      url?: unknown;
    }>;
  };
  const tourObj = obj.tour && typeof obj.tour === 'object' ? obj.tour : obj;
  const id = typeof tourObj.id === 'string' ? tourObj.id : '';
  const name = typeof tourObj.name === 'string' ? tourObj.name : '';
  if (!id || !name) return null;

  const description = typeof tourObj.description === 'string' ? tourObj.description : undefined;
  const rawRounds = Array.isArray(obj.rounds) ? obj.rounds : [];
  const rounds: BroadcastRoundSummary[] = rawRounds
    .filter((r): r is {
      id: string;
      name: string;
      ongoing?: boolean;
      finished?: boolean;
      startsAt?: number;
      url?: string;
    } => Boolean(r && typeof r === 'object' && typeof r.id === 'string' && r.id && typeof r.name === 'string' && r.name))
    .map((r) => ({
      id: r.id,
      name: r.name,
      ongoing: Boolean(r.ongoing),
      finished: Boolean(r.finished),
      startsAt: typeof r.startsAt === 'number' ? r.startsAt : undefined,
      url: typeof r.url === 'string' ? r.url : undefined,
    }));

  return { id, name, description, rounds };
}

function deduplicateTournaments(list: BroadcastTournamentSummary[]): BroadcastTournamentSummary[] {
  const seen = new Set<string>();
  const unique: BroadcastTournamentSummary[] = [];
  for (const tour of list) {
    if (seen.has(tour.id)) continue;
    seen.add(tour.id);
    unique.push(tour);
  }
  return unique;
}

function orderLiveFirst(list: BroadcastTournamentSummary[]): BroadcastTournamentSummary[] {
  const live: BroadcastTournamentSummary[] = [];
  const nonLive: BroadcastTournamentSummary[] = [];
  for (const tour of list) {
    if (tour.rounds.some((r) => r.ongoing)) {
      live.push(tour);
    } else {
      nonLive.push(tour);
    }
  }
  return [...live, ...nonLive];
}

export function parseBroadcastNdjson(ndjson: string): BroadcastTournamentSummary[] {
  const list: BroadcastTournamentSummary[] = [];
  const lines = ndjson.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line) as unknown;
      const tour = normalizeBroadcastEntry(parsed);
      if (tour) list.push(tour);
    } catch {
      // skip malformed NDJSON line
    }
  }
  return list;
}

export function parseBroadcastTopJson(json: unknown): BroadcastTournamentSummary[] {
  if (!json || typeof json !== 'object') return [];
  if (Array.isArray(json)) {
    return deduplicateTournaments(
      json.map(normalizeBroadcastEntry).filter((t): t is BroadcastTournamentSummary => Boolean(t))
    );
  }
  const obj = json as {
    active?: unknown[];
    upcoming?: unknown[];
    past?: unknown[] | { currentPageResults?: unknown[] };
    currentPageResults?: unknown[];
    results?: unknown[];
  };
  const pastArr = Array.isArray(obj.past)
    ? obj.past
    : obj.past && typeof obj.past === 'object' && Array.isArray(obj.past.currentPageResults)
      ? obj.past.currentPageResults
      : [];
  const buckets = [
    ...(Array.isArray(obj.active) ? obj.active : []),
    ...(Array.isArray(obj.upcoming) ? obj.upcoming : []),
    ...pastArr,
    ...(Array.isArray(obj.currentPageResults) ? obj.currentPageResults : []),
    ...(Array.isArray(obj.results) ? obj.results : []),
  ];
  const parsed = buckets
    .map(normalizeBroadcastEntry)
    .filter((t): t is BroadcastTournamentSummary => Boolean(t));
  if (parsed.length > 0) {
    return deduplicateTournaments(parsed);
  }
  const single = normalizeBroadcastEntry(json);
  return single ? [single] : [];
}

function getPgnTag(pgn: string, tag: string): string | undefined {
  const re = new RegExp(`\\[${tag}\\s+"([^"]*)"\\]`);
  const m = pgn.match(re);
  return m ? m[1] : undefined;
}

export function splitBroadcastRoundPgn(pgnText: string): BroadcastBoardGame[] {
  const cleaned = pgnText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  const chunks = cleaned.split(/\n{2,}(?=\[Event\s+")/);
  const games: BroadcastBoardGame[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const pgn = chunks[i].trim();
    if (!pgn.includes('[Event ')) continue;
    const white = getPgnTag(pgn, 'White') ?? 'White';
    const black = getPgnTag(pgn, 'Black') ?? 'Black';
    const site = getPgnTag(pgn, 'Site');
    const eco = getPgnTag(pgn, 'ECO');
    const opening = getPgnTag(pgn, 'Opening') ?? eco;
    games.push({
      id: site ? `${site}-${i}` : `board-${i}`,
      white,
      black,
      whiteElo: getPgnTag(pgn, 'WhiteElo'),
      blackElo: getPgnTag(pgn, 'BlackElo'),
      result: getPgnTag(pgn, 'Result') ?? '*',
      site,
      opening,
      eco,
      pgn,
    });
  }
  return games;
}

export function getTournamentStatus(tour: BroadcastTournamentSummary): BroadcastTournamentStatus {
  if (tour.rounds.some((r) => r.ongoing)) return 'live';
  if (tour.rounds.length > 0 && tour.rounds.every((r) => r.finished)) return 'finished';
  return 'upcoming';
}

export function filterBroadcastTournaments(
  tournaments: BroadcastTournamentSummary[],
  options?: {
    query?: string;
    status?: 'all' | BroadcastTournamentStatus;
  }
): BroadcastTournamentSummary[] {
  const query = options?.query?.trim().toLowerCase() ?? '';
  const status = options?.status ?? 'all';
  return tournaments.filter((tour) => {
    if (status !== 'all' && getTournamentStatus(tour) !== status) {
      return false;
    }
    if (!query) return true;
    const haystack = [
      tour.name,
      tour.description ?? '',
      ...tour.rounds.map((r) => r.name),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });
}

function parseEloNumber(elo?: string): number {
  if (!elo) return 0;
  const n = Number(elo);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function getGameSortElo(game: BroadcastBoardGame): number {
  const w = parseEloNumber(game.whiteElo);
  const b = parseEloNumber(game.blackElo);
  if (w > 0 && b > 0) return (w + b) / 2;
  return Math.max(w, b);
}

function isGameOngoing(game: BroadcastBoardGame): boolean {
  const r = game.result.trim();
  return r === '' || r === '*';
}

export function filterAndSortBroadcastGames(
  games: BroadcastBoardGame[],
  options?: {
    query?: string;
    resultFilter?: BroadcastGameResultFilter;
    sortBy?: BroadcastGameSortBy;
  }
): BroadcastBoardGame[] {
  const query = options?.query?.trim().toLowerCase() ?? '';
  const resultFilter = options?.resultFilter ?? 'all';
  const sortBy = options?.sortBy ?? 'default';

  const filtered = games.filter((g) => {
    if (resultFilter === 'ongoing' && !isGameOngoing(g)) return false;
    if (resultFilter === 'decided' && isGameOngoing(g)) return false;
    if (!query) return true;
    const haystack = [g.white, g.black, g.opening ?? '', g.eco ?? ''].join(' ').toLowerCase();
    return haystack.includes(query);
  });

  if (sortBy === 'default') return filtered;

  return [...filtered].sort((a, b) => {
    if (sortBy === 'ongoing-first') {
      const aLive = isGameOngoing(a) ? 0 : 1;
      const bLive = isGameOngoing(b) ? 0 : 1;
      return aLive - bLive;
    }
    if (sortBy === 'elo-desc') {
      return getGameSortElo(b) - getGameSortElo(a);
    }
    return 0;
  });
}

export async function fetchActiveBroadcasts(options?: {
  baseUrl?: string;
  count?: number;
  includeTop?: boolean;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; tournaments: BroadcastTournamentSummary[]; error?: string }> {
  const doFetch = options?.fetchFn ?? fetch;
  try {
    const url = buildBroadcastListUrl(options?.baseUrl, options?.count ?? 100);
    const res = await doFetch(url, {
      headers: { Accept: 'application/x-ndjson' },
      signal: options?.signal,
    });
    if (!res.ok) {
      return { ok: false, tournaments: [], error: `Broadcast API returned HTTP ${res.status}.` };
    }
    const text = await res.text();
    const primaryTours = parseBroadcastNdjson(text);

    let topTours: BroadcastTournamentSummary[] = [];
    if (options?.includeTop !== false && !options?.signal?.aborted) {
      try {
        const topUrl = buildBroadcastTopUrl(options?.baseUrl, 1);
        const topRes = await doFetch(topUrl, {
          headers: { Accept: 'application/json' },
          signal: options?.signal,
        });
        if (topRes.ok) {
          const topJson = (await topRes.json()) as unknown;
          topTours = parseBroadcastTopJson(topJson);
        }
      } catch {
        // Best-effort enrichment only; never mask or fail primary broadcast list
      }
    }

    const merged = orderLiveFirst(deduplicateTournaments([...primaryTours, ...topTours]));
    return { ok: true, tournaments: merged };
  } catch (err) {
    return {
      ok: false,
      tournaments: [],
      error: err instanceof Error ? err.message : 'Unable to reach Broadcast API.',
    };
  }
}

export async function searchBroadcasts(options: {
  query: string;
  baseUrl?: string;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; tournaments: BroadcastTournamentSummary[]; error?: string }> {
  const trimmed = options.query.trim();
  if (!trimmed) {
    return { ok: true, tournaments: [] };
  }
  const doFetch = options.fetchFn ?? fetch;
  try {
    const url = buildBroadcastSearchUrl(options.baseUrl, trimmed);
    const res = await doFetch(url, {
      headers: { Accept: 'application/x-ndjson, application/json' },
      signal: options.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        tournaments: [],
        error: `Broadcast search returned HTTP ${res.status}.`,
      };
    }
    const text = await res.text();
    const trimmedText = text.trim();
    if (!trimmedText) {
      return { ok: true, tournaments: [] };
    }

    let parsed: BroadcastTournamentSummary[] = [];
    if (trimmedText.startsWith('[')) {
      const json = JSON.parse(trimmedText) as unknown;
      parsed = parseBroadcastTopJson(json);
    } else {
      try {
        const singleJson = JSON.parse(trimmedText) as unknown;
        parsed = parseBroadcastTopJson(singleJson);
      } catch {
        const ndjsonTours = parseBroadcastNdjson(trimmedText);
        if (ndjsonTours.length > 0) {
          parsed = ndjsonTours;
        } else {
          const nonEmptyLines = trimmedText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
          for (const line of nonEmptyLines) {
            JSON.parse(line);
          }
          parsed = [];
        }
      }
    }

    return { ok: true, tournaments: orderLiveFirst(deduplicateTournaments(parsed)) };
  } catch (err) {
    return {
      ok: false,
      tournaments: [],
      error: err instanceof Error ? err.message : 'Unable to search Broadcast API.',
    };
  }
}

export async function fetchBroadcastRoundGames(
  roundId: string,
  options?: {
    baseUrl?: string;
    signal?: AbortSignal;
    fetchFn?: typeof fetch;
  }
): Promise<{ ok: boolean; games: BroadcastBoardGame[]; error?: string }> {
  const doFetch = options?.fetchFn ?? fetch;
  try {
    const url = buildBroadcastRoundPgnUrl(options?.baseUrl, roundId);
    const res = await doFetch(url, {
      headers: { Accept: 'application/x-chess-pgn' },
      signal: options?.signal,
    });
    if (!res.ok) {
      return { ok: false, games: [], error: `Round PGN returned HTTP ${res.status}.` };
    }
    const text = await res.text();
    return { ok: true, games: splitBroadcastRoundPgn(text) };
  } catch (err) {
    return {
      ok: false,
      games: [],
      error: err instanceof Error ? err.message : 'Unable to load broadcast round.',
    };
  }
}

function escapePgnTagValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ').trim();
}

function normalizeStreamResult(rawResult: unknown, rawStatus?: unknown): string {
  const r = typeof rawResult === 'string' ? rawResult.trim() : '';
  if (r === '1-0' || r === '0-1' || r === '1/2-1/2' || r === '*') return r;
  if (r === '½-½') return '1/2-1/2';
  const st = typeof rawStatus === 'string' ? rawStatus.trim().toLowerCase() : '';
  if (st === '1-0' || st === 'white') return '1-0';
  if (st === '0-1' || st === 'black') return '0-1';
  if (st === '1/2-1/2' || st === '½-½' || st === 'draw') return '1/2-1/2';
  return '*';
}

function formatMovesFromUciList(uciTokens: string[], startFen: string): string {
  let curFen = startFen;
  const parts: string[] = [];
  for (const tok of uciTokens) {
    const played = playUciOnFen(curFen, tok);
    if (!played) break;
    if (played.turnBefore === 'w') {
      parts.push(`${played.moveNumber}. ${played.san}`);
    } else if (parts.length === 0) {
      parts.push(`${played.moveNumber}... ${played.san}`);
    } else {
      parts.push(played.san);
    }
    curFen = played.fen;
  }
  return parts.join(' ');
}

function buildSynthesizedPgn(params: {
  event?: string;
  site?: string;
  round?: string;
  white: string;
  black: string;
  whiteElo?: string;
  blackElo?: string;
  eco?: string;
  opening?: string;
  result: string;
  fen?: string;
  movesText: string;
}): string {
  const tags: string[] = [
    `[Event "${escapePgnTagValue(params.event || 'Live Broadcast')}"]`,
    `[Site "${escapePgnTagValue(params.site || '?')}"]`,
    `[Round "${escapePgnTagValue(params.round || '?')}"]`,
    `[White "${escapePgnTagValue(params.white)}"]`,
    `[Black "${escapePgnTagValue(params.black)}"]`,
  ];
  if (params.whiteElo) tags.push(`[WhiteElo "${escapePgnTagValue(params.whiteElo)}"]`);
  if (params.blackElo) tags.push(`[BlackElo "${escapePgnTagValue(params.blackElo)}"]`);
  if (params.eco) tags.push(`[ECO "${escapePgnTagValue(params.eco)}"]`);
  if (params.opening) tags.push(`[Opening "${escapePgnTagValue(params.opening)}"]`);
  if (params.fen && normalizeEpd(params.fen) !== normalizeEpd(INITIAL_FEN)) {
    tags.push('[SetUp "1"]');
    tags.push(`[FEN "${escapePgnTagValue(params.fen)}"]`);
  }
  tags.push(`[Result "${escapePgnTagValue(params.result)}"]`);

  const trimmedMoves = params.movesText.trim();
  const hasResultSuffix =
    trimmedMoves.endsWith('1-0') ||
    trimmedMoves.endsWith('0-1') ||
    trimmedMoves.endsWith('1/2-1/2') ||
    trimmedMoves.endsWith('*');
  const body = trimmedMoves
    ? hasResultSuffix
      ? trimmedMoves
      : `${trimmedMoves} ${params.result}`
    : params.result;
  return `${tags.join('\n')}\n\n${body}`;
}

interface StreamPlayerLike {
  name?: unknown;
  rating?: unknown;
}

interface StreamGameLike {
  id?: unknown;
  pgn?: unknown;
  moves?: unknown;
  uci?: unknown;
  san?: unknown;
  fen?: unknown;
  initialFen?: unknown;
  status?: unknown;
  result?: unknown;
  site?: unknown;
  url?: unknown;
  round?: unknown;
  event?: unknown;
  eco?: unknown;
  opening?: unknown;
  white?: unknown;
  black?: unknown;
  whiteElo?: unknown;
  blackElo?: unknown;
  players?: unknown;
}

function normalizeStreamGameObject(raw: unknown, boardIndex: number): BroadcastBoardGame | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as StreamGameLike;
  const explicitId =
    typeof obj.id === 'string' && obj.id.trim()
      ? obj.id.trim()
      : typeof obj.id === 'number' && Number.isFinite(obj.id)
        ? String(obj.id)
        : '';

  const playersArr = Array.isArray(obj.players) ? (obj.players as StreamPlayerLike[]) : [];
  const p0 = playersArr[0] && typeof playersArr[0] === 'object' ? playersArr[0] : undefined;
  const p1 = playersArr[1] && typeof playersArr[1] === 'object' ? playersArr[1] : undefined;

  const whiteObj = obj.white && typeof obj.white === 'object' ? (obj.white as StreamPlayerLike) : undefined;
  const blackObj = obj.black && typeof obj.black === 'object' ? (obj.black as StreamPlayerLike) : undefined;

  const whiteName =
    (typeof p0?.name === 'string' && p0.name.trim()) ||
    (typeof whiteObj?.name === 'string' && whiteObj.name.trim()) ||
    (typeof obj.white === 'string' && obj.white.trim()) ||
    'White';
  const blackName =
    (typeof p1?.name === 'string' && p1.name.trim()) ||
    (typeof blackObj?.name === 'string' && blackObj.name.trim()) ||
    (typeof obj.black === 'string' && obj.black.trim()) ||
    'Black';

  const extractElo = (val: unknown): string | undefined => {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) return String(Math.round(val));
    if (typeof val === 'string' && val.trim()) return val.trim();
    return undefined;
  };

  const whiteElo = extractElo(p0?.rating) ?? extractElo(whiteObj?.rating) ?? extractElo(obj.whiteElo);
  const blackElo = extractElo(p1?.rating) ?? extractElo(blackObj?.rating) ?? extractElo(obj.blackElo);

  const site =
    (typeof obj.site === 'string' && obj.site.trim()) ||
    (typeof obj.url === 'string' && obj.url.trim()) ||
    undefined;
  const eco = typeof obj.eco === 'string' && obj.eco.trim() ? obj.eco.trim() : undefined;
  const openingObj =
    obj.opening && typeof obj.opening === 'object'
      ? (obj.opening as { name?: unknown; eco?: unknown })
      : undefined;
  const opening =
    (typeof obj.opening === 'string' && obj.opening.trim()) ||
    (typeof openingObj?.name === 'string' && openingObj.name.trim()) ||
    eco;
  const resolvedEco =
    eco ?? (typeof openingObj?.eco === 'string' && openingObj.eco.trim() ? openingObj.eco.trim() : undefined);

  const result = normalizeStreamResult(obj.result, obj.status);

  if (typeof obj.pgn === 'string' && obj.pgn.trim()) {
    const parsedFromPgn = splitBroadcastRoundPgn(obj.pgn);
    if (parsedFromPgn.length > 0) {
      const first = parsedFromPgn[0];
      return {
        ...first,
        id: explicitId || first.id,
        site: site ?? first.site,
        eco: resolvedEco ?? first.eco,
        opening: opening ?? first.opening,
      };
    }
    const synthFromRawPgn = buildSynthesizedPgn({
      event: typeof obj.event === 'string' ? obj.event : undefined,
      site,
      round: typeof obj.round === 'string' ? obj.round : undefined,
      white: whiteName,
      black: blackName,
      whiteElo,
      blackElo,
      eco: resolvedEco,
      opening,
      result,
      fen: typeof obj.initialFen === 'string' ? obj.initialFen : undefined,
      movesText: obj.pgn,
    });
    return {
      id: explicitId || (site ? `${site}-${boardIndex}` : `board-${boardIndex}`),
      white: whiteName,
      black: blackName,
      whiteElo,
      blackElo,
      result,
      site,
      opening,
      eco: resolvedEco,
      pgn: synthFromRawPgn,
    };
  }

  const hasMoveOrPlayerPayload =
    playersArr.length > 0 ||
    obj.moves !== undefined ||
    obj.uci !== undefined ||
    obj.san !== undefined ||
    obj.white !== undefined ||
    obj.black !== undefined;

  if (!hasMoveOrPlayerPayload) return null;

  const startFen =
    typeof obj.initialFen === 'string' && obj.initialFen.trim()
      ? obj.initialFen.trim()
      : INITIAL_FEN;

  const rawUciTokens = Array.isArray(obj.uci)
    ? obj.uci.map((x) => String(x).trim()).filter(Boolean)
    : typeof obj.uci === 'string' && obj.uci.trim()
      ? obj.uci.trim().split(/\s+/).filter(Boolean)
      : null;

  const rawSanText = Array.isArray(obj.san)
    ? obj.san.map((x) => String(x).trim()).filter(Boolean).join(' ')
    : typeof obj.san === 'string' && obj.san.trim()
      ? obj.san.trim()
      : '';

  const rawMovesText = Array.isArray(obj.moves)
    ? obj.moves.map((x) => String(x).trim()).filter(Boolean).join(' ')
    : typeof obj.moves === 'string' && obj.moves.trim()
      ? obj.moves.trim()
      : '';

  let movesText = '';
  if (rawUciTokens && rawUciTokens.length > 0) {
    movesText = formatMovesFromUciList(rawUciTokens, startFen);
  } else if (rawSanText) {
    movesText = rawSanText;
  } else if (rawMovesText) {
    const tokens = rawMovesText.split(/\s+/).filter(Boolean);
    const looksLikeUci =
      tokens.length > 0 && tokens.every((t) => /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(t));
    movesText = looksLikeUci ? formatMovesFromUciList(tokens, startFen) : rawMovesText;
  }

  const fenHeader =
    typeof obj.initialFen === 'string' && obj.initialFen.trim()
      ? obj.initialFen.trim()
      : !movesText && typeof obj.fen === 'string' && obj.fen.trim()
        ? obj.fen.trim()
        : undefined;

  const pgn = buildSynthesizedPgn({
    event: typeof obj.event === 'string' ? obj.event : undefined,
    site,
    round: typeof obj.round === 'string' ? obj.round : undefined,
    white: whiteName,
    black: blackName,
    whiteElo,
    blackElo,
    eco: resolvedEco,
    opening,
    result,
    fen: fenHeader,
    movesText,
  });

  return {
    id: explicitId || (site ? `${site}-${boardIndex}` : `board-${boardIndex}`),
    white: whiteName,
    black: blackName,
    whiteElo,
    blackElo,
    result,
    site,
    opening,
    eco: resolvedEco,
    pgn,
  };
}

export function parseBroadcastRoundStreamLine(line: string): BroadcastBoardGame[] {
  const trimmed = line.trim();
  if (!trimmed) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed) as unknown;
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object') return [];

  const obj = parsed as { games?: unknown; pgn?: unknown; id?: unknown };
  if (Array.isArray(obj.games)) {
    const out: BroadcastBoardGame[] = [];
    for (let i = 0; i < obj.games.length; i++) {
      const g = normalizeStreamGameObject(obj.games[i], i);
      if (g) out.push(g);
    }
    return out;
  }

  if (typeof obj.pgn === 'string' && obj.pgn.trim()) {
    const split = splitBroadcastRoundPgn(obj.pgn);
    if (split.length > 1) {
      const baseId =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : typeof obj.id === 'number' && Number.isFinite(obj.id)
            ? String(obj.id)
            : '';
      return split.map((g, idx) => ({
        ...g,
        id: baseId ? `${baseId}-${idx}` : g.id,
      }));
    }
  }

  const single = normalizeStreamGameObject(parsed, 0);
  return single ? [single] : [];
}

function isPlaceholderPlayerName(name?: string): boolean {
  const t = (name ?? '').trim().toLowerCase();
  return !t || t === '?' || t === 'white' || t === 'black';
}

function areBroadcastPlayersCompatible(a: BroadcastBoardGame, b: BroadcastBoardGame): boolean {
  if (
    !isPlaceholderPlayerName(a.white) &&
    !isPlaceholderPlayerName(b.white) &&
    a.white.trim().toLowerCase() !== b.white.trim().toLowerCase()
  ) {
    return false;
  }
  if (
    !isPlaceholderPlayerName(a.black) &&
    !isPlaceholderPlayerName(b.black) &&
    a.black.trim().toLowerCase() !== b.black.trim().toLowerCase()
  ) {
    return false;
  }
  return true;
}

function isSyntheticSplitId(game: BroadcastBoardGame): boolean {
  if (!game.id) return false;
  if (/^board-\d+(?:-\d+)?$/i.test(game.id)) return true;
  if (game.site && game.id.startsWith(`${game.site}-`)) {
    const suffix = game.id.slice(game.site.length + 1);
    if (/^\d+(?:-\d+)?$/.test(suffix)) return true;
  }
  return false;
}

function getUniqueHttpSites(list: BroadcastBoardGame[]): Set<string> {
  const counts = new Map<string, number>();
  for (const g of list) {
    const site = g.site?.trim().toLowerCase() ?? '';
    if (!/^https?:\/\//.test(site)) continue;
    counts.set(site, (counts.get(site) ?? 0) + 1);
  }
  const unique = new Set<string>();
  for (const [site, count] of counts.entries()) {
    if (count === 1) unique.add(site);
  }
  return unique;
}

function makeBoardFallbackKey(game: BroadcastBoardGame, boardIndex: number): string {
  const round = (getPgnTag(game.pgn, 'Round') ?? '').trim().toLowerCase();
  return `${game.white.trim().toLowerCase()}|${game.black.trim().toLowerCase()}|${round}|${boardIndex}`;
}

function makePlayerRoundKey(game: BroadcastBoardGame): string {
  const round = (getPgnTag(game.pgn, 'Round') ?? '').trim().toLowerCase();
  return `${game.white.trim().toLowerCase()}|${game.black.trim().toLowerCase()}|${round}`;
}

export function mergeBroadcastGamesSnapshot(
  prev: BroadcastBoardGame[],
  incoming: BroadcastBoardGame[]
): BroadcastBoardGame[] {
  if (prev.length === 0) return [...incoming];
  if (incoming.length === 0) return [...prev];

  const uniquePrevSites = getUniqueHttpSites(prev);
  const uniqueIncSites = getUniqueHttpSites(incoming);
  const result = [...prev];
  const matchedPrevIndices = new Set<number>();
  const usedIds = new Set<string>(prev.map((g) => g.id).filter(Boolean));

  for (let incIdx = 0; incIdx < incoming.length; incIdx++) {
    const inc = incoming[incIdx];
    let matchIdx = -1;

    if (inc.id) {
      const synthetic = isSyntheticSplitId(inc);
      matchIdx = result.findIndex(
        (p, idx) =>
          !matchedPrevIndices.has(idx) &&
          p.id === inc.id &&
          (!synthetic || areBroadcastPlayersCompatible(p, inc))
      );
    }

    if (matchIdx === -1 && inc.site) {
      const incSite = inc.site.trim().toLowerCase();
      if (uniquePrevSites.has(incSite) && uniqueIncSites.has(incSite)) {
        matchIdx = result.findIndex(
          (p, idx) =>
            !matchedPrevIndices.has(idx) &&
            (p.site?.trim().toLowerCase() ?? '') === incSite &&
            areBroadcastPlayersCompatible(p, inc)
        );
      }
    }

    if (matchIdx === -1) {
      const incKey = makeBoardFallbackKey(inc, incIdx);
      matchIdx = result.findIndex(
        (p, idx) => !matchedPrevIndices.has(idx) && makeBoardFallbackKey(p, idx) === incKey
      );
    }

    if (
      matchIdx === -1 &&
      incoming.length === 1 &&
      !isPlaceholderPlayerName(inc.white) &&
      !isPlaceholderPlayerName(inc.black)
    ) {
      const prKey = makePlayerRoundKey(inc);
      matchIdx = result.findIndex(
        (p, idx) => !matchedPrevIndices.has(idx) && makePlayerRoundKey(p) === prKey
      );
    }

    if (matchIdx !== -1) {
      matchedPrevIndices.add(matchIdx);
      const existing = result[matchIdx];
      result[matchIdx] = {
        ...existing,
        ...inc,
        id: isSyntheticSplitId(inc) && existing.id ? existing.id : inc.id || existing.id,
      };
    } else {
      let nextId = inc.id;
      if (!nextId || usedIds.has(nextId)) {
        let suffix = result.length;
        const base = nextId ? nextId.replace(/-\d+$/, '') : 'board';
        while (usedIds.has(`${base}-${suffix}`)) {
          suffix += 1;
        }
        nextId = `${base}-${suffix}`;
      }
      usedIds.add(nextId);
      result.push({
        ...inc,
        id: nextId,
      });
    }
  }

  return result;
}

export interface StreamBroadcastRoundOptions {
  baseUrl?: string;
  streamFormat?: 'ndjson' | 'pgn-stream';
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
  onGames: (
    games: BroadcastBoardGame[],
    source: 'ndjson' | 'pgn-stream' | 'pgn-fallback'
  ) => void;
  onError?: (err: string) => void;
}

export async function streamBroadcastRound(
  roundId: string,
  options: StreamBroadcastRoundOptions
): Promise<{ ok: boolean; mode: 'ndjson' | 'pgn-stream' | 'pgn-fallback'; error?: string }> {
  const doFetch = options.fetchFn ?? fetch;
  const streamFormat = options.streamFormat;
  const url =
    streamFormat === 'ndjson'
      ? buildBroadcastRoundNdjsonUrl(options.baseUrl, roundId)
      : buildBroadcastStreamRoundPgnUrl(options.baseUrl, roundId);

  const runFallback = async (
    reason?: string
  ): Promise<{ ok: boolean; mode: 'ndjson' | 'pgn-stream' | 'pgn-fallback'; error?: string }> => {
    if (options.signal?.aborted) {
      return { ok: false, mode: 'pgn-fallback', error: reason ?? 'Aborted' };
    }
    const fb = await fetchBroadcastRoundGames(roundId, {
      baseUrl: options.baseUrl,
      signal: options.signal,
      fetchFn: doFetch,
    });
    if (options.signal?.aborted) {
      return { ok: false, mode: 'pgn-fallback', error: 'Aborted' };
    }
    if (fb.ok) {
      options.onGames(fb.games, 'pgn-fallback');
      return { ok: true, mode: 'pgn-fallback' };
    }
    const errMsg = fb.error ?? reason ?? 'Broadcast stream unavailable.';
    options.onError?.(errMsg);
    return { ok: false, mode: 'pgn-fallback', error: errMsg };
  };

  try {
    const res = await doFetch(url, {
      headers: {
        Accept:
          streamFormat === 'ndjson'
            ? 'application/x-ndjson, application/json'
            : 'application/x-chess-pgn, application/x-ndjson',
      },
      signal: options.signal,
    });

    if (options.signal?.aborted) {
      return {
        ok: false,
        mode: streamFormat === 'ndjson' ? 'ndjson' : 'pgn-stream',
        error: 'Aborted',
      };
    }

    if (!res.ok || !res.body) {
      return await runFallback(`Broadcast stream returned HTTP ${res.status}.`);
    }

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    if (
      streamFormat === 'ndjson' &&
      (contentType.includes('pgn') || contentType.includes('text/html'))
    ) {
      await res.body.cancel?.().catch(() => undefined);
      return await runFallback('Expected NDJSON stream, received non-JSON content.');
    }

    let detectedMode: 'ndjson' | 'pgn-stream' | null = null;
    if (contentType.includes('ndjson') || contentType.includes('json')) {
      detectedMode = 'ndjson';
    } else if (contentType.includes('chess-pgn') && streamFormat !== 'ndjson') {
      detectedMode = 'pgn-stream';
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let snapshot: BroadcastBoardGame[] = [];
    let emitted = 0;

    const flushNdjsonLines = (isEnd: boolean) => {
      let nlIdx = buffer.indexOf('\n');
      while (nlIdx !== -1) {
        const rawLine = buffer.slice(0, nlIdx);
        buffer = buffer.slice(nlIdx + 1);
        const parsedGames = parseBroadcastRoundStreamLine(rawLine);
        if (parsedGames.length > 0 && !options.signal?.aborted) {
          snapshot = mergeBroadcastGamesSnapshot(snapshot, parsedGames);
          emitted += 1;
          options.onGames(snapshot, 'ndjson');
        }
        nlIdx = buffer.indexOf('\n');
      }
      if (isEnd && buffer.trim()) {
        const parsedGames = parseBroadcastRoundStreamLine(buffer);
        buffer = '';
        if (parsedGames.length > 0 && !options.signal?.aborted) {
          snapshot = mergeBroadcastGamesSnapshot(snapshot, parsedGames);
          emitted += 1;
          options.onGames(snapshot, 'ndjson');
        }
      }
    };

    const flushPgnBlocks = (isEnd: boolean) => {
      const boundaryRe = /\n{2,}(?=\[Event\s+")/;
      while (true) {
        const match = boundaryRe.exec(buffer);
        if (!match) break;
        const block = buffer.slice(0, match.index).trim();
        buffer = buffer.slice(match.index + match[0].length);
        if (block) {
          const parsedGames = splitBroadcastRoundPgn(block);
          if (parsedGames.length > 0 && !options.signal?.aborted) {
            snapshot = mergeBroadcastGamesSnapshot(snapshot, parsedGames);
            emitted += 1;
            options.onGames(snapshot, 'pgn-stream');
          }
        }
      }
      if (isEnd && buffer.trim()) {
        const parsedGames = splitBroadcastRoundPgn(buffer);
        buffer = '';
        if (parsedGames.length > 0 && !options.signal?.aborted) {
          snapshot = mergeBroadcastGamesSnapshot(snapshot, parsedGames);
          emitted += 1;
          options.onGames(snapshot, 'pgn-stream');
        }
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (options.signal?.aborted) {
        await reader.cancel().catch(() => undefined);
        return {
          ok: false,
          mode: detectedMode ?? (streamFormat === 'ndjson' ? 'ndjson' : 'pgn-stream'),
          error: 'Aborted',
        };
      }
      if (done) {
        buffer += decoder.decode().replace(/\r\n/g, '\n');
        break;
      }
      if (value) {
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      }

      if (detectedMode === null) {
        const trimmedStart = buffer.replace(/^\uFEFF/, '').trimStart();
        if (trimmedStart.length > 0) {
          if (trimmedStart.startsWith('{')) {
            detectedMode = 'ndjson';
          } else if (streamFormat === 'ndjson') {
            if (trimmedStart.startsWith('[')) {
              await reader.cancel().catch(() => undefined);
              return await runFallback('Non-JSON response received for NDJSON stream.');
            }
            const firstNonBlankLine = trimmedStart.split('\n')[0]?.trim() ?? '';
            if (trimmedStart.includes('\n') && !firstNonBlankLine.startsWith('{')) {
              await reader.cancel().catch(() => undefined);
              return await runFallback('Non-JSON response received for NDJSON stream.');
            }
          } else if (trimmedStart.startsWith('[Event ') || trimmedStart.startsWith('[')) {
            detectedMode = 'pgn-stream';
          }
        }
      }

      if (detectedMode === 'ndjson') {
        flushNdjsonLines(false);
      } else if (detectedMode === 'pgn-stream') {
        flushPgnBlocks(false);
      }
    }

    if (detectedMode === null && buffer.trim().length > 0) {
      const trimmedStart = buffer.trimStart();
      if (trimmedStart.startsWith('{')) {
        detectedMode = 'ndjson';
      } else if (streamFormat === 'ndjson') {
        return await runFallback('Non-JSON response received for NDJSON stream.');
      } else if (trimmedStart.includes('[Event ')) {
        detectedMode = 'pgn-stream';
      }
    }

    if (detectedMode === 'ndjson') {
      flushNdjsonLines(true);
      return { ok: true, mode: 'ndjson' };
    }
    if (detectedMode === 'pgn-stream') {
      flushPgnBlocks(true);
      return { ok: true, mode: 'pgn-stream' };
    }

    if (emitted === 0 && !options.signal?.aborted) {
      return await runFallback('Stream ended without broadcast data.');
    }

    return { ok: true, mode: streamFormat === 'ndjson' ? 'ndjson' : 'pgn-stream' };
  } catch (err) {
    if (options.signal?.aborted) {
      return {
        ok: false,
        mode: streamFormat === 'ndjson' ? 'ndjson' : 'pgn-stream',
        error: 'Aborted',
      };
    }
    return await runFallback(err instanceof Error ? err.message : 'Stream failed.');
  }
}

export function extractLatestBroadcastClocks(tree: GameTree): {
  whiteClock?: string;
  blackClock?: string;
  activeTurn: PieceColor;
} {
  const mainline = getMainlineNodes(tree);
  let whiteClock: string | undefined;
  let blackClock: string | undefined;

  for (const node of mainline) {
    if (node.id === tree.rootId) continue;
    const meta = extractPgnCommentMeta(node.comment);
    if (meta.clockText) {
      const turn: PieceColor = node.turnBefore ?? (node.ply % 2 === 1 ? 'w' : 'b');
      if (turn === 'w') whiteClock = meta.clockText;
      else blackClock = meta.clockText;
    }
  }

  const lastNode = mainline[mainline.length - 1] ?? tree.nodes[tree.rootId];
  const activeTurn: PieceColor = lastNode ? getTurnFromFen(lastNode.fen) : 'w';
  return {
    ...(whiteClock ? { whiteClock } : {}),
    ...(blackClock ? { blackClock } : {}),
    activeTurn,
  };
}

export function extractBroadcastGameLastFen(pgn: string): string | null {
  const tree = importPgnToTree(pgn);
  if (!tree) return null;
  const mainline = getMainlineNodes(tree);
  return mainline[mainline.length - 1]?.fen ?? tree.nodes[tree.rootId]?.fen ?? null;
}

let liveMergeNodeSeq = 0;
function nextLiveMergeNodeId(): string {
  liveMergeNodeSeq += 1;
  return `live_${Date.now().toString(36)}_${liveMergeNodeSeq}`;
}

function extractRawClockTag(comment: string | undefined): string | null {
  if (!comment) return null;
  const m = comment.match(/\[\s*%clk\s+([^\]]+)\]/i);
  return m ? `[%clk ${m[1].trim()}]` : null;
}

function upsertClockTagInComment(
  existingComment: string | undefined,
  incomingClockTag: string
): { changed: boolean; comment: string } {
  const cur = existingComment ?? '';
  const curTag = extractRawClockTag(cur);
  if (curTag === incomingClockTag) {
    return { changed: false, comment: cur };
  }
  if (curTag) {
    const updated = cur.replace(/\[\s*%clk\s+[^\]]+\]/i, incomingClockTag).trim();
    return { changed: updated !== cur, comment: updated };
  }
  const updated = cur.trim() ? `${incomingClockTag} ${cur.trim()}` : incomingClockTag;
  return { changed: true, comment: updated };
}

function isUniqueHttpSiteUrl(site?: string): boolean {
  return Boolean(site && /^https?:\/\//i.test(site.trim()));
}

export function mergeLiveBroadcastPgnIntoTree(
  currentTree: GameTree,
  incomingPgn: string,
  options?: {
    allowReplaceDifferentGame?: boolean;
    lastBroadcastTipNodeId?: string | null;
  }
): {
  ok: boolean;
  gameMismatch?: boolean;
  tree: GameTree;
  appendedPlies: number;
  updatedClocks: boolean;
  whiteClock?: string;
  blackClock?: string;
  followedLiveCursor: boolean;
  liveTipNodeId: string;
} {
  const fallbackTip = options?.lastBroadcastTipNodeId ?? currentTree.rootId;
  const incoming = importPgnToTree(incomingPgn);
  if (!incoming) {
    return {
      ok: false,
      tree: currentTree,
      appendedPlies: 0,
      updatedClocks: false,
      followedLiveCursor: false,
      liveTipNodeId: fallbackTip,
    };
  }

  const curRoot = currentTree.nodes[currentTree.rootId];
  const incRoot = incoming.nodes[incoming.rootId];
  const curMainline = getMainlineNodes(currentTree);
  const incMainline = getMainlineNodes(incoming);

  const sameRoot = Boolean(
    curRoot && incRoot && normalizeEpd(curRoot.fen) === normalizeEpd(incRoot.fen)
  );
  const isCurEmpty = !curRoot || curRoot.children.length === 0;

  let isSameGame = sameRoot;
  if (isSameGame && !isCurEmpty) {
    const curSite = (currentTree.headers.Site ?? '').trim();
    const incSite = (incoming.headers.Site ?? '').trim();
    const curHasHttp = isUniqueHttpSiteUrl(curSite);
    const incHasHttp = isUniqueHttpSiteUrl(incSite);
    const siteMatches = curHasHttp && incHasHttp && curSite.toLowerCase() === incSite.toLowerCase();
    const siteConflicts =
      curHasHttp && incHasHttp && curSite.toLowerCase() !== incSite.toLowerCase();

    const norm = (s?: string) => (s ?? '').trim().toLowerCase();
    const playersMatch =
      norm(currentTree.headers.White) === norm(incoming.headers.White) &&
      norm(currentTree.headers.Black) === norm(incoming.headers.Black);

    if (siteConflicts || (!siteMatches && !playersMatch)) {
      isSameGame = false;
    }

    if (isSameGame) {
      const tipId = options?.lastBroadcastTipNodeId;
      const prefixSource =
        tipId && currentTree.nodes[tipId]
          ? getPathNodes(currentTree, tipId)
          : curMainline;
      const prefixLen = Math.min(prefixSource.length, incMainline.length);
      for (let i = 1; i < prefixLen; i++) {
        const a = prefixSource[i];
        const b = incMainline[i];
        if (!a || !b || (a.uci !== b.uci && a.san !== b.san)) {
          isSameGame = false;
          break;
        }
      }
    }
  }

  if (!isSameGame) {
    if (!options?.allowReplaceDifferentGame) {
      return {
        ok: false,
        gameMismatch: true,
        tree: currentTree,
        appendedPlies: 0,
        updatedClocks: false,
        followedLiveCursor: false,
        liveTipNodeId: fallbackTip,
      };
    }
    const newTipId = incMainline[incMainline.length - 1]?.id ?? incoming.rootId;
    const replacedTree: GameTree = {
      ...incoming,
      currentNodeId: newTipId,
    };
    const clocks = extractLatestBroadcastClocks(replacedTree);
    return {
      ok: true,
      tree: replacedTree,
      appendedPlies: Math.max(0, incMainline.length - 1),
      updatedClocks: Boolean(clocks.whiteClock || clocks.blackClock),
      ...(clocks.whiteClock ? { whiteClock: clocks.whiteClock } : {}),
      ...(clocks.blackClock ? { blackClock: clocks.blackClock } : {}),
      followedLiveCursor: true,
      liveTipNodeId: newTipId,
    };
  }

  const prevMainlineTipId =
    options?.lastBroadcastTipNodeId && currentTree.nodes[options.lastBroadcastTipNodeId]
      ? options.lastBroadcastTipNodeId
      : curMainline[curMainline.length - 1]?.id ?? currentTree.rootId;

  if (curMainline.length > 1 && incMainline.length === 1) {
    const clocks = extractLatestBroadcastClocks(currentTree);
    return {
      ok: true,
      tree: currentTree,
      appendedPlies: 0,
      updatedClocks: false,
      ...(clocks.whiteClock ? { whiteClock: clocks.whiteClock } : {}),
      ...(clocks.blackClock ? { blackClock: clocks.blackClock } : {}),
      followedLiveCursor: false,
      liveTipNodeId: prevMainlineTipId,
    };
  }

  const wasAtLiveTip = currentTree.currentNodeId === prevMainlineTipId;

  const nextNodes: Record<string, MoveNode> = { ...currentTree.nodes };
  let cursorId = currentTree.rootId;
  let appendedPlies = 0;
  let updatedClocks = false;
  let structureChanged = false;

  for (let i = 1; i < incMainline.length; i++) {
    const incNode = incMainline[i];
    const curParent = nextNodes[cursorId];
    if (!curParent) break;

    const matchId = curParent.children.find((cid) => {
      const c = nextNodes[cid];
      return Boolean(c && (c.uci === incNode.uci || c.san === incNode.san));
    });

    if (matchId) {
      if (curParent.children[0] !== matchId) {
        nextNodes[cursorId] = {
          ...curParent,
          children: [matchId, ...curParent.children.filter((x) => x !== matchId)],
        };
        structureChanged = true;
      }
      const incClk = extractRawClockTag(incNode.comment);
      if (incClk) {
        const curChild = nextNodes[matchId];
        const clkRes = upsertClockTagInComment(curChild.comment, incClk);
        if (clkRes.changed) {
          nextNodes[matchId] = {
            ...curChild,
            comment: clkRes.comment,
          };
          updatedClocks = true;
        }
      }
      cursorId = matchId;
    } else {
      const newId = nextLiveMergeNodeId();
      const newNode: MoveNode = {
        id: newId,
        parentId: cursorId,
        fen: incNode.fen,
        ply: incNode.ply,
        san: incNode.san,
        uci: incNode.uci,
        from: incNode.from,
        to: incNode.to,
        turnBefore: incNode.turnBefore,
        moveNumber: incNode.moveNumber,
        children: [],
        nags: [...incNode.nags],
        comment: incNode.comment,
        ...(incNode.startingComment ? { startingComment: incNode.startingComment } : {}),
        ...(incNode.userArrows ? { userArrows: incNode.userArrows } : {}),
        ...(incNode.userHighlights ? { userHighlights: incNode.userHighlights } : {}),
        ...(incNode.userHighlightColors
          ? { userHighlightColors: incNode.userHighlightColors }
          : {}),
      };
      nextNodes[cursorId] = {
        ...curParent,
        children: [newId, ...curParent.children],
      };
      nextNodes[newId] = newNode;
      appendedPlies += 1;
      structureChanged = true;
      cursorId = newId;
    }
  }

  const newMainlineTipId = cursorId;
  const headerKeys: Array<keyof GameHeaders> = [
    'Result',
    'White',
    'Black',
    'WhiteElo',
    'BlackElo',
    'ECO',
    'Opening',
    'Event',
    'Round',
    'Site',
    'Date',
  ];
  const isPlaceholderHeaderValue = (key: keyof GameHeaders, val: string | undefined): boolean => {
    const trimmed = (val ?? '').trim();
    if (!trimmed) return true;
    if (trimmed === '?' || trimmed === '????.??.??') return true;
    if (key === 'Round' && trimmed === '-') return true;
    return false;
  };
  const nextHeaders: GameHeaders = { ...currentTree.headers };
  let headersChanged = false;
  for (const key of headerKeys) {
    const val = incoming.headers[key];
    if (val === undefined || val === '') continue;
    if (isPlaceholderHeaderValue(key, val) && !isPlaceholderHeaderValue(key, nextHeaders[key])) {
      continue;
    }
    if (nextHeaders[key] !== val) {
      nextHeaders[key] = val;
      headersChanged = true;
    }
  }

  const nextCurrentNodeId = wasAtLiveTip ? newMainlineTipId : currentTree.currentNodeId;
  const followedLiveCursor = wasAtLiveTip && nextCurrentNodeId !== currentTree.currentNodeId;

  if (
    appendedPlies === 0 &&
    !updatedClocks &&
    !structureChanged &&
    !headersChanged &&
    nextCurrentNodeId === currentTree.currentNodeId
  ) {
    const clocks = extractLatestBroadcastClocks(currentTree);
    return {
      ok: true,
      tree: currentTree,
      appendedPlies: 0,
      updatedClocks: false,
      ...(clocks.whiteClock ? { whiteClock: clocks.whiteClock } : {}),
      ...(clocks.blackClock ? { blackClock: clocks.blackClock } : {}),
      followedLiveCursor: false,
      liveTipNodeId: newMainlineTipId,
    };
  }

  const mergedTree: GameTree = {
    ...currentTree,
    currentNodeId: nextCurrentNodeId,
    nodes: nextNodes,
    headers: nextHeaders,
  };
  const clocks = extractLatestBroadcastClocks(mergedTree);
  return {
    ok: true,
    tree: mergedTree,
    appendedPlies,
    updatedClocks,
    ...(clocks.whiteClock ? { whiteClock: clocks.whiteClock } : {}),
    ...(clocks.blackClock ? { blackClock: clocks.blackClock } : {}),
    followedLiveCursor,
    liveTipNodeId: newMainlineTipId,
  };
}

export function parseClockToSeconds(clockText?: string): number | null {
  if (!clockText) return null;
  const trimmed = clockText.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(':');
  if (parts.length > 3) return null;

  let totalSec = 0;
  if (parts.length === 1) {
    if (!/^\d+(?:\.\d+)?$/.test(parts[0])) return null;
    totalSec = Number(parts[0]);
  } else if (parts.length === 2) {
    if (!/^\d+$/.test(parts[0]) || !/^\d+(?:\.\d+)?$/.test(parts[1])) return null;
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (secs >= 60) return null;
    totalSec = mins * 60 + secs;
  } else {
    if (!/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1]) || !/^\d+(?:\.\d+)?$/.test(parts[2])) {
      return null;
    }
    const hrs = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    if (mins >= 60 || secs >= 60) return null;
    totalSec = hrs * 3600 + mins * 60 + secs;
  }

  if (!Number.isFinite(totalSec) || totalSec < 0) return null;
  return Math.round(totalSec * 10) / 10;
}

function parsePgnEvalComment(
  comment: string | undefined
): { evalCp: number | null; evalMate: number | null; cpNumeric: number | null } {
  if (!comment) return { evalCp: null, evalMate: null, cpNumeric: null };
  const m = comment.match(/\[\s*%eval\s+([^\]]+)\]/i);
  if (!m?.[1]) return { evalCp: null, evalMate: null, cpNumeric: null };
  const token = m[1].split(',')[0].trim();
  if (!token) return { evalCp: null, evalMate: null, cpNumeric: null };

  const mateMatch = token.match(/^#([+-]?)M?(\d+)$/i) ?? token.match(/^([+-]?)M(\d+)$/i);
  if (mateMatch) {
    const sign = mateMatch[1] === '-' ? -1 : 1;
    const n = Number(mateMatch[2]);
    if (Number.isFinite(n) && n > 0) {
      const mate = sign * n;
      return { evalCp: null, evalMate: mate, cpNumeric: sign > 0 ? 1200 : -1200 };
    }
  }
  const negMateAfterHash = token.match(/^#M([+-]?\d+)$/i);
  if (negMateAfterHash) {
    const val = Number(negMateAfterHash[1]);
    if (Number.isFinite(val) && val !== 0) {
      return { evalCp: null, evalMate: val, cpNumeric: val > 0 ? 1200 : -1200 };
    }
  }

  if (/^[+-]?\d+(?:\.\d+)?$/.test(token)) {
    const pawns = Number(token);
    if (Number.isFinite(pawns)) {
      const cp = Math.round(pawns * 100);
      return { evalCp: cp, evalMate: null, cpNumeric: cp };
    }
  }

  return { evalCp: null, evalMate: null, cpNumeric: null };
}

export interface BroadcastGameLiveSnapshot {
  gameId: string;
  fen: string;
  lastMove?: { from?: string; to?: string };
  plyCount: number;
  evalCp: number | null;
  evalMate: number | null;
  whiteClock?: string;
  blackClock?: string;
  whiteClockSec: number | null;
  blackClockSec: number | null;
  isOngoing: boolean;
}

export function extractBroadcastGameSnapshot(game: BroadcastBoardGame): BroadcastGameLiveSnapshot {
  const isOngoing = isGameOngoing(game);
  const tree = game.pgn ? importPgnToTree(game.pgn) : null;
  if (!tree) {
    return {
      gameId: game.id,
      fen: INITIAL_FEN,
      plyCount: 0,
      evalCp: null,
      evalMate: null,
      whiteClockSec: null,
      blackClockSec: null,
      isOngoing,
    };
  }

  const mainline = getMainlineNodes(tree);
  const lastNode = mainline[mainline.length - 1] ?? tree.nodes[tree.rootId];
  const plyCount = Math.max(0, mainline.length - 1);
  const clocks = extractLatestBroadcastClocks(tree);

  let evalCp: number | null = null;
  let evalMate: number | null = null;
  for (let i = mainline.length - 1; i >= 0; i--) {
    const parsedEval = parsePgnEvalComment(mainline[i].comment);
    if (parsedEval.cpNumeric !== null) {
      evalCp = parsedEval.evalCp;
      evalMate = parsedEval.evalMate;
      break;
    }
  }

  return {
    gameId: game.id,
    fen: lastNode?.fen ?? INITIAL_FEN,
    ...(lastNode && lastNode.ply > 0 ? { lastMove: { from: lastNode.from, to: lastNode.to } } : {}),
    plyCount,
    evalCp,
    evalMate,
    ...(clocks.whiteClock ? { whiteClock: clocks.whiteClock } : {}),
    ...(clocks.blackClock ? { blackClock: clocks.blackClock } : {}),
    whiteClockSec: parseClockToSeconds(clocks.whiteClock),
    blackClockSec: parseClockToSeconds(clocks.blackClock),
    isOngoing,
  };
}

export interface BroadcastAlert {
  id: string;
  gameId: string;
  white: string;
  black: string;
  kind: 'eval-swing' | 'time-trouble';
  severity: 'warning' | 'critical';
  headline: string;
  detail: string;
  ply?: number;
  side?: 'w' | 'b';
  deltaCp?: number;
  deltaWinPct?: number;
  dramaScore?: number;
  clockSeconds?: number;
}

export interface BroadcastAlertThresholds {
  evalSwingCp?: number;
  criticalEvalSwingCp?: number;
  timeTroubleSec?: number;
  criticalTimeSec?: number;
  recencyWindowPlies?: number;
}

function cpToWhiteWinPercent(cp: number): number {
  const clamped = Math.max(-1200, Math.min(1200, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Composite NOC Drama score (0..100) combining empirical Win% swing, board sharpness, and clock pressure.
 */
export function computeBroadcastDramaScore(params: {
  deltaWinPct: number;
  sharpness?: number;
  clockSeconds?: number | null;
}): number {
  const safeDelta = Math.max(0, Math.min(100, Number.isFinite(params.deltaWinPct) ? params.deltaWinPct : 0));
  const safeSharpness = Math.max(10, Math.min(100, Number.isFinite(params.sharpness) ? (params.sharpness ?? 45) : 45));
  const clk =
    typeof params.clockSeconds === 'number' && Number.isFinite(params.clockSeconds) && params.clockSeconds >= 0
      ? params.clockSeconds
      : null;

  const timePressure =
    clk === null
      ? 0
      : clk <= 60
        ? 1
        : clk <= 180
          ? 0.4 + ((180 - clk) / 120) * 0.6
          : clk <= 300
            ? ((300 - clk) / 120) * 0.4
            : 0;

  const sharpnessFactor = 0.6 + 0.65 * (safeSharpness / 100);
  const clockMultiplier = 1 + 0.55 * timePressure;
  const base = safeDelta * 1.35 + timePressure * 24;
  return Math.max(0, Math.min(100, Math.round(base * sharpnessFactor * clockMultiplier)));
}

/**
 * Determines whether a past evaluation swing has auto-expired in the NOC triage feed:
 *  1) More than `recencyWindowPlies` (default 6 plies) behind the live tip, OR
 *  2) Evaluation recovered (>= 60% of the Win% swing reversed back), OR
 *  3) Evaluation stabilized cleanly (>= 3 subsequent plies with < 4.5pp fluctuation).
 */
export function hasEvalSwingAutoExpired(
  evaluatedNodes: ReadonlyArray<{ ply: number; cp: number }>,
  swingPrevCp: number,
  swingCurrCp: number,
  swingPly: number,
  lastPly: number,
  recencyWindowPlies = 6
): boolean {
  if (lastPly - swingPly >= recencyWindowPlies) {
    return true;
  }

  const wPrev = cpToWhiteWinPercent(swingPrevCp);
  const wSwing = cpToWhiteWinPercent(swingCurrCp);
  const swingDelta = wSwing - wPrev; // signed shift in White Win%
  if (Math.abs(swingDelta) < 4) return true;

  const subsequent = evaluatedNodes.filter((n) => n.ply > swingPly);
  if (subsequent.length === 0) return false;

  const latestWin = cpToWhiteWinPercent(subsequent[subsequent.length - 1].cp);
  // Recovery check: latest Win% bounced back >= 60% toward pre-swing Win%
  const recoveredFraction = (wSwing - latestWin) / swingDelta;
  if (recoveredFraction >= 0.6) {
    return true;
  }

  // Stabilization check: >= 3 subsequent plies all staying within 4.5pp of each other (drama has settled)
  if (subsequent.length >= 3) {
    const winValues = [wSwing, ...subsequent.map((s) => cpToWhiteWinPercent(s.cp))];
    const minW = Math.min(...winValues);
    const maxW = Math.max(...winValues);
    if (maxW - minW < 4.5) {
      return true;
    }
  }

  return false;
}

export function computeBroadcastAlerts(
  games: BroadcastBoardGame[],
  thresholds?: BroadcastAlertThresholds,
  lang: LanguageId = 'en'
): BroadcastAlert[] {
  const evalSwingCp = thresholds?.evalSwingCp ?? 150;
  const criticalEvalSwingCp = thresholds?.criticalEvalSwingCp ?? 300;
  const timeTroubleSec = thresholds?.timeTroubleSec ?? 180;
  const criticalTimeSec = thresholds?.criticalTimeSec ?? 60;
  const isNl = lang === 'nl';

  const alerts: BroadcastAlert[] = [];

  for (const game of games) {
    if (!game.pgn) continue;
    const tree = importPgnToTree(game.pgn);
    if (!tree) continue;

    const mainline = getMainlineNodes(tree);
    const lastPly = mainline[mainline.length - 1]?.ply ?? 0;

    // 1. Eval-swing alerts
    const evaluatedNodes: Array<{
      ply: number;
      cp: number;
      side: PieceColor;
      san: string;
      moveNumber: number;
    }> = [];
    for (const node of mainline) {
      if (node.id === tree.rootId) continue;
      const parsedEval = parsePgnEvalComment(node.comment);
      if (parsedEval.cpNumeric !== null) {
        evaluatedNodes.push({
          ply: node.ply,
          cp: parsedEval.cpNumeric,
          side: node.turnBefore ?? (node.ply % 2 === 1 ? 'w' : 'b'),
          san: node.san,
          moveNumber: node.moveNumber ?? Math.ceil(node.ply / 2),
        });
      }
    }

    const swings: Array<{
      ply: number;
      side: PieceColor;
      san: string;
      moveNumber: number;
      absDelta: number;
      prevCp: number;
      currCp: number;
    }> = [];
    for (let i = 1; i < evaluatedNodes.length; i++) {
      const prev = evaluatedNodes[i - 1];
      const curr = evaluatedNodes[i];
      const absDelta = Math.abs(curr.cp - prev.cp);
      if (absDelta >= evalSwingCp) {
        swings.push({
          ply: curr.ply,
          side: curr.side,
          san: curr.san,
          moveNumber: curr.moveNumber,
          absDelta,
          prevCp: prev.cp,
          currCp: curr.cp,
        });
      }
    }

    if (swings.length > 0) {
      const recencyWindowPlies = thresholds?.recencyWindowPlies ?? 6;
      const activeSwings = swings.filter(
        (s) =>
          !hasEvalSwingAutoExpired(
            evaluatedNodes,
            s.prevCp,
            s.currCp,
            s.ply,
            lastPly,
            recencyWindowPlies
          )
      );

      if (activeSwings.length > 0) {
        const criticalPool = activeSwings.filter((s) => s.absDelta >= criticalEvalSwingCp);
        const chosen =
          criticalPool.length > 0
            ? criticalPool[criticalPool.length - 1]
            : activeSwings.reduce(
                (best, s) => (s.absDelta >= best.absDelta ? s : best),
                activeSwings[0]
              );

        const clocks = extractLatestBroadcastClocks(tree);
        const moverClockSec = parseClockToSeconds(
          chosen.side === 'w' ? clocks.whiteClock : clocks.blackClock
        );
        const deltaWinPct = Math.abs(
          cpToWhiteWinPercent(chosen.currCp) - cpToWhiteWinPercent(chosen.prevCp)
        );
        const sharpness = Math.min(
          100,
          Math.max(
            20,
            Math.round(
              (Math.abs(chosen.currCp) <= 180 ? 58 : 38) +
                (/[+x=]/.test(chosen.san) ? 16 : 0) +
                Math.min(24, deltaWinPct * 0.5)
            )
          )
        );
        const dramaScore = computeBroadcastDramaScore({
          deltaWinPct,
          sharpness,
          clockSeconds: moverClockSec,
        });

        const severity: 'warning' | 'critical' =
          chosen.absDelta >= criticalEvalSwingCp || dramaScore >= 78 ? 'critical' : 'warning';
        const moveLabel = `${chosen.moveNumber}.${chosen.side === 'w' ? '' : '..'}${chosen.san}`;
        const deltaPawns = (chosen.absDelta / 100).toFixed(2);
        const headline = isNl
          ? `Eval-schommeling ${moveLabel} (±${deltaPawns})`
          : `Eval swing ${moveLabel} (±${deltaPawns})`;
        const detail = isNl
          ? `${game.white} – ${game.black}: schommeling van ${(chosen.prevCp / 100).toFixed(2)} naar ${(chosen.currCp / 100).toFixed(2)} (Drama ${dramaScore})`
          : `${game.white} – ${game.black}: shifted from ${(chosen.prevCp / 100).toFixed(2)} to ${(chosen.currCp / 100).toFixed(2)} (Drama ${dramaScore})`;

        alerts.push({
          id: `${game.id}:eval:${chosen.ply}`,
          gameId: game.id,
          white: game.white,
          black: game.black,
          kind: 'eval-swing',
          severity,
          headline,
          detail,
          ply: chosen.ply,
          side: chosen.side,
          deltaCp: chosen.absDelta,
          deltaWinPct: Number(deltaWinPct.toFixed(1)),
          dramaScore,
        });
      }
    }

    // 2. Time-trouble alerts (ongoing games only)
    if (isGameOngoing(game)) {
      const clocks = extractLatestBroadcastClocks(tree);
      const sides: Array<{ side: 'w' | 'b'; clockText?: string }> = [
        { side: 'w', clockText: clocks.whiteClock },
        { side: 'b', clockText: clocks.blackClock },
      ];
      for (const entry of sides) {
        const sec = parseClockToSeconds(entry.clockText);
        if (sec !== null && sec <= timeTroubleSec) {
          const severity: 'warning' | 'critical' = sec <= criticalTimeSec ? 'critical' : 'warning';
          const playerName = entry.side === 'w' ? game.white : game.black;
          const sideLabel = isNl
            ? entry.side === 'w'
              ? 'Wit'
              : 'Zwart'
            : entry.side === 'w'
              ? 'White'
              : 'Black';
          const headline = isNl
            ? `Tijdnood (${sideLabel}): ${entry.clockText}`
            : `Time trouble (${sideLabel}): ${entry.clockText}`;
          const detail = isNl
            ? `${playerName} heeft nog ${Math.round(sec)}s op de klok (${game.white} – ${game.black})`
            : `${playerName} has ${Math.round(sec)}s remaining (${game.white} – ${game.black})`;

          const lastEvalCp =
            evaluatedNodes.length > 0 ? evaluatedNodes[evaluatedNodes.length - 1].cp : 0;
          const prevEvalCp =
            evaluatedNodes.length > 1 ? evaluatedNodes[evaluatedNodes.length - 2].cp : lastEvalCp;
          const recentDeltaWin = Math.abs(
            cpToWhiteWinPercent(lastEvalCp) - cpToWhiteWinPercent(prevEvalCp)
          );
          const clockSharpness = Math.abs(lastEvalCp) <= 180 ? 55 : 35;
          const dramaScore = computeBroadcastDramaScore({
            deltaWinPct: recentDeltaWin,
            sharpness: clockSharpness,
            clockSeconds: sec,
          });

          alerts.push({
            id: `${game.id}:clk:${entry.side}`,
            gameId: game.id,
            white: game.white,
            black: game.black,
            kind: 'time-trouble',
            severity,
            headline,
            detail,
            side: entry.side,
            clockSeconds: sec,
            dramaScore,
          });
        }
      }
    }
  }

  alerts.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
    const dramaDiff = (b.dramaScore ?? 0) - (a.dramaScore ?? 0);
    if (dramaDiff !== 0) return dramaDiff;
    if (a.kind !== b.kind) return a.kind === 'eval-swing' ? -1 : 1;
    if (a.kind === 'time-trouble' && b.kind === 'time-trouble') {
      return (a.clockSeconds ?? Infinity) - (b.clockSeconds ?? Infinity);
    }
    return (b.deltaCp ?? 0) - (a.deltaCp ?? 0);
  });

  return alerts;
}

export function validateLivePgnUrl(rawUrl: string): {
  ok: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'URL is required.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
    }
    return { ok: true, normalizedUrl: parsed.toString() };
  } catch {
    return { ok: false, error: 'Invalid URL format.' };
  }
}

export function computePgnContentHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export async function fetchCustomLivePgn(
  url: string,
  options?: {
    etag?: string;
    lastModified?: string;
    prevHash?: string;
    signal?: AbortSignal;
    fetchFn?: typeof fetch;
    electronFetch?: (payload: {
      url: string;
      etag?: string;
      lastModified?: string;
    }) => Promise<BroadcastUrlFetchResult>;
  }
): Promise<{
  ok: boolean;
  notModified: boolean;
  games: BroadcastBoardGame[];
  pgnText?: string;
  etag?: string;
  lastModified?: string;
  contentHash?: string;
  error?: string;
}> {
  const valid = validateLivePgnUrl(url);
  if (!valid.ok || !valid.normalizedUrl) {
    return {
      ok: false,
      notModified: false,
      games: [],
      error: valid.error ?? 'Invalid PGN URL.',
    };
  }
  const normalizedUrl = valid.normalizedUrl;

  try {
    if (options?.electronFetch && !options?.fetchFn) {
      const ipcRes = await options.electronFetch({
        url: normalizedUrl,
        etag: options.etag,
        lastModified: options.lastModified,
      });
      if (!ipcRes.ok) {
        return {
          ok: false,
          notModified: false,
          games: [],
          error: ipcRes.error ?? 'Failed to fetch PGN URL.',
        };
      }
      if (ipcRes.notModified) {
        return {
          ok: true,
          notModified: true,
          games: [],
          etag: ipcRes.etag ?? options.etag,
          lastModified: ipcRes.lastModified ?? options.lastModified,
        };
      }
      const pgnText = (ipcRes.pgnText ?? '').replace(/^\uFEFF/, '');
      const contentHash = computePgnContentHash(pgnText);
      if (options.prevHash && contentHash === options.prevHash) {
        return {
          ok: true,
          notModified: true,
          games: [],
          pgnText,
          etag: ipcRes.etag ?? options.etag,
          lastModified: ipcRes.lastModified ?? options.lastModified,
          contentHash,
        };
      }
      return {
        ok: true,
        notModified: false,
        games: splitBroadcastRoundPgn(pgnText),
        pgnText,
        etag: ipcRes.etag,
        lastModified: ipcRes.lastModified,
        contentHash,
      };
    }

    const doFetch = options?.fetchFn ?? fetch;
    const headers: Record<string, string> = {
      Accept: 'application/x-chess-pgn, text/plain, */*',
    };
    if (options?.etag) headers['If-None-Match'] = options.etag;
    if (options?.lastModified) headers['If-Modified-Since'] = options.lastModified;

    const res = await doFetch(normalizedUrl, {
      headers,
      signal: options?.signal,
    });
    if (res.status === 304) {
      return {
        ok: true,
        notModified: true,
        games: [],
        etag: options?.etag,
        lastModified: options?.lastModified,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        notModified: false,
        games: [],
        error: `Custom PGN URL returned HTTP ${res.status}.`,
      };
    }

    const pgnText = (await res.text()).replace(/^\uFEFF/, '');
    const etag = res.headers.get('etag') ?? undefined;
    const lastModified = res.headers.get('last-modified') ?? undefined;
    const contentHash = computePgnContentHash(pgnText);
    if (options?.prevHash && contentHash === options.prevHash) {
      return {
        ok: true,
        notModified: true,
        games: [],
        pgnText,
        etag,
        lastModified,
        contentHash,
      };
    }

    return {
      ok: true,
      notModified: false,
      games: splitBroadcastRoundPgn(pgnText),
      pgnText,
      etag,
      lastModified,
      contentHash,
    };
  } catch (err) {
    return {
      ok: false,
      notModified: false,
      games: [],
      error: err instanceof Error ? err.message : 'Unable to fetch custom live PGN.',
    };
  }
}
