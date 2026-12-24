import type { DatabaseSourceInfo, PersistentDatabaseEngine } from './databaseEngine';

export type OnlinePlatformId = 'lichess' | 'chesscom';
export type OnlineTimeControlId = 'all' | 'bullet' | 'blitz' | 'rapid' | 'classical';
export type OnlineColorFilter = 'both' | 'white' | 'black';

export const ONLINE_GAMES_ITEM_ID = 'online-games';
const MIN_ONLINE_GAMES = 20;
const MAX_ONLINE_GAMES = 1000;
const ONLINE_USER_AGENT = 'ShamataChessApp/1.0 (+https://github.com/Inectha/Shamata)';

let activeOnlineController: AbortController | null = null;

export function cancelOnlineGamesImport(): boolean {
  if (!activeOnlineController) return false;
  activeOnlineController.abort();
  activeOnlineController = null;
  return true;
}

function sanitizeUsername(raw: string): string {
  return raw.trim().replace(/^@/, '').replace(/[^a-zA-Z0-9_-]/g, '');
}

function formatOnlineSourceName(platform: OnlinePlatformId, username: string): string {
  const safe = sanitizeUsername(username);
  return platform === 'lichess' ? `Lichess — ${safe}` : `Chess.com — ${safe}`;
}

function makeOnlineSourceId(platform: OnlinePlatformId, username: string): string {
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
  return cleaned
    .split(/\n(?=\[Event\s+")/)
    .map((p) => p.trim())
    .filter(Boolean);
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

function filterStandardCompletedGames(pgnText: string): {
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

export interface ImportOnlineGamesParams {
  platform: OnlinePlatformId;
  username: string;
  maxGames: number;
  timeControl: OnlineTimeControlId;
  color?: OnlineColorFilter;
  dbEngine: PersistentDatabaseEngine;
  onProgress?: (percent: number, status: string) => void;
}

export interface ImportOnlineGamesResult {
  ok: boolean;
  platform: OnlinePlatformId;
  username: string;
  sourceName: string;
  source?: DatabaseSourceInfo;
  gameCount: number;
  skippedCount: number;
  rateLimited?: boolean;
  retryAfterSec?: number;
  statusCode?: number;
  canceled?: boolean;
  error?: string;
}

export async function importOnlinePlayerGames(
  params: ImportOnlineGamesParams
): Promise<ImportOnlineGamesResult> {
  const username = sanitizeUsername(params.username);
  const sourceName = formatOnlineSourceName(params.platform, username);
  const sourceId = makeOnlineSourceId(params.platform, username);

  if (!username) {
    return {
      ok: false,
      platform: params.platform,
      username: '',
      sourceName,
      gameCount: 0,
      skippedCount: 0,
      error: 'Please enter a valid username.',
    };
  }

  const maxGames = Math.max(
    MIN_ONLINE_GAMES,
    Math.min(MAX_ONLINE_GAMES, Math.round(params.maxGames || 50))
  );
  const timeControl: OnlineTimeControlId = params.timeControl ?? 'all';
  const color: OnlineColorFilter = params.color ?? 'both';

  cancelOnlineGamesImport();
  const controller = new AbortController();
  activeOnlineController = controller;

  let rawPgnText = '';
  let skippedCount = 0;

  try {
    if (params.platform === 'lichess') {
      const urlParams = new URLSearchParams({
        max: String(maxGames),
        pgnInJson: 'false',
        clocks: 'true',
        evals: 'false',
        opening: 'true',
      });
      if (timeControl !== 'all') {
        urlParams.set('perfType', timeControl);
      }
      if (color === 'white' || color === 'black') {
        urlParams.set('color', color);
      }
      const url = `https://lichess.org/api/games/user/${encodeURIComponent(username)}?${urlParams.toString()}`;
      params.onProgress?.(10, `Fetching ${username} on Lichess...`);

      const res = await fetch(url, {
        headers: {
          Accept: 'application/x-chess-pgn',
          'User-Agent': ONLINE_USER_AGENT,
        },
        signal: controller.signal,
      });

      if (res.status === 429) {
        return {
          ok: false,
          platform: 'lichess',
          username,
          sourceName,
          gameCount: 0,
          skippedCount: 0,
          rateLimited: true,
          statusCode: 429,
          retryAfterSec: parseRetryAfterSec(res),
          error: 'Lichess rate limit reached (HTTP 429).',
        };
      }
      if (!res.ok) {
        return {
          ok: false,
          platform: 'lichess',
          username,
          sourceName,
          gameCount: 0,
          skippedCount: 0,
          statusCode: res.status,
          error: `Lichess returned HTTP ${res.status}.`,
        };
      }

      rawPgnText = (await res.text()).trim();
      params.onProgress?.(60, `Filtering games for ${username}...`);
    } else {
      const safeUser = encodeURIComponent(username.toLowerCase());
      const archUrl = `https://api.chess.com/pub/player/${safeUser}/games/archives`;
      params.onProgress?.(10, `Fetching archives for ${username} on Chess.com...`);

      const archRes = await fetch(archUrl, {
        headers: {
          Accept: 'application/json',
          'User-Agent': ONLINE_USER_AGENT,
        },
        signal: controller.signal,
      });

      if (archRes.status === 429) {
        return {
          ok: false,
          platform: 'chesscom',
          username,
          sourceName,
          gameCount: 0,
          skippedCount: 0,
          rateLimited: true,
          statusCode: 429,
          retryAfterSec: parseRetryAfterSec(archRes),
          error: 'Chess.com rate limit reached (HTTP 429).',
        };
      }
      if (!archRes.ok) {
        return {
          ok: false,
          platform: 'chesscom',
          username,
          sourceName,
          gameCount: 0,
          skippedCount: 0,
          statusCode: archRes.status,
          error: `Chess.com returned HTTP ${archRes.status}.`,
        };
      }

      const archJson = (await archRes.json()) as { archives?: string[] };
      const archives = Array.isArray(archJson.archives) ? [...archJson.archives].reverse() : [];
      const collectedPgns: string[] = [];

      for (const monthUrl of archives) {
        if (collectedPgns.length >= maxGames) break;
        if (controller.signal.aborted) {
          return {
            ok: false,
            platform: 'chesscom',
            username,
            sourceName,
            gameCount: 0,
            skippedCount,
            canceled: true,
            error: 'Import canceled.',
          };
        }

        const mRes = await fetch(monthUrl, {
          headers: {
            Accept: 'application/json',
            'User-Agent': ONLINE_USER_AGENT,
          },
          signal: controller.signal,
        });

        if (mRes.status === 429) {
          if (collectedPgns.length === 0) {
            return {
              ok: false,
              platform: 'chesscom',
              username,
              sourceName,
              gameCount: 0,
              skippedCount,
              rateLimited: true,
              statusCode: 429,
              retryAfterSec: parseRetryAfterSec(mRes),
              error: 'Chess.com rate limit reached (HTTP 429).',
            };
          }
          break;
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
          if (timeControl !== 'all') {
            const tc = (g.time_class ?? '').toLowerCase();
            if (timeControl === 'classical') {
              if (tc !== 'daily' && tc !== 'classical') continue;
            } else if (tc !== timeControl) {
              continue;
            }
          }
          if (color === 'white') {
            if ((g.white?.username ?? '').toLowerCase() !== username.toLowerCase()) continue;
          } else if (color === 'black') {
            if ((g.black?.username ?? '').toLowerCase() !== username.toLowerCase()) continue;
          }
          collectedPgns.push(g.pgn.trim());
        }

        const pct = Math.min(70, 15 + Math.round((collectedPgns.length / maxGames) * 55));
        params.onProgress?.(pct, `Loaded ${collectedPgns.length} / ${maxGames} games...`);
      }

      rawPgnText = collectedPgns.join('\n\n');
    }

    if (controller.signal.aborted) {
      return {
        ok: false,
        platform: params.platform,
        username,
        sourceName,
        gameCount: 0,
        skippedCount,
        canceled: true,
        error: 'Import canceled.',
      };
    }

    const filtered = filterStandardCompletedGames(rawPgnText);
    skippedCount += filtered.skippedCount;

    if (filtered.keptCount === 0) {
      return {
        ok: false,
        platform: params.platform,
        username,
        sourceName,
        gameCount: 0,
        skippedCount,
        error: 'No games matched the selected filters.',
      };
    }

    params.onProgress?.(80, `Indexing ${filtered.keptCount} games into database...`);
    const imported = await params.dbEngine.importPgnText({
      pgnText: filtered.pgnText,
      sourceName,
      sourceId,
      replaceExisting: true,
    });

    if (!imported.ok) {
      return {
        ok: false,
        platform: params.platform,
        username,
        sourceName,
        gameCount: 0,
        skippedCount,
        error: imported.error || 'Failed to index imported games.',
      };
    }

    params.onProgress?.(100, 'Done');
    return {
      ok: true,
      platform: params.platform,
      username,
      sourceName,
      source: imported.source,
      gameCount: imported.gameCount ?? filtered.keptCount,
      skippedCount,
    };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      platform: params.platform,
      username,
      sourceName,
      gameCount: 0,
      skippedCount,
      canceled: aborted || undefined,
      error: aborted
        ? 'Import canceled.'
        : err instanceof Error
          ? err.message
          : 'Network error while importing games.',
    };
  } finally {
    if (activeOnlineController === controller) {
      activeOnlineController = null;
    }
  }
}
