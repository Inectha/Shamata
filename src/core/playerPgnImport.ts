export type ImportPlatformId = 'lichess' | 'chesscom';
export type ImportTimeControlId = 'all' | 'bullet' | 'blitz' | 'rapid' | 'classical';

export interface PlayerPgnImportOptions {
  platform: ImportPlatformId;
  username: string;
  maxGames: number; // clamped 50..1000
  timeControl: ImportTimeControlId;
  color?: 'both' | 'white' | 'black';
  signal?: AbortSignal;
  onProgress?: (info: { loaded: number; target: number; status: string }) => void;
  fetchFn?: typeof fetch;
  lichessBaseUrl?: string;
  chessComBaseUrl?: string;
}

export interface PlayerPgnImportResult {
  ok: boolean;
  platform: ImportPlatformId;
  username: string;
  gameCount: number;
  pgnText: string;
  error?: string;
  rateLimited?: boolean;
}

export const DEFAULT_LICHESS_IMPORT_BASE = 'https://lichess.org';
export const DEFAULT_CHESSCOM_IMPORT_BASE = 'https://api.chess.com';

export function sanitizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, '').replace(/[^a-zA-Z0-9_-]/g, '');
}

export function buildLichessUserGamesUrl(
  baseUrl: string,
  username: string,
  maxGames: number,
  timeControl: ImportTimeControlId,
  color: 'both' | 'white' | 'black' = 'both'
): string {
  const safeUser = encodeURIComponent(sanitizeUsername(username));
  const clamped = Math.max(50, Math.min(1000, Math.round(maxGames)));
  const params = new URLSearchParams({
    max: String(clamped),
    pgnInJson: 'false',
    clocks: 'true',
    evals: 'false',
    opening: 'true',
  });
  if (timeControl !== 'all') {
    params.set('perfType', timeControl);
  }
  if (color === 'white' || color === 'black') {
    params.set('color', color);
  }
  return `${baseUrl.replace(/\/+$/, '')}/api/games/user/${safeUser}?${params.toString()}`;
}

export function buildChessComArchivesUrl(baseUrl: string, username: string): string {
  const safeUser = encodeURIComponent(sanitizeUsername(username).toLowerCase());
  return `${baseUrl.replace(/\/+$/, '')}/pub/player/${safeUser}/games/archives`;
}

