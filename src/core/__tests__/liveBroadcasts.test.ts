import { describe, expect, it } from 'vitest';
import {
  buildBroadcastListUrl,
  buildBroadcastRoundNdjsonUrl,
  buildBroadcastRoundPgnUrl,
  buildBroadcastStreamRoundPgnUrl,
  computeBroadcastAlerts,
  computePgnContentHash,
  extractLatestBroadcastClocks,
  fetchActiveBroadcasts,
  fetchBroadcastRoundGames,
  fetchCustomLivePgn,
  filterAndSortBroadcastGames,
  filterBroadcastTournaments,
  getTournamentStatus,
  mergeBroadcastGamesSnapshot,
  mergeLiveBroadcastPgnIntoTree,
  parseBroadcastNdjson,
  parseBroadcastRoundStreamLine,
  parseBroadcastTopJson,
  parseClockToSeconds,
  searchBroadcasts,
  splitBroadcastRoundPgn,
  streamBroadcastRound,
  validateLivePgnUrl,
  type BroadcastBoardGame,
} from '../liveBroadcasts';
import {
  addMoveAtNode,
  getMainlineNodes,
  importPgnToTree,
  navigateToNode,
  setNodeComment,
  updateNodeUserShapes,
} from '../gameTree';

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

  it('builds stream URLs, parses NDJSON round lines (including players array), and merges snapshots cleanly', () => {
    expect(buildBroadcastStreamRoundPgnUrl('https://lichess.org/', 'r-1')).toBe(
      'https://lichess.org/api/stream/broadcast/round/r-1.pgn'
    );
    expect(buildBroadcastRoundNdjsonUrl('https://lichess.org/', 'r-1')).toBe(
      'https://lichess.org/api/broadcast/round/r-1.ndjson'
    );

    // Heartbeat / malformed lines return []
    expect(parseBroadcastRoundStreamLine('   ')).toEqual([]);
    expect(parseBroadcastRoundStreamLine('{not-json')).toEqual([]);

    // Lichess players array + uci moves shape
    const fromPlayers = parseBroadcastRoundStreamLine(
      JSON.stringify({
        id: 'game-42',
        players: [
          { name: 'Carlsen, M.', rating: 2831 },
          { name: 'Gukesh, D.', rating: 2783 },
        ],
        uci: 'e2e4 c7c5',
        status: '*',
        site: 'https://lichess.org/broadcast/r1/g42',
      })
    );
    expect(fromPlayers).toHaveLength(1);
    expect(fromPlayers[0]).toMatchObject({
      id: 'game-42',
      white: 'Carlsen, M.',
      black: 'Gukesh, D.',
      whiteElo: '2831',
      blackElo: '2783',
      result: '*',
    });
    expect(fromPlayers[0].pgn).toContain('1. e4 c5 *');

    // Snapshot merge preserves order, updates by ID/unique HTTP site/fallback, ignores generic site collisions
    const prev: BroadcastBoardGame[] = [
      {
        id: 'b1',
        white: 'Alpha',
        black: 'Beta',
        result: '*',
        site: 'Local',
        pgn: '[Event "R1"]\n[Site "Local"]\n[Round "1"]\n[White "Alpha"]\n[Black "Beta"]\n[Result "*"]\n\n1. e4 *',
      },
      {
        id: 'b2',
        white: 'Gamma',
        black: 'Delta',
        result: '*',
        site: 'https://lichess.org/broadcast/r1/b2',
        pgn: '[Event "R1"]\n[Site "https://lichess.org/broadcast/r1/b2"]\n[White "Gamma"]\n[Black "Delta"]\n[Result "*"]\n\n1. d4 *',
      },
    ];
    const incoming: BroadcastBoardGame[] = [
      {
        id: '',
        white: 'Gamma',
        black: 'Delta',
        result: '1-0',
        site: 'https://lichess.org/broadcast/r1/b2',
        pgn: '[Event "R1"]\n[Site "https://lichess.org/broadcast/r1/b2"]\n[White "Gamma"]\n[Black "Delta"]\n[Result "1-0"]\n\n1. d4 d5 1-0',
      },
      {
        id: 'b3',
        white: 'Epsilon',
        black: 'Zeta',
        result: '*',
        site: 'Local',
        pgn: '[Event "R1"]\n[Site "Local"]\n[White "Epsilon"]\n[Black "Zeta"]\n[Result "*"]\n\n1. c4 *',
      },
    ];
    const merged = mergeBroadcastGamesSnapshot(prev, incoming);
    expect(merged).toHaveLength(3);
    expect(merged[0].id).toBe('b1');
    expect(merged[1].id).toBe('b2');
    expect(merged[1].result).toBe('1-0');
    expect(merged[2].id).toBe('b3');
  });

  it('streams chunked Lichess NDJSON lines across UTF-8 boundaries and falls back to .pgn on HTTP error', async () => {
    const encoder = new TextEncoder();
    const line1 = JSON.stringify({
      id: 'g1',
      players: [
        { name: 'Carlsen, M.', rating: 2831 },
        { name: 'Firouzja, A.', rating: 2767 },
      ],
      moves: 'e4 e5',
      result: '*',
    });
    const line2 = JSON.stringify({
      id: 'g2',
      pgn: '[Event "Round 1"]\n[Site "https://lichess.org/b/g2"]\n[White "Gukesh, D."]\n[Black "Pragg"]\n[Result "1-0"]\n\n1. d4 d5 2. c4 1-0',
    });
    const fullPayload = `${line1}\n\n${line2}\n`;
    const splitPoint = Math.floor(line1.length / 2);
    const secondSplit = line1.length + 12;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(fullPayload.slice(0, splitPoint)));
        controller.enqueue(encoder.encode(fullPayload.slice(splitPoint, secondSplit)));
        controller.enqueue(encoder.encode(fullPayload.slice(secondSplit)));
        controller.close();
      },
    });

    const emissions: Array<{ source: string; games: BroadcastBoardGame[] }> = [];
    const res = await streamBroadcastRound('round-ndjson', {
      streamFormat: 'ndjson',
      fetchFn: async () =>
        new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'application/x-ndjson' },
        }),
      onGames: (games, source) => {
        emissions.push({ source, games: [...games] });
      },
    });

    expect(res).toEqual({ ok: true, mode: 'ndjson' });
    expect(emissions.length).toBeGreaterThanOrEqual(2);
    const last = emissions[emissions.length - 1];
    expect(last.source).toBe('ndjson');
    expect(last.games.map((g) => g.id)).toEqual(['g1', 'g2']);
    expect(last.games[0].pgn).toContain('e4 e5');
    expect(getMainlineNodes(importPgnToTree(last.games[0].pgn)!).map((n) => n.san)).toEqual([
      '',
      'e4',
      'e5',
    ]);
    expect(last.games[1].result).toBe('1-0');

    // Fallback to .pgn when stream endpoint returns 404
    const fallbackPgn =
      '[Event "Fallback"]\n[Site "https://lichess.org/b/fb"]\n[White "Abdusattorov"]\n[Black "Keymer"]\n[Result "*"]\n\n1. c4 e5 *';
    const fallbackEmissions: BroadcastBoardGame[][] = [];
    const fbRes = await streamBroadcastRound('round-fb', {
      streamFormat: 'ndjson',
      fetchFn: async (input) => {
        const u = String(input);
        if (u.endsWith('.ndjson')) {
          return new Response('Not Found', { status: 404 });
        }
        return new Response(fallbackPgn, { status: 200 });
      },
      onGames: (games, source) => {
        expect(source).toBe('pgn-fallback');
        fallbackEmissions.push(games);
      },
    });

    expect(fbRes).toEqual({ ok: true, mode: 'pgn-fallback' });
    expect(fallbackEmissions).toHaveLength(1);
    expect(fallbackEmissions[0][0].white).toBe('Abdusattorov');
  });

  it('merges live broadcast PGN non-destructively: preserves sidelines, comments, arrows, cursor, promotes variations, and guards mismatches', () => {
    const basePgn = [
      '[Event "Tata Steel"]',
      '[Site "https://lichess.org/broadcast/r1/g1"]',
      '[White "Carlsen, M."]',
      '[Black "Gukesh, D."]',
      '[Result "*"]',
      '',
      '1. e4 { [%eval 0.35] [%clk 1:30:00] [%cal Ge4d5] Key central push } 1... e5 { [%clk 1:29:45] } 2. Nf3 { [%clk 1:29:10] } *',
    ].join('\n');

    let tree = importPgnToTree(basePgn)!;
    const baseLine = getMainlineNodes(tree); // [root, e4, e5, Nf3]
    const e5NodeId = baseLine[2].id;
    const nf3NodeId = baseLine[3].id;

    // User explores sideline 2. Bc4 from 1... e5, adds user comment and userArrows
    tree = addMoveAtNode(tree, e5NodeId, 'f1', 'c4')!;
    const bc4NodeId = tree.currentNodeId;
    tree = setNodeComment(tree, bc4NodeId, 'Sharp Bishop sideline');
    tree = updateNodeUserShapes(
      tree,
      bc4NodeId,
      [{ from: 'c4', to: 'f7', color: '#D4A253', opacity: 0.85, width: 14 }],
      ['f7']
    );
    // Keep cursor on the user sideline
    tree = navigateToNode(tree, bc4NodeId);

    const incomingPgn = [
      '[Event "Tata Steel"]',
      '[Site "https://lichess.org/broadcast/r1/g1"]',
      '[White "Carlsen, M."]',
      '[Black "Gukesh, D."]',
      '[Result "*"]',
      '',
      '1. e4 { [%clk 1:29:55] } 1... e5 { [%clk 1:29:45] } 2. Nf3 { [%clk 1:29:10] } 2... Nc6 { [%clk 1:28:30] } *',
    ].join('\n');

    const mergeWhileOnSideline = mergeLiveBroadcastPgnIntoTree(tree, incomingPgn, {
      lastBroadcastTipNodeId: nf3NodeId,
    });
    expect(mergeWhileOnSideline.ok).toBe(true);
    expect(mergeWhileOnSideline.appendedPlies).toBe(1);
    expect(mergeWhileOnSideline.updatedClocks).toBe(true);
    expect(mergeWhileOnSideline.followedLiveCursor).toBe(false);
    // Cursor stays on user's sideline
    expect(mergeWhileOnSideline.tree.currentNodeId).toBe(bc4NodeId);
    // Mainline keeps Nf3 at children[0] and sideline Bc4 at children[1] with shapes/comments intact
    expect(mergeWhileOnSideline.tree.nodes[e5NodeId].children).toEqual([nf3NodeId, bc4NodeId]);
    expect(mergeWhileOnSideline.tree.nodes[bc4NodeId].comment).toBe('Sharp Bishop sideline');
    expect(mergeWhileOnSideline.tree.nodes[bc4NodeId].userArrows).toHaveLength(1);
    expect(mergeWhileOnSideline.tree.nodes[bc4NodeId].userHighlights).toEqual(['f7']);
    // Existing e4 comment keeps user prose + [%eval] + [%cal] while updating [%clk]
    const e4Comment = mergeWhileOnSideline.tree.nodes[baseLine[1].id].comment;
    expect(e4Comment).toContain('[%clk 1:29:55]');
    expect(e4Comment).toContain('[%eval 0.35]');
    expect(e4Comment).toContain('[%cal Ge4d5]');
    expect(e4Comment).toContain('Key central push');

    // Mainline tip received 2... Nc6
    const updatedLine = getMainlineNodes(mergeWhileOnSideline.tree);
    expect(updatedLine.map((n) => n.san)).toEqual(['', 'e4', 'e5', 'Nf3', 'Nc6']);
    expect(mergeWhileOnSideline.liveTipNodeId).toBe(updatedLine[4].id);

    // Extract clocks check
    expect(extractLatestBroadcastClocks(mergeWhileOnSideline.tree)).toEqual({
      whiteClock: '1:29:10',
      blackClock: '1:28:30',
      activeTurn: 'w',
    });

    // When cursor is at lastBroadcastTipNodeId, cursor auto-advances to new live tip
    const atTipTree = navigateToNode(mergeWhileOnSideline.tree, updatedLine[4].id);
    const incomingNextMove = [
      '[Event "Tata Steel"]',
      '[Site "https://lichess.org/broadcast/r1/g1"]',
      '[White "Carlsen, M."]',
      '[Black "Gukesh, D."]',
      '[Result "*"]',
      '',
      '1. e4 { [%clk 1:29:55] } 1... e5 { [%clk 1:29:45] } 2. Nf3 { [%clk 1:29:10] } 2... Nc6 { [%clk 1:28:30] } 3. Bb5 { [%clk 1:27:55] } *',
    ].join('\n');
    const autoAdvanced = mergeLiveBroadcastPgnIntoTree(atTipTree, incomingNextMove, {
      lastBroadcastTipNodeId: updatedLine[4].id,
    });
    expect(autoAdvanced.ok).toBe(true);
    expect(autoAdvanced.followedLiveCursor).toBe(true);
    expect(autoAdvanced.tree.currentNodeId).toBe(autoAdvanced.liveTipNodeId);
    expect(autoAdvanced.tree.nodes[autoAdvanced.liveTipNodeId].san).toBe('Bb5');

    // Promote existing sideline instead of duplicating when live game plays a pre-explored move
    let treeWithSidelineAtTip = importPgnToTree(basePgn)!;
    const tipBeforeSpec = getMainlineNodes(treeWithSidelineAtTip)[3].id; // Nf3
    treeWithSidelineAtTip = addMoveAtNode(treeWithSidelineAtTip, tipBeforeSpec, 'c7', 'c5')!;
    treeWithSidelineAtTip = addMoveAtNode(treeWithSidelineAtTip, tipBeforeSpec, 'b8', 'c6')!;
    const exploredNc6Id = treeWithSidelineAtTip.currentNodeId;
    expect(treeWithSidelineAtTip.nodes[tipBeforeSpec].children).toHaveLength(2);
    expect(treeWithSidelineAtTip.nodes[tipBeforeSpec].children[1]).toBe(exploredNc6Id);

    const promoted = mergeLiveBroadcastPgnIntoTree(treeWithSidelineAtTip, incomingPgn, {
      lastBroadcastTipNodeId: tipBeforeSpec,
    });
    expect(promoted.ok).toBe(true);
    expect(promoted.tree.nodes[tipBeforeSpec].children).toHaveLength(2);
    expect(promoted.tree.nodes[tipBeforeSpec].children[0]).toBe(exploredNc6Id);

    // Unrelated game mismatch guard when allowReplaceDifferentGame is false
    const unrelatedPgn = [
      '[Event "Different Event"]',
      '[Site "https://lichess.org/broadcast/other/g9"]',
      '[White "Kasparov, G."]',
      '[Black "Karpov, A."]',
      '[Result "*"]',
      '',
      '1. d4 Nf6 *',
    ].join('\n');
    const blocked = mergeLiveBroadcastPgnIntoTree(atTipTree, unrelatedPgn, {
      allowReplaceDifferentGame: false,
      lastBroadcastTipNodeId: updatedLine[4].id,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.gameMismatch).toBe(true);
    expect(blocked.tree).toBe(atTipTree);
  });

  it('computes verifiable eval-swing (including mate) and ongoing-only time-trouble alerts', () => {
    expect(parseClockToSeconds('1:05:30')).toBe(3930);
    expect(parseClockToSeconds('0:02:30')).toBe(150);
    expect(parseClockToSeconds('0:00:45.5')).toBe(45.5);
    expect(parseClockToSeconds('invalid')).toBeNull();

    const games: BroadcastBoardGame[] = [
      {
        id: 'swing-warning',
        white: 'Alpha',
        black: 'Beta',
        result: '*',
        pgn: [
          '[Event "Test"]',
          '[White "Alpha"]',
          '[Black "Beta"]',
          '[Result "*"]',
          '',
          '1. e4 { [%eval 0.20] [%clk 0:15:00] } 1... e5 { [%eval 1.80] [%clk 0:02:30] } *',
        ].join('\n'),
      },
      {
        id: 'swing-critical-mate',
        white: 'Carlsen',
        black: 'Nakamura',
        result: '*',
        pgn: [
          '[Event "Test"]',
          '[White "Carlsen"]',
          '[Black "Nakamura"]',
          '[Result "*"]',
          '',
          '1. e4 { [%eval 0.50] [%clk 0:00:45] } 1... e5 { [%eval #3] [%clk 0:10:00] } *',
        ].join('\n'),
      },
      {
        id: 'finished-low-clock',
        white: 'Gamma',
        black: 'Delta',
        result: '1-0',
        pgn: [
          '[Event "Test"]',
          '[White "Gamma"]',
          '[Black "Delta"]',
          '[Result "1-0"]',
          '',
          '1. d4 { [%clk 0:00:10] } 1... d5 { [%clk 0:00:05] } 1-0',
        ].join('\n'),
      },
    ];

    const alerts = computeBroadcastAlerts(games, undefined, 'en');

    const warnSwing = alerts.find((a) => a.gameId === 'swing-warning' && a.kind === 'eval-swing');
    expect(warnSwing?.severity).toBe('warning');
    expect(warnSwing?.deltaCp).toBe(160);

    const critSwing = alerts.find(
      (a) => a.gameId === 'swing-critical-mate' && a.kind === 'eval-swing'
    );
    expect(critSwing?.severity).toBe('critical');
    expect(critSwing?.deltaCp).toBe(1150);

    const warnClock = alerts.find(
      (a) => a.gameId === 'swing-warning' && a.kind === 'time-trouble'
    );
    expect(warnClock?.severity).toBe('warning');
    expect(warnClock?.clockSeconds).toBe(150);

    const critClock = alerts.find(
      (a) => a.gameId === 'swing-critical-mate' && a.kind === 'time-trouble'
    );
    expect(critClock?.severity).toBe('critical');
    expect(critClock?.clockSeconds).toBe(45);

    // Finished games must NOT emit time-trouble alerts
    expect(alerts.some((a) => a.gameId === 'finished-low-clock')).toBe(false);

    // Critical alerts sort before warning alerts
    expect(alerts[0].severity).toBe('critical');
  });

  it('validates custom live PGN URLs, hashes content, sends conditional headers, handles 304/dedup, and parses multi-game feeds', async () => {
    expect(validateLivePgnUrl('https://club.example/round1.pgn').ok).toBe(true);
    expect(validateLivePgnUrl('http://127.0.0.1:8080/games.pgn').ok).toBe(true);
    expect(validateLivePgnUrl('file:///C:/games.pgn').ok).toBe(false);
    expect(validateLivePgnUrl('ftp://example.com/games.pgn').ok).toBe(false);
    expect(validateLivePgnUrl('   ').ok).toBe(false);

    const pgnFeed = [
      '[Event "Club Open"]',
      '[Site "https://club.example/g1"]',
      '[White "Player One"]',
      '[Black "Player Two"]',
      '[Result "*"]',
      '',
      '1. e4 c5 *',
      '',
      '[Event "Club Open"]',
      '[Site "https://club.example/g2"]',
      '[White "Player Three"]',
      '[Black "Player Four"]',
      '[Result "1/2-1/2"]',
      '',
      '1. d4 d5 1/2-1/2',
    ].join('\n');

    const expectedHash = computePgnContentHash(pgnFeed);
    expect(expectedHash).toMatch(/^[0-9a-f]{8}$/);
    expect(computePgnContentHash(`${pgnFeed}\n`)).not.toBe(expectedHash);

    const seenHeaders: Array<HeadersInit | undefined> = [];
    const okRes = await fetchCustomLivePgn('https://club.example/round1.pgn', {
      etag: '"v1"',
      lastModified: 'Sun, 20 Dec 2026 00:00:00 GMT',
      fetchFn: async (_input, init) => {
        seenHeaders.push(init?.headers);
        return new Response(`\uFEFF${pgnFeed}`, {
          status: 200,
          headers: {
            ETag: '"v2"',
            'Last-Modified': 'Sun, 20 Dec 2026 00:05:00 GMT',
          },
        });
      },
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.notModified).toBe(false);
    expect(okRes.games).toHaveLength(2);
    expect(okRes.etag).toBe('"v2"');
    expect(okRes.contentHash).toBe(expectedHash);
    expect((seenHeaders[0] as Record<string, string>)['If-None-Match']).toBe('"v1"');
    expect((seenHeaders[0] as Record<string, string>)['If-Modified-Since']).toBe(
      'Sun, 20 Dec 2026 00:00:00 GMT'
    );

    // 304 Not Modified
    const res304 = await fetchCustomLivePgn('https://club.example/round1.pgn', {
      etag: '"v2"',
      fetchFn: async () => new Response(null, { status: 304 }),
    });
    expect(res304.ok).toBe(true);
    expect(res304.notModified).toBe(true);
    expect(res304.games).toEqual([]);

    // Content hash dedup on 200 OK with unchanged body
    const dedupRes = await fetchCustomLivePgn('https://club.example/round1.pgn', {
      prevHash: expectedHash,
      fetchFn: async () => new Response(pgnFeed, { status: 200 }),
    });
    expect(dedupRes.ok).toBe(true);
    expect(dedupRes.notModified).toBe(true);
    expect(dedupRes.games).toEqual([]);
  });
});
