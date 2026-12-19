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
  pgn: string;
}

export function buildBroadcastListUrl(baseUrl = DEFAULT_BROADCAST_BASE_URL, count = 12): string {
  const safeCount = Math.max(1, Math.min(40, Math.round(count)));
  return `${baseUrl.replace(/\/+$/, '')}/api/broadcast?nb=${safeCount}`;
}

export function buildBroadcastRoundPgnUrl(
  baseUrl = DEFAULT_BROADCAST_BASE_URL,
  roundId: string
): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/broadcast/round/${encodeURIComponent(roundId)}.pgn`;
}

export function parseBroadcastNdjson(ndjson: string): BroadcastTournamentSummary[] {
  const list: BroadcastTournamentSummary[] = [];
  const lines = ndjson.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const obj = JSON.parse(line) as {
        tour?: { id?: string; name?: string; description?: string };
        rounds?: Array<{
          id?: string;
          name?: string;
          ongoing?: boolean;
          finished?: boolean;
          startsAt?: number;
          url?: string;
        }>;
      };
      if (!obj.tour?.id || !obj.tour?.name) continue;
      const rounds: BroadcastRoundSummary[] = (obj.rounds ?? [])
        .filter((r): r is { id: string; name: string; ongoing?: boolean; finished?: boolean; startsAt?: number; url?: string } =>
          Boolean(r.id && r.name)
        )
        .map((r) => ({
          id: r.id,
          name: r.name,
          ongoing: Boolean(r.ongoing),
          finished: Boolean(r.finished),
          startsAt: r.startsAt,
          url: r.url,
        }));
      list.push({
        id: obj.tour.id,
        name: obj.tour.name,
        description: obj.tour.description,
        rounds,
      });
    } catch {
      // skip malformed NDJSON line
    }
  }
  return list;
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
    games.push({
      id: site ? `${site}-${i}` : `board-${i}`,
      white,
      black,
      whiteElo: getPgnTag(pgn, 'WhiteElo'),
      blackElo: getPgnTag(pgn, 'BlackElo'),
      result: getPgnTag(pgn, 'Result') ?? '*',
      site,
      opening: getPgnTag(pgn, 'Opening') ?? getPgnTag(pgn, 'ECO'),
      pgn,
    });
  }
  return games;
}

export async function fetchActiveBroadcasts(options?: {
  baseUrl?: string;
  count?: number;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; tournaments: BroadcastTournamentSummary[]; error?: string }> {
  const doFetch = options?.fetchFn ?? fetch;
  try {
    const url = buildBroadcastListUrl(options?.baseUrl, options?.count ?? 12);
    const res = await doFetch(url, {
      headers: { Accept: 'application/x-ndjson' },
      signal: options?.signal,
    });
    if (!res.ok) {
      return { ok: false, tournaments: [], error: `Broadcast API returned HTTP ${res.status}.` };
    }
    const text = await res.text();
    return { ok: true, tournaments: parseBroadcastNdjson(text) };
  } catch (err) {
    return {
      ok: false,
      tournaments: [],
      error: err instanceof Error ? err.message : 'Unable to reach Broadcast API.',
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
