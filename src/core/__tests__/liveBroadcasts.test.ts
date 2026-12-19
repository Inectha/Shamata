import { describe, expect, it } from 'vitest';
import {
  buildBroadcastListUrl,
  buildBroadcastRoundPgnUrl,
  fetchActiveBroadcasts,
  fetchBroadcastRoundGames,
  filterAndSortBroadcastGames,
  filterBroadcastTournaments,
  getTournamentStatus,
  parseBroadcastNdjson,
  parseBroadcastTopJson,
  searchBroadcasts,
  splitBroadcastRoundPgn,
} from '../liveBroadcasts';

describe('liveBroadcasts', () => {
  it('builds centralized broadcast URLs and clamps count to [1, 100]', () => {
    expect(buildBroadcastListUrl('https://lichess.org/', 8)).toBe(
      'https://lichess.org/api/broadcast?nb=8'
    );
    expect(buildBroadcastListUrl('https://lichess.org/', 100)).toBe(
      'https://lichess.org/api/broadcast?nb=100'
    );
    expect(buildBroadcastListUrl('https://lichess.org', 250)).toBe(
      'https://lichess.org/api/broadcast?nb=100'
    );
    expect(buildBroadcastListUrl('https://lichess.org', 0)).toBe(
      'https://lichess.org/api/broadcast?nb=1'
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

  it('parses /api/broadcast/top JSON buckets and deduplicates tournaments', () => {
    const tours = parseBroadcastTopJson({
      active: [
        {
          tour: { id: 't-live', name: 'Norway Chess' },
          rounds: [{ id: 'r1', name: 'Round 1', ongoing: true }],
        },
      ],
      upcoming: [
        {
          tour: { id: 't-up', name: 'Grand Swiss' },
          rounds: [{ id: 'r2', name: 'Round 1' }],
        },
      ],
      past: {
        currentPageResults: [
          {
            tour: { id: 't-live', name: 'Norway Chess Duplicate' },
            rounds: [{ id: 'r1', name: 'Round 1', ongoing: true }],
          },
          {
            tour: { id: 't-done', name: 'World Cup' },
            rounds: [{ id: 'r3', name: 'Final', finished: true }],
          },
        ],
      },
    });

    expect(tours.map((t) => t.id)).toEqual(['t-live', 't-up', 't-done']);
    expect(getTournamentStatus(tours[0])).toBe('live');
    expect(getTournamentStatus(tours[1])).toBe('upcoming');
    expect(getTournamentStatus(tours[2])).toBe('finished');
  });

  it('splits multi-game broadcast round PGN including ECO tag extraction', () => {
    const pgn = [
      '[Event "Tata Steel"]',
      '[Site "https://lichess.org/broadcast/r1/g1"]',
      '[White "Carlsen, M."]',
      '[Black "Gukesh, D."]',
      '[WhiteElo "2831"]',
      '[BlackElo "2783"]',
      '[ECO "C84"]',
      '[Opening "Ruy Lopez: Closed"]',
      '[Result "*"]',
      '',
      '1. e4 e5 2. Nf3 Nc6 *',
      '',
      '[Event "Tata Steel"]',
      '[Site "https://lichess.org/broadcast/r1/g2"]',
      '[White "Praggnanandhaa"]',
      '[Black "Caruana, F."]',
      '[WhiteElo "2745"]',
      '[BlackElo "2805"]',
      '[ECO "D37"]',
      '[Result "1/2-1/2"]',
      '',
      '1. d4 Nf6 1/2-1/2',
    ].join('\n');

    const games = splitBroadcastRoundPgn(pgn);
    expect(games.length).toBe(2);
    expect(games[0].white).toBe('Carlsen, M.');
    expect(games[0].whiteElo).toBe('2831');
    expect(games[0].eco).toBe('C84');
    expect(games[0].opening).toBe('Ruy Lopez: Closed');
    expect(games[1].eco).toBe('D37');
    expect(games[1].opening).toBe('D37');
    expect(games[1].result).toBe('1/2-1/2');
  });

  it('filters tournaments and filters/sorts round games accurately', () => {
    const tours = [
      {
        id: 'live-1',
        name: 'Tata Steel Masters',
        description: 'Wijk aan Zee',
        rounds: [{ id: 'r1', name: 'Round 5', ongoing: true }],
      },
      {
        id: 'up-1',
        name: 'Sinquefield Cup',
        rounds: [{ id: 'r2', name: 'Round 1' }],
      },
      {
        id: 'done-1',
        name: 'Candidates 2024',
        rounds: [{ id: 'r3', name: 'Round 14', finished: true }],
      },
    ];

    expect(filterBroadcastTournaments(tours, { status: 'live' }).map((t) => t.id)).toEqual([
      'live-1',
    ]);
    expect(filterBroadcastTournaments(tours, { status: 'finished' }).map((t) => t.id)).toEqual([
      'done-1',
    ]);
    expect(filterBroadcastTournaments(tours, { query: 'wijk' }).map((t) => t.id)).toEqual([
      'live-1',
    ]);

    const games = [
      {
        id: 'g1',
        white: 'Alpha',
        black: 'Beta',
        whiteElo: '2600',
        blackElo: '2620',
        result: '1-0',
        eco: 'B90',
        opening: 'Sicilian Najdorf',
        pgn: '',
      },
      {
        id: 'g2',
        white: 'Carlsen',
        black: 'Nakamura',
        whiteElo: '2830',
        blackElo: '2802',
        result: '*',
        eco: 'C65',
        opening: 'Ruy Lopez Berlin',
        pgn: '',
      },
      {
        id: 'g3',
        white: 'Gamma',
        black: 'Delta',
        whiteElo: '2700',
        blackElo: '2710',
        result: '*',
        eco: 'E60',
        opening: 'King Indian',
        pgn: '',
      },
    ];

    expect(
      filterAndSortBroadcastGames(games, { resultFilter: 'ongoing', sortBy: 'elo-desc' }).map(
        (g) => g.id
      )
    ).toEqual(['g2', 'g3']);

    expect(
      filterAndSortBroadcastGames(games, { resultFilter: 'decided' }).map((g) => g.id)
    ).toEqual(['g1']);

    expect(
      filterAndSortBroadcastGames(games, { sortBy: 'ongoing-first' }).map((g) => g.id)
    ).toEqual(['g2', 'g3', 'g1']);

    expect(
      filterAndSortBroadcastGames(games, { query: 'B90' }).map((g) => g.id)
    ).toEqual(['g1']);
  });

  it('searchBroadcasts handles NDJSON and JSON responses and empty queries', async () => {
    expect(await searchBroadcasts({ query: '   ' })).toEqual({ ok: true, tournaments: [] });

    const ndjsonRes = await searchBroadcasts({
      query: 'Tata',
      fetchFn: async (input) => {
        expect(String(input)).toContain('/api/broadcast/search?q=Tata');
        return new Response(
          [
            JSON.stringify({
              tour: { id: 'finished-1', name: 'Tata 2024' },
              rounds: [{ id: 'r1', name: 'R1', finished: true }],
            }),
            JSON.stringify({
              tour: { id: 'live-1', name: 'Tata 2026' },
              rounds: [{ id: 'r2', name: 'R2', ongoing: true }],
            }),
          ].join('\n'),
          { status: 200 }
        );
      },
    });
    expect(ndjsonRes.ok).toBe(true);
    expect(ndjsonRes.tournaments.map((t) => t.id)).toEqual(['live-1', 'finished-1']);

    const jsonRes = await searchBroadcasts({
      query: 'Berlin',
      fetchFn: async () =>
        new Response(
          JSON.stringify([
            {
              tour: { id: 'berlin-open', name: 'Berlin Open' },
              rounds: [{ id: 'r1', name: 'Round 1' }],
            },
          ]),
          { status: 200 }
        ),
    });
    expect(jsonRes.ok).toBe(true);
    expect(jsonRes.tournaments.map((t) => t.id)).toEqual(['berlin-open']);
  });

  it('returns { ok: false, tournaments: [] } when primary /api/broadcast fails even if /api/broadcast/top is mocked', async () => {
    const res = await fetchActiveBroadcasts({
      fetchFn: async (input) => {
        const url = String(input);
        if (url.includes('/api/broadcast/top')) {
          return new Response(
            JSON.stringify({
              active: [{ tour: { id: 'should-not-mask', name: 'Top Mock' }, rounds: [] }],
            }),
            { status: 200 }
          );
        }
        return new Response('Service Unavailable', { status: 503 });
      },
    });
    expect(res.ok).toBe(false);
    expect(res.tournaments).toEqual([]);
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

  it('searchBroadcasts returns ok: true on valid multi-line NDJSON with zero tournament entries and ok: false on malformed non-JSON', async () => {
    const emptyNdjsonRes = await searchBroadcasts({
      query: 'test',
      fetchFn: async () => new Response('{}\n{}', { status: 200 }),
    });
    expect(emptyNdjsonRes).toEqual({ ok: true, tournaments: [] });

    const malformedRes = await searchBroadcasts({
      query: 'test',
      fetchFn: async () => new Response('{bad\n{bad2', { status: 200 }),
    });
    expect(malformedRes.ok).toBe(false);
    expect(malformedRes.tournaments).toEqual([]);
    expect(malformedRes.error).toBeTruthy();
  });
});
