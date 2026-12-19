import { describe, expect, it } from 'vitest';
import {
  buildBroadcastListUrl,
  buildBroadcastRoundPgnUrl,
  fetchActiveBroadcasts,
  fetchBroadcastRoundGames,
  parseBroadcastNdjson,
  splitBroadcastRoundPgn,
} from '../liveBroadcasts';

describe('liveBroadcasts', () => {
  it('builds centralized broadcast URLs', () => {
    expect(buildBroadcastListUrl('https://lichess.org/', 8)).toBe(
      'https://lichess.org/api/broadcast?nb=8'
    );
    expect(buildBroadcastRoundPgnUrl('https://lichess.org', 'roundABC')).toBe(
      'https://lichess.org/api/broadcast/round/roundABC.pgn'
    );
  });

  it('parses NDJSON broadcast feed and skips malformed lines safely', () => {
    const ndjson = [
      JSON.stringify({
        tour: { id: 'tata-2026', name: 'Tata Steel Masters' },
        rounds: [{ id: 'r1', name: 'Round 1', ongoing: true }],
      }),
      '{bad-json',
      JSON.stringify({
        tour: { id: 'candidates', name: 'Candidates' },
        rounds: [{ id: 'r2', name: 'Round 2', finished: true }],
      }),
    ].join('\n');

    const tours = parseBroadcastNdjson(ndjson);
    expect(tours.length).toBe(2);
    expect(tours[0].name).toBe('Tata Steel Masters');
    expect(tours[0].rounds[0].ongoing).toBe(true);
  });

  it('splits multi-game broadcast round PGN into board entries', () => {
    const pgn = [
      '[Event "Tata Steel"]',
      '[Site "https://lichess.org/broadcast/r1/g1"]',
      '[White "Carlsen, M."]',
      '[Black "Gukesh, D."]',
      '[WhiteElo "2831"]',
      '[BlackElo "2783"]',
      '[Result "*"]',
      '',
      '1. e4 e5 2. Nf3 Nc6 *',
      '',
      '[Event "Tata Steel"]',
      '[Site "https://lichess.org/broadcast/r1/g2"]',
      '[White "Praggnanandhaa"]',
      '[Black "Caruana, F."]',
      '[Result "1/2-1/2"]',
      '',
      '1. d4 Nf6 1/2-1/2',
    ].join('\n');

    const games = splitBroadcastRoundPgn(pgn);
    expect(games.length).toBe(2);
    expect(games[0].white).toBe('Carlsen, M.');
    expect(games[0].whiteElo).toBe('2831');
    expect(games[1].result).toBe('1/2-1/2');
  });

  it('handles offline/network failures gracefully', async () => {
    const res = await fetchActiveBroadcasts({
      fetchFn: async () => {
        throw new Error('offline');
      },
    });
    expect(res.ok).toBe(false);
    expect(res.tournaments).toEqual([]);

    const rRes = await fetchBroadcastRoundGames('r1', {
      fetchFn: async () => new Response('', { status: 404 }),
    });
    expect(rRes.ok).toBe(false);
    expect(rRes.games).toEqual([]);
  });
});