export function countPgnGames(pgnText: string): number {
  if (!pgnText || !pgnText.trim()) return 0;
  const matches = pgnText.match(/\[Event\s+"[^"]*"\]/g);
  return matches ? matches.length : 0;
}

export function computeBackoffDelayMs(attempt: number, baseMs = 1000, maxMs = 30000): number {
  const exp = Math.min(attempt, 6);
  return Math.min(maxMs, Math.round(baseMs * Math.pow(2, exp)));
}

export async function importPlayerGamesPgn(
  opts: PlayerPgnImportOptions
): Promise<PlayerPgnImportResult> {
  const username = sanitizeUsername(opts.username);
  if (!username) {
    return {
      ok: false,
      platform: opts.platform,
      username: '',
      gameCount: 0,
      pgnText: '',
      error: 'Please enter a valid username.',
    };
  }

  const maxGames = Math.max(50, Math.min(1000, Math.round(opts.maxGames || 200)));
  const doFetch = opts.fetchFn ?? fetch;

  try {
    if (opts.platform === 'lichess') {
      const base = opts.lichessBaseUrl ?? DEFAULT_LICHESS_IMPORT_BASE;
      const url = buildLichessUserGamesUrl(
        base,
        username,
        maxGames,
        opts.timeControl,
        opts.color ?? 'both'
      );
      opts.onProgress?.({ loaded: 0, target: maxGames, status: `Fetching ${username} on Lichess...` });

      const res = await doFetch(url, {
        headers: { Accept: 'application/x-chess-pgn' },
        signal: opts.signal,
      });

      if (res.status === 429) {
        return {
          ok: false,
          platform: 'lichess',
          username,
          gameCount: 0,
          pgnText: '',
          rateLimited: true,
          error: 'Lichess rate limit reached (HTTP 429). Please retry shortly.',
        };
      }
      if (!res.ok) {
        return {
          ok: false,
          platform: 'lichess',
          username,
          gameCount: 0,
          pgnText: '',
          error: `Lichess returned HTTP ${res.status}.`,
        };
      }

      const pgnText = (await res.text()).trim();
      const gameCount = countPgnGames(pgnText);
      opts.onProgress?.({ loaded: gameCount, target: maxGames, status: `Loaded ${gameCount} games.` });
      return {
        ok: gameCount > 0,
        platform: 'lichess',
        username,
        gameCount,
        pgnText,
        error: gameCount === 0 ? 'No games matched the selected filters.' : undefined,
      };
    }

    // Chess.com archives pagination (newest archive first)
    const base = opts.chessComBaseUrl ?? DEFAULT_CHESSCOM_IMPORT_BASE;
    const archUrl = buildChessComArchivesUrl(base, username);
    const archRes = await doFetch(archUrl, {
      headers: { Accept: 'application/json' },
      signal: opts.signal,
    });
    if (archRes.status === 429) {
      return {
        ok: false,
        platform: 'chesscom',
        username,
        gameCount: 0,
        pgnText: '',
        rateLimited: true,
        error: 'Chess.com rate limit reached (HTTP 429). Please retry shortly.',
      };
    }
    if (!archRes.ok) {
      return {
        ok: false,
        platform: 'chesscom',
        username,
        gameCount: 0,
        pgnText: '',
        error: `Chess.com returned HTTP ${archRes.status}.`,
      };
    }

    const archJson = (await archRes.json()) as { archives?: string[] };
    const archives = Array.isArray(archJson.archives) ? [...archJson.archives].reverse() : [];
    const collectedPgns: string[] = [];

    for (const monthUrl of archives) {
      if (collectedPgns.length >= maxGames) break;
      if (opts.signal?.aborted) break;

      const mRes = await doFetch(monthUrl, {
        headers: { Accept: 'application/json' },
        signal: opts.signal,
      });
      if (mRes.status === 429) {
        return {
          ok: collectedPgns.length > 0,
          platform: 'chesscom',
          username,
          gameCount: collectedPgns.length,
          pgnText: collectedPgns.join('\n\n'),
          rateLimited: true,
          error: 'Chess.com rate limit reached (HTTP 429) — partial import returned.',
        };
      }
      if (!mRes.ok) continue;

      const mJson = (await mRes.json()) as {
        games?: Array<{
          pgn?: string;
          time_class?: string;
          white?: { username?: string };
          black?: { username?: string };
        }>;
      };
      const games = Array.isArray(mJson.games) ? [...mJson.games].reverse() : [];

      for (const g of games) {
        if (collectedPgns.length >= maxGames) break;
        if (!g.pgn || !g.pgn.trim()) continue;
        if (opts.timeControl !== 'all') {
          const tc = (g.time_class ?? '').toLowerCase();
          if (opts.timeControl === 'classical') {
            if (tc !== 'daily' && tc !== 'classical') continue;
          } else if (tc !== opts.timeControl) {
            continue;
          }
        }
        if (opts.color === 'white') {
          if ((g.white?.username ?? '').toLowerCase() !== username.toLowerCase()) continue;
        } else if (opts.color === 'black') {
          if ((g.black?.username ?? '').toLowerCase() !== username.toLowerCase()) continue;
        }
        collectedPgns.push(g.pgn.trim());
      }

      opts.onProgress?.({
        loaded: collectedPgns.length,
        target: maxGames,
        status: `Loaded ${collectedPgns.length} / ${maxGames} games...`,
      });
    }

    return {
      ok: collectedPgns.length > 0,
      platform: 'chesscom',
      username,
      gameCount: collectedPgns.length,
      pgnText: collectedPgns.join('\n\n'),
      error: collectedPgns.length === 0 ? 'No games matched the selected filters.' : undefined,
    };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      platform: opts.platform,
      username,
      gameCount: 0,
      pgnText: '',
      error: aborted
        ? 'Import canceled.'
        : err instanceof Error
          ? err.message
          : 'Network error while importing games.',
    };
  }
}
