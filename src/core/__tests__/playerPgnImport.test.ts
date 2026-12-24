import { describe, expect, it } from 'vitest';
import {
  buildChessComArchivesUrl,
  buildLichessUserGamesUrl,
  computeBackoffDelayMs,
  countPgnGames,
  filterStandardCompletedGames,
  formatOnlineSourceName,
  importPlayerGamesPgn,
  makeOnlineSourceId,
  sanitizeUsername,
} from '../playerPgnImport';

describe('playerPgnImport (Lichess & Chess.com)', () => {
  it('sanitizes usernames and builds accurate API URLs with filters', () => {
    expect(sanitizeUsername(' @Magnus_Carlsen! ')).toBe('Magnus_Carlsen');

    const liUrl = buildLichessUserGamesUrl(
      'https://lichess.org',
      'DrNykterstein',
      500,
      'blitz',
      'white'
    );
    expect(liUrl).toContain('/api/games/user/DrNykterstein?');
    expect(liUrl).toContain('max=500');
    expect(liUrl).toContain('perfType=blitz');
    expect(liUrl).toContain('color=white');

    const ccUrl = buildChessComArchivesUrl('https://api.chess.com', 'Hikaru');
    expect(ccUrl).toBe('https://api.chess.com/pub/player/hikaru/games/archives');
  });

  it('clamps exponential backoff delays cleanly', () => {
    expect(computeBackoffDelayMs(0, 1000, 10000)).toBe(1000);
    expect(computeBackoffDelayMs(2, 1000, 10000)).toBe(4000);
    expect(computeBackoffDelayMs(10, 1000, 10000)).toBe(10000);
  });

  it('handles Lichess 429 rate limiting and valid PGN response via mock fetch', async () => {
    const rateRes = await importPlayerGamesPgn({
      platform: 'lichess',
      username: 'testbot',
      maxGames: 200,
      timeControl: 'rapid',
      fetchFn: async () => new Response('', { status: 429 }),
    });
    expect(rateRes.ok).toBe(false);
    expect(rateRes.rateLimited).toBe(true);

    const samplePgn = `[Event "Rated Rapid"]\n[White "a"]\n[Black "b"]\n\n1. e4 e5 *\n\n[Event "Rated Rapid"]\n[White "b"]\n[Black "a"]\n\n1. d4 d5 *`;
    const okRes = await importPlayerGamesPgn({
      platform: 'lichess',
      username: 'testbot',
      maxGames: 200,
      timeControl: 'rapid',
      fetchFn: async () => new Response(samplePgn, { status: 200 }),
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.gameCount).toBe(2);
    expect(countPgnGames(okRes.pgnText)).toBe(2);
  });

  it('paginates Chess.com archives newest-first with timeControl and color filtering', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/archives')) {
        return new Response(
          JSON.stringify({ archives: ['https://api.chess.com/m1', 'https://api.chess.com/m2'] }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          games: [
            {
              pgn: '[Event "Blitz"]\n[White "hikaru"]\n[Black "opp"]\n\n1. e4 e5 *',
              time_class: 'blitz',
              white: { username: 'Hikaru' },
              black: { username: 'opp' },
            },
            {
              pgn: '[Event "Bullet"]\n[White "opp"]\n[Black "hikaru"]\n\n1. d4 d5 *',
              time_class: 'bullet',
              white: { username: 'opp' },
              black: { username: 'Hikaru' },
            },
          ],
        }),
        { status: 200 }
      );
    };

    const res = await importPlayerGamesPgn({
      platform: 'chesscom',
      username: 'hikaru',
      maxGames: 50,
      timeControl: 'blitz',
      color: 'white',
      fetchFn: mockFetch,
    });
    expect(res.ok).toBe(true);
    expect(res.gameCount).toBe(2);
  });

  it('clamps maxGames down to 20 and formats stable online source names and IDs', () => {
    const liUrl = buildLichessUserGamesUrl('https://lichess.org', '@User-1', 5, 'all', 'both');
    expect(liUrl).toContain('max=20');
    expect(formatOnlineSourceName('lichess', '@DrNykterstein')).toBe('Lichess — DrNykterstein');
    expect(formatOnlineSourceName('chesscom', 'Hikaru')).toBe('Chess.com — Hikaru');
    expect(makeOnlineSourceId('lichess', 'DrNykterstein')).toBe('online_lichess_drnykterstein');
    expect(makeOnlineSourceId('chesscom', 'Hikaru')).toBe('online_chesscom_hikaru');
  });

  it('filters aborted and non-standard variant games while preserving [%clk] comments', () => {
    const raw = [
      '[Event "Rated Rapid"]',
      '[Variant "Standard"]',
      '[Termination "Normal"]',
      '',
      '1. e4 { [%clk 0:10:00] } e5 { [%clk 0:09:58] } 1-0',
      '',
      '[Event "Rated Chess960"]',
      '[Variant "Chess960"]',
      '[Termination "Normal"]',
      '',
      '1. e4 e5 0-1',
      '',
      '[Event "Aborted Game"]',
      '[Termination "Aborted"]',
      '',
      '1. d4 *',
      '',
      '[Event "Zero Ply"]',
      '',
      '*',
    ].join('\n');

    const res = filterStandardCompletedGames(raw);
    expect(res.keptCount).toBe(1);
    expect(res.skippedCount).toBe(3);
    expect(res.pgnText).toContain('[%clk 0:10:00]');
    expect(res.pgnText).toContain('[%clk 0:09:58]');
    expect(res.pgnText).not.toContain('Chess960');
    expect(res.pgnText).not.toContain('Aborted Game');
  });

  it('reports 404 statusCode and 429 retryAfterSec cleanly', async () => {
    const notFound = await importPlayerGamesPgn({
      platform: 'chesscom',
      username: 'nobody_here_xyz',
      maxGames: 20,
      timeControl: 'all',
      fetchFn: async () => new Response('', { status: 404 }),
    });
    expect(notFound.ok).toBe(false);
    expect(notFound.statusCode).toBe(404);

    const rate = await importPlayerGamesPgn({
      platform: 'lichess',
      username: 'testbot',
      maxGames: 20,
      timeControl: 'all',
      fetchFn: async () =>
        new Response('', { status: 429, headers: { 'Retry-After': '45' } }),
    });
    expect(rate.ok).toBe(false);
    expect(rate.rateLimited).toBe(true);
    expect(rate.statusCode).toBe(429);
    expect(rate.retryAfterSec).toBe(45);
  });
});
