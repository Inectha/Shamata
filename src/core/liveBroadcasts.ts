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
