export type ImportPlatformId = 'lichess' | 'chesscom';
export type ImportTimeControlId = 'all' | 'bullet' | 'blitz' | 'rapid' | 'classical';

export const MIN_ONLINE_IMPORT_GAMES = 20;
export const MAX_ONLINE_IMPORT_GAMES = 1000;

export interface PlayerPgnImportOptions {
  platform: ImportPlatformId;
  username: string;
  maxGames: number; // clamped 20..1000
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
  statusCode?: number;
  retryAfterSec?: number;
  skippedCount?: number;
  canceled?: boolean;
}

export const DEFAULT_LICHESS_IMPORT_BASE = 'https://lichess.org';
export const DEFAULT_CHESSCOM_IMPORT_BASE = 'https://api.chess.com';

export function sanitizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, '').replace(/[^a-zA-Z0-9_-]/g, '');
}

export function formatOnlineSourceName(platform: ImportPlatformId, username: string): string {
  const safe = sanitizeUsername(username);
  return platform === 'lichess' ? `Lichess — ${safe}` : `Chess.com — ${safe}`;
}

export function makeOnlineSourceId(platform: ImportPlatformId, username: string): string {
  return `online_${platform}_${sanitizeUsername(username).toLowerCase()}`;
}

function parseRetryAfterSec(res: Response): number {
  const raw = res.headers?.get?.('retry-after');
  const parsed = raw ? Number(raw.trim()) : NaN;
  if (Number.isFinite(parsed) && parsed > 0) {
    return Math.max(5, Math.min(300, Math.round(parsed)));
  }
  return 60;
}

function splitPgnGames(pgnText: string): string[] {
  const cleaned = pgnText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  const parts = cleaned.split(/\n(?=\[Event\s+")/);
  return parts.map((p) => p.trim()).filter(Boolean);
}

function getHeaderValue(gamePgn: string, tag: string): string | null {
  const re = new RegExp(`^\\[${tag}\\s+"([^"]*)"\\]`, 'im');
  const m = gamePgn.match(re);
  return m ? m[1] : null;
}

function hasAnyMove(gamePgn: string): boolean {
  const withoutHeaders = gamePgn
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('['))
    .join(' ');
  const withoutComments = withoutHeaders.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  const withoutResults = withoutComments
    .replace(/\b(?:1-0|0-1|1\/2-1\/2)\b/g, ' ')
    .replace(/\*/g, ' ')
    .replace(/\b\d+\.+\s*/g, ' ')
    .trim();
  return withoutResults.length > 0;
}

export function filterStandardCompletedGames(pgnText: string): {
  pgnText: string;
  keptCount: number;
  skippedCount: number;
} {
  const games = splitPgnGames(pgnText);
  if (games.length === 0) {
    return { pgnText: '', keptCount: 0, skippedCount: 0 };
  }
  const kept: string[] = [];
  let skippedCount = 0;

  for (const game of games) {
    const variant = getHeaderValue(game, 'Variant');
    if (variant && variant.trim().toLowerCase() !== 'standard') {
      skippedCount += 1;
      continue;
    }
    const termination = getHeaderValue(game, 'Termination');
    if (termination && termination.toLowerCase().includes('aborted')) {
      skippedCount += 1;
      continue;
    }
    if (!hasAnyMove(game)) {
      skippedCount += 1;
      continue;
    }
    kept.push(game);
  }

  return {
    pgnText: kept.join('\n\n'),
    keptCount: kept.length,
    skippedCount,
  };
}

export function buildLichessUserGamesUrl(
  baseUrl: string,
  username: string,
  maxGames: number,
  timeControl: ImportTimeControlId,
  color: 'both' | 'white' | 'black' = 'both'
): string {
  const safeUser = encodeURIComponent(sanitizeUsername(username));
  const clamped = Math.max(
    MIN_ONLINE_IMPORT_GAMES,
    Math.min(MAX_ONLINE_IMPORT_GAMES, Math.round(maxGames))
  );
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

  const maxGames = Math.max(
    MIN_ONLINE_IMPORT_GAMES,
    Math.min(MAX_ONLINE_IMPORT_GAMES, Math.round(opts.maxGames || 50))
  );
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
          statusCode: 429,
          retryAfterSec: parseRetryAfterSec(res),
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
          statusCode: res.status,
          error: `Lichess returned HTTP ${res.status}.`,
        };
      }

      const rawPgn = (await res.text()).trim();
      const filtered = filterStandardCompletedGames(rawPgn);
      opts.onProgress?.({
        loaded: filtered.keptCount,
        target: maxGames,
        status: `Loaded ${filtered.keptCount} games.`,
      });
      return {
        ok: filtered.keptCount > 0,
        platform: 'lichess',
        username,
        gameCount: filtered.keptCount,
        pgnText: filtered.pgnText,
        skippedCount: filtered.skippedCount,
        error: filtered.keptCount === 0 ? 'No games matched the selected filters.' : undefined,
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
        statusCode: 429,
        retryAfterSec: parseRetryAfterSec(archRes),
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
        statusCode: archRes.status,
        error: `Chess.com returned HTTP ${archRes.status}.`,
      };
    }

    const archJson = (await archRes.json()) as { archives?: string[] };
    const archives = Array.isArray(archJson.archives) ? [...archJson.archives].reverse() : [];
    const collectedPgns: string[] = [];
    let skippedCount = 0;

    for (const monthUrl of archives) {
      if (collectedPgns.length >= maxGames) break;
      if (opts.signal?.aborted) break;

      const mRes = await doFetch(monthUrl, {
        headers: { Accept: 'application/json' },
        signal: opts.signal,
      });
      if (mRes.status === 429) {
        const partial = filterStandardCompletedGames(collectedPgns.join('\n\n'));
        return {
          ok: partial.keptCount > 0,
          platform: 'chesscom',
          username,
          gameCount: partial.keptCount,
          pgnText: partial.pgnText,
          rateLimited: true,
          statusCode: 429,
          retryAfterSec: parseRetryAfterSec(mRes),
          skippedCount: skippedCount + partial.skippedCount,
          error: 'Chess.com rate limit reached (HTTP 429) — partial import returned.',
        };
      }
      if (!mRes.ok) continue;

      const mJson = (await mRes.json()) as {
        games?: Array<{
          pgn?: string;
          time_class?: string;
          rules?: string;
          white?: { username?: string };
          black?: { username?: string };
        }>;
      };
      const games = Array.isArray(mJson.games) ? [...mJson.games].reverse() : [];

      for (const g of games) {
        if (collectedPgns.length >= maxGames) break;
        if (!g.pgn || !g.pgn.trim()) continue;
        if (g.rules && g.rules.toLowerCase() !== 'chess') {
          skippedCount += 1;
          continue;
        }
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

    const filtered = filterStandardCompletedGames(collectedPgns.join('\n\n'));
    return {
      ok: filtered.keptCount > 0,
      platform: 'chesscom',
      username,
      gameCount: filtered.keptCount,
      pgnText: filtered.pgnText,
      skippedCount: skippedCount + filtered.skippedCount,
      error: filtered.keptCount === 0 ? 'No games matched the selected filters.' : undefined,
    };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      platform: opts.platform,
      username,
      gameCount: 0,
      pgnText: '',
      canceled: aborted || undefined,
      error: aborted
        ? 'Import canceled.'
        : err instanceof Error
          ? err.message
          : 'Network error while importing games.',
    };
  }
}
