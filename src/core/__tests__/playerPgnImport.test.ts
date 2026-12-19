import { describe, expect, it } from 'vitest';
import {
  buildChessComArchivesUrl,
  buildLichessUserGamesUrl,
  computeBackoffDelayMs,
  countPgnGames,
  importPlayerGamesPgn,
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
});
