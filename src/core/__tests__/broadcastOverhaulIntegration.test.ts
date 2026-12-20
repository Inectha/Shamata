import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BroadcastPgnFileWatcher, readStablePgnFile } from '../../../electron/broadcastWatcher';
import { PersistentDatabaseEngine } from '../../../electron/databaseEngine';
import { BroadcastAnalysisModal } from '../../components/BroadcastAnalysisModal';
import { ChessBoardPanel } from '../../components/ChessBoardPanel';
import { LiveBroadcastsModal } from '../../components/LiveBroadcastsModal';
import { LiveBroadcastStrip } from '../../components/LiveBroadcastStrip';
import {
  buildBroadcastRepertoireChapter,
  type UseLiveBroadcastResult,
} from '../../hooks/useLiveBroadcast';
import type { BoardArrow, EngineConfig } from '../../types/chess';
import { buildBroadcastAnalysisReport, DEFAULT_BROADCAST_ANALYSIS_CONFIG } from '../broadcastAnalysis';
import {
  getMainlineNodes,
  importPgnToTree,
  navigateToNode,
} from '../gameTree';
import {
  computeBroadcastAlerts,
  extractBroadcastGameLastFen,
  mergeLiveBroadcastPgnIntoTree,
  splitBroadcastRoundPgn,
  streamBroadcastRound,
  type BroadcastBoardGame,
} from '../liveBroadcasts';

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // ignore cleanup failures on locked files
    }
  }
});

function makeMockLiveBroadcastResult(
  overrides?: Partial<UseLiveBroadcastResult>
): UseLiveBroadcastResult {
  const games: BroadcastBoardGame[] = [
    {
      id: 'g-alert',
      white: 'Carlsen, M.',
      black: 'Gukesh, D.',
      whiteElo: '2831',
      blackElo: '2783',
      result: '*',
      eco: 'C84',
      opening: 'Ruy Lopez',
      pgn: [
        '[Event "Tata Steel"]',
        '[Site "https://lichess.org/b/g1"]',
        '[White "Carlsen, M."]',
        '[Black "Gukesh, D."]',
        '[WhiteElo "2831"]',
        '[BlackElo "2783"]',
        '[ECO "C84"]',
        '[Opening "Ruy Lopez"]',
        '[Result "*"]',
        '',
        '1. e4 { [%eval 0.25] [%clk 0:15:00] } 1... e5 { [%eval 2.10] [%clk 0:00:45] } *',
      ].join('\n'),
    },
    {
      id: 'g-quiet',
      white: 'Caruana, F.',
      black: 'Praggnanandhaa',
      whiteElo: '2805',
      blackElo: '2745',
      result: '1/2-1/2',
      eco: 'D37',
      opening: "Queen's Gambit",
      pgn: [
        '[Event "Tata Steel"]',
        '[Site "https://lichess.org/b/g2"]',
        '[White "Caruana, F."]',
        '[Black "Praggnanandhaa"]',
        '[Result "1/2-1/2"]',
        '',
        '1. d4 { [%clk 1:10:00] } 1... d5 { [%clk 1:12:00] } 1/2-1/2',
      ].join('\n'),
    },
  ];
  const alerts = computeBroadcastAlerts(games, undefined, 'en');

  return {
    sourceKind: 'lichess',
    setSourceKind: vi.fn(),
    tournaments: [
      {
        id: 'tata-2026',
        name: 'Tata Steel Masters',
        rounds: [{ id: 'r1', name: 'Round 1', ongoing: true }],
      },
    ],
    remoteTours: null,
    loadingList: false,
    searchingRemote: false,
    selectedTourId: 'tata-2026',
    selectedRoundId: 'r1',
    tourQuery: '',
    tourStatus: 'all',
    handleLoadTournaments: vi.fn(async () => undefined),
    handleRemoteSearch: vi.fn(async () => undefined),
    handleSelectTournament: vi.fn(),
    setSelectedRoundId: vi.fn(),
    setTourQuery: vi.fn(),
    setTourStatus: vi.fn(),
    clearRemoteSearch: vi.fn(),
    customPgnUrl: '',
    setCustomPgnUrl: vi.fn(),
    connectCustomUrl: vi.fn(async () => true),
    customUrlMeta: {},
    watchedFilePath: null,
    selectAndWatchDgtFile: vi.fn(async () => true),
    startWatchingDgtFile: vi.fn(async () => true),
    stopWatchingDgtFile: vi.fn(async () => undefined),
    games,
    activeGameId: 'g-alert',
    followLive: true,
    setFollowLive: vi.fn(),
    autoSyncMainBoard: true,
    setAutoSyncMainBoard: vi.fn(),
    streamMode: 'ndjson',
    lastUpdatedAt: 1700000000000,
    loadingGames: false,
    error: null,
    liveClocks: { white: '0:15:00', black: '0:00:45', activeTurn: 'w' },
    alerts,
    activeTournamentName: 'Tata Steel Masters',
    activeRoundName: 'Round 1',
    refreshActiveRound: vi.fn(async () => undefined),
    selectBroadcastGame: vi.fn(),
    sendGameToRepertoire: vi.fn(),
    sendGameToHorizon: vi.fn(),
    saveGameToDatabase: vi.fn(async () => undefined),
    stopBroadcastSession: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe('Broadcast & Broadcast Analysis Overhaul Integration (M4)', () => {
  it('watches a local DGT LiveChess games.pgn file, detects incremental move appends, and stops cleanly', async () => {
    const dir = createTempDir('shamata-dgt-');
    const pgnPath = path.join(dir, 'games.pgn');
    const initialPgn = [
      '[Event "DGT Live Round 1"]',
      '[Site "Club Hall"]',
      '[Round "1"]',
      '[White "BoardOneW"]',
      '[Black "BoardOneB"]',
      '[Result "*"]',
      '',
      '1. e4 { [%clk 1:29:40] } 1... e5 { [%clk 1:29:35] } *',
    ].join('\n');

    fs.writeFileSync(pgnPath, `\uFEFF${initialPgn}`, 'utf-8');
    const stable = await readStablePgnFile(pgnPath);
    expect(stable.ok).toBe(true);
    expect(stable.pgnText.startsWith('[Event')).toBe(true);

    const watcher = new BroadcastPgnFileWatcher();
    const updates: string[] = [];
    let resolveNextUpdate: ((pgn: string) => void) | null = null;
    const nextUpdatePromise = new Promise<string>((resolve) => {
      resolveNextUpdate = resolve;
    });

    const startRes = await watcher.start(pgnPath, (payload) => {
      updates.push(payload.pgnText);
      if (updates.length >= 2 && resolveNextUpdate) {
        resolveNextUpdate(payload.pgnText);
        resolveNextUpdate = null;
      }
    });
    expect(startRes.ok).toBe(true);
    expect(watcher.getWatchedFilePath()).toBe(path.resolve(pgnPath));
    expect(updates).toHaveLength(1);

    const updatedPgn = initialPgn.replace(
      '1. e4 { [%clk 1:29:40] } 1... e5 { [%clk 1:29:35] } *',
      '1. e4 { [%clk 1:29:40] } 1... e5 { [%clk 1:29:35] } 2. Nf3 { [%clk 1:28:50] } 2... Nc6 { [%clk 1:28:40] } *'
    );
    fs.writeFileSync(pgnPath, updatedPgn, 'utf-8');

    const receivedUpdatedPgn = await Promise.race([
      nextUpdatePromise,
      new Promise<string>((_, reject) =>
        setTimeout(() => reject(new Error('Timed out waiting for DGT games.pgn update')), 4000)
      ),
    ]);

    const parsedGames = splitBroadcastRoundPgn(receivedUpdatedPgn);
    expect(parsedGames).toHaveLength(1);
    expect(parsedGames[0].white).toBe('BoardOneW');
    expect(parsedGames[0].pgn).toContain('2. Nf3');
    expect(parsedGames[0].pgn).toContain('2... Nc6');

    watcher.stop();
    expect(watcher.getWatchedFilePath()).toBeNull();

    // Edits after stop() must not trigger further callbacks
    const countAfterStop = updates.length;
    fs.writeFileSync(pgnPath, updatedPgn.replace('*', '1-0'), 'utf-8');
    await new Promise((r) => setTimeout(r, 350));
    expect(updates).toHaveLength(countAfterStop);
  });

  it('archives live broadcast games into PersistentDatabaseEngine sequentially and concurrently without data loss', async () => {
    const dbDir = createTempDir('shamata-db-');
    const engine = new PersistentDatabaseEngine(dbDir);
    await engine.init();

    const makeGamePgn = (idx: number, white: string, black: string, moves: string) =>
      [
        `[Event "Broadcast Round ${idx}"]`,
        `[Site "https://lichess.org/b/${idx}"]`,
        `[Date "2026.12.20"]`,
        `[Round "${idx}"]`,
        `[White "${white}"]`,
        `[Black "${black}"]`,
        `[WhiteElo "2750"]`,
        `[BlackElo "2730"]`,
        `[ECO "C50"]`,
        `[Result "*"]`,
        '',
        `${moves} *`,
      ].join('\n');

    const pgn1 = makeGamePgn(1, 'AlphaOne', 'BetaOne', '1. e4 e5 2. Nf3 Nc6');
    const pgn2 = makeGamePgn(2, 'AlphaTwo', 'BetaTwo', '1. d4 d5 2. c4 e6');

    const seq1 = await engine.addGamePgn(pgn1, 'Broadcast Captures');
    const seq2 = await engine.addGamePgn(pgn2, 'Broadcast Captures');
    expect(seq1.ok).toBe(true);
    expect(seq2.ok).toBe(true);
    expect(seq1.gameId).toBeTruthy();
    expect(seq2.gameId).toBeTruthy();
    expect(seq1.gameId).not.toBe(seq2.gameId);

    const concurrentPgns = [
      makeGamePgn(3, 'ConcurThree', 'OppThree', '1. c4 e5 2. Nc3 Nf6'),
      makeGamePgn(4, 'ConcurFour', 'OppFour', '1. Nf3 d5 2. g3 c5'),
      makeGamePgn(5, 'ConcurFive', 'OppFive', '1. e4 c5 2. Nf3 d6'),
    ];
    const concurrentResults = await Promise.all(
      concurrentPgns.map((pgn) => engine.addGamePgn(pgn, 'Broadcast Captures'))
    );
    for (const res of concurrentResults) {
      expect(res.ok).toBe(true);
      expect(res.gameId).toBeTruthy();
    }

    const allIds = [seq1.gameId!, seq2.gameId!, ...concurrentResults.map((r) => r.gameId!)];
    expect(new Set(allIds).size).toBe(5);
    expect(engine.getTotalGamesCount()).toBe(5);

    const queried = await engine.queryGames({
      scope: 'all',
      fen: '',
      query: '',
      result: 'all',
      minElo: 0,
      ecoFilter: '',
      sourceName: 'Broadcast Captures',
      sortBy: 'index',
      sortDir: 'asc',
      offset: 0,
      limit: 20,
    });
    expect(queried.totalAll).toBe(5);
    expect(queried.totalMatching).toBe(5);
    expect(queried.items.map((item) => item.white).sort()).toEqual([
      'AlphaOne',
      'AlphaTwo',
      'ConcurFive',
      'ConcurFour',
      'ConcurThree',
    ]);

    for (let i = 0; i < allIds.length; i++) {
      const loaded = engine.getGamePgn(allIds[i]);
      expect(loaded).toBeTruthy();
      expect(loaded).toContain('Broadcast Round');
    }
  });

  it('builds Repertoire chapters and extracts Horizon FEN via cross-pillar pure helpers', () => {
    const game: BroadcastBoardGame = {
      id: 'g-1',
      white: 'Carlsen, M.',
      black: 'Gukesh, D.',
      result: '*',
      eco: 'C84',
      opening: 'Ruy Lopez: Closed',
      site: 'https://lichess.org/b/g1',
      pgn: '[Event "Tata Steel"]\n[White "Carlsen, M."]\n[Black "Gukesh, D."]\n[Result "*"]\n\n1. e4 e5 2. Nf3 Nc6 *',
    };

    const chapter = buildBroadcastRepertoireChapter(game, 'b');
    expect(chapter.title).toBe('Carlsen, M. – Gukesh, D. (C84)');
    expect(chapter.side).toBe('b');
    expect(chapter.pgn).toContain('1. e4 e5 2. Nf3 Nc6');
    expect(chapter.notes).toContain('C84 · Ruy Lopez: Closed');
    expect(chapter.notes).toContain('Source: https://lichess.org/b/g1');

    const lastFen = extractBroadcastGameLastFen(game.pgn);
    expect(lastFen).toBe('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3');
    expect(extractBroadcastGameLastFen('   ')).toBeNull();
  });

  it('renders LiveBroadcastStrip, LiveBroadcastsModal, BroadcastAnalysisModal, and ChessBoardPanel with required controls and blindCalc guard', () => {
    const liveBroadcast = makeMockLiveBroadcastResult();

    // 1. LiveBroadcastStrip renders mini-boards, alerts, clocks, and 1-click cross-pillar buttons
    const stripHtml = renderToStaticMarkup(
      React.createElement(LiveBroadcastStrip, {
        lang: 'en',
        liveBroadcast,
        pieceSet: 'atelier',
        boardTheme: 'walnut',
        isCollapsed: false,
        onToggleCollapsed: vi.fn(),
        onOpenModal: vi.fn(),
      })
    );
    expect(stripHtml).toContain('data-testid="live-broadcast-strip"');
    expect(stripHtml).toContain('LIVE NDJSON');
    expect(stripHtml).toContain('Alerts (2)');
    expect(stripHtml).toContain('Eval Swing');
    expect(stripHtml).toContain('Time Trouble');
    expect(stripHtml).toContain('grid-cols-8');
    expect(stripHtml).toContain('0:00:45');
    expect(stripHtml).toContain('Save to Repertoire');
    expect(stripHtml).toContain('Open in Horizon Minimax');
    expect(stripHtml).toContain('Save to Database');

    // 2. LiveBroadcastsModal preserves E2E selectors, source tabs, and sibling cross-pillar buttons (never nested inside primary <button>)
    const modalHtml = renderToStaticMarkup(
      React.createElement(LiveBroadcastsModal, {
        lang: 'en',
        liveBroadcast,
        onClose: vi.fn(),
      })
    );
    expect(modalHtml).toContain('Lichess Broadcasts');
    expect(modalHtml).toContain('Custom PGN URL');
    expect(modalHtml).toContain('DGT LiveChess (games.pgn)');
    for (const testId of [
      'broadcast-tour-search',
      'broadcast-tour-remote-search',
      'broadcast-tour-status',
      'broadcast-round-select',
      'broadcast-game-search',
      'broadcast-game-result',
      'broadcast-game-sort',
    ]) {
      expect(modalHtml).toContain(`data-testid="${testId}"`);
    }
    const gridIdx = modalHtml.indexOf('sm:grid-cols-2');
    expect(gridIdx).toBeGreaterThan(-1);
    const gridChunk = modalHtml.slice(gridIdx);
    expect(gridChunk).toContain('Repertoire');
    expect(gridChunk).toContain('Horizon');
    expect(gridChunk).toContain('>DB<');
    // Ensure sibling cross-pillar buttons are NOT nested inside the primary Watch <button>
    const firstPrimaryCloseIdx = gridChunk.indexOf('</button>');
    expect(firstPrimaryCloseIdx).toBeGreaterThan(-1);
    expect(gridChunk.slice(0, firstPrimaryCloseIdx)).not.toContain('Save to Repertoire:');

    // 3. BroadcastAnalysisModal renders Time-Trouble Risk & "Why not X?" refutation buttons
    const pgn = '1. e4 { [%clk 0:04:00] } 1... f5 { [%clk 0:03:50] } 2. d3 { [%clk 0:00:40] } *';
    const tree = importPgnToTree(pgn)!;
    const line = getMainlineNodes(tree);
    const report = buildBroadcastAnalysisReport(
      tree,
      [
        { nodeId: line[0].id, fen: line[0].fen, bestMoveUci: 'e2e4', scoreCp: 20, scoreMate: null },
        { nodeId: line[1].id, fen: line[1].fen, bestMoveUci: 'e7e5', scoreCp: 25, scoreMate: null },
        {
          nodeId: line[2].id,
          fen: line[2].fen,
          bestMoveUci: 'e4f5',
          scoreCp: 240,
          scoreMate: null,
          wdl: [460, 120, 420],
          pvUci: ['e4f5', 'g8f6', 'd2d4'],
        },
        {
          nodeId: line[3].id,
          fen: line[3].fen,
          bestMoveUci: 'g8f6',
          scoreCp: -40,
          scoreMate: null,
          wdl: [450, 120, 430],
          pvUci: ['f5e4', 'd3e4', 'g8f6'],
        },
      ],
      DEFAULT_BROADCAST_ANALYSIS_CONFIG,
      'en'
    );
    const engines: EngineConfig[] = [
      {
        id: 'shamata',
        name: 'Shamata',
        path: 'shamata.exe',
        enabled: true,
        color: '#C99A5B',
        threads: 2,
        hash: 64,
        multiPv: 3,
      },
    ];
    const analysisModalHtml = renderToStaticMarkup(
      React.createElement(BroadcastAnalysisModal, {
        lang: 'en',
        engines,
        totalMoves: line.length,
        isRunning: false,
        progress: null,
        report,
        onStart: vi.fn(),
        onCancel: vi.fn(),
        onJumpToNode: vi.fn(),
        onShowRefutationArrows: vi.fn(),
        onClose: vi.fn(),
      })
    );
    expect(analysisModalHtml).toContain('data-testid="broadcast-time-trouble-section"');
    expect(analysisModalHtml).toContain('data-testid="broadcast-peak-risk-badge"');
    expect(analysisModalHtml).toContain(`data-testid="why-not-${line[3].id}"`);
    expect(analysisModalHtml).toContain(`data-testid="best-line-${line[3].id}"`);

    // 4. ChessBoardPanel renders liveClocks and gates refutationArrows behind !blindCalcMode
    const refutationArrows: BoardArrow[] = [
      { from: 'f5', to: 'e4', color: '#D15B5B', opacity: 0.9, width: 15, label: '1' },
      { from: 'd3', to: 'e4', color: '#D4A253', opacity: 0.85, width: 13, dashed: true, label: '2' },
    ];
    const baseBoardProps = {
      lang: 'en' as const,
      fen: line[3].fen,
      flipped: false,
      pieceSet: 'atelier' as const,
      boardTheme: 'walnut' as const,
      uiTheme: 'dark' as const,
      showEngineArrows: true,
      showXRay: false,
      telemetry: null,
      lastMove: { from: 'd2', to: 'd3' },
      engineArrows: [],
      threatArrow: null,
      isThreatMode: false,
      isAnalyzing: false,
      isAutoPlaying: false,
      evalCp: -40,
      evalMate: null,
      whiteName: 'Carlsen, M.',
      blackName: 'Gukesh, D.',
      opening: null,
      userArrows: [],
      userHighlights: [],
      playSession: null,
      liveClocks: { white: '0:00:40', black: '0:03:50', activeTurn: 'b' as const },
      refutationArrows,
      onClearRefutationArrows: vi.fn(),
      onPlayMove: vi.fn(),
      onUpdateUserShapes: vi.fn(),
      onStepStart: vi.fn(),
      onStepBack: vi.fn(),
      onStepForward: vi.fn(),
      onStepEnd: vi.fn(),
      onToggleAutoPlay: vi.fn(),
      onToggleXRay: vi.fn(),
      onToggleBlindCalc: vi.fn(),
      onFlipBoard: vi.fn(),
      onToggleThreat: vi.fn(),
      onToggleAnalysis: vi.fn(),
      onChangePieceSet: vi.fn(),
      onChangeBoardTheme: vi.fn(),
      onChangeUiTheme: vi.fn(),
      onToggleEngineArrows: vi.fn(),
    };

    const boardNormalHtml = renderToStaticMarkup(
      React.createElement(ChessBoardPanel, { ...baseBoardProps, blindCalcMode: false })
    );
    expect(boardNormalHtml).toContain('data-testid="live-clock-w"');
    expect(boardNormalHtml).toContain('0:00:40');
    expect(boardNormalHtml).toContain('data-testid="live-clock-b"');
    expect(boardNormalHtml).toContain('0:03:50');
    expect(boardNormalHtml).toContain('data-testid="clear-refutation-arrows"');
    expect(boardNormalHtml).toContain('>1</text>');
    expect(boardNormalHtml).toContain('>2</text>');

    const boardBlindHtml = renderToStaticMarkup(
      React.createElement(ChessBoardPanel, { ...baseBoardProps, blindCalcMode: true })
    );
    expect(boardBlindHtml).not.toContain('data-testid="clear-refutation-arrows"');
    expect(boardBlindHtml).not.toContain('>1</text>');
    expect(boardBlindHtml).not.toContain('>2</text>');
  });

  it('keeps useLiveBroadcast outside LiveBroadcastsModal and wires strip, clocks, and refutation arrows in App.tsx', () => {
    const modalSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/LiveBroadcastsModal.tsx'),
      'utf8'
    );
    const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

    expect(modalSource).not.toContain('setInterval(');
    expect(modalSource).not.toContain('streamBroadcastRound');
    expect(appSource).toContain('useLiveBroadcast(');
    expect(appSource).toContain('<LiveBroadcastStrip');
    expect(appSource).toContain('liveClocks');
    expect(appSource).toContain('refutationOverlay');
  });

  it('regression: streamBroadcastRound (pgn-stream) preserves all boards when Site is generic, omitted, or shared across a round', async () => {
    const pgnStreamPayload = [
      '[Event "Club Open"]\n[Site "Local"]\n[Round "1"]\n[White "Board1W"]\n[Black "Board1B"]\n[Result "*"]\n\n1. e4 *\n\n',
      '[Event "Club Open"]\n[Site "Local"]\n[Round "1"]\n[White "Board2W"]\n[Black "Board2B"]\n[Result "*"]\n\n1. d4 *\n\n',
    ].join('');

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(pgnStreamPayload));
        controller.close();
      },
    });

    let latestGames: BroadcastBoardGame[] = [];
    const res = await streamBroadcastRound('r-pgn-shared-site', {
      streamFormat: 'pgn-stream',
      fetchFn: async () =>
        new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'application/x-chess-pgn' },
        }),
      onGames: (games) => {
        latestGames = games;
      },
    });

    expect(res).toEqual({ ok: true, mode: 'pgn-stream' });
    expect(latestGames).toHaveLength(2);
    expect(latestGames.map((g) => `${g.white}-${g.black}`)).toEqual([
      'Board1W-Board1B',
      'Board2W-Board2B',
    ]);
  });

  it('regression: mergeLiveBroadcastPgnIntoTree preserves real headers against placeholder "?" overwrites and ignores 0-move snapshots when already ahead', () => {
    const initialPgn = [
      '[Event "Tata Steel"]',
      '[Site "https://lichess.org/b/1"]',
      '[Date "2026.12.20"]',
      '[Round "1"]',
      '[White "Carlsen, M."]',
      '[Black "Gukesh, D."]',
      '[Result "*"]',
      '',
      '1. e4 e5 *',
    ].join('\n');

    let tree = importPgnToTree(initialPgn)!;
    const tipId = getMainlineNodes(tree).slice(-1)[0].id;
    tree = navigateToNode(tree, tipId);

    // Partial update omitting Event/Site/Date/Round must not clobber real headers with "?" / "????.??.??"
    const partialUpdate = '[White "Carlsen, M."]\n[Black "Gukesh, D."]\n\n1. e4 e5 2. Nf3 *';
    const mergedPartial = mergeLiveBroadcastPgnIntoTree(tree, partialUpdate, {
      allowReplaceDifferentGame: false,
      lastBroadcastTipNodeId: tipId,
    });
    expect(mergedPartial.ok).toBe(true);
    expect(mergedPartial.tree.headers.Event).toBe('Tata Steel');
    expect(mergedPartial.tree.headers.Site).toBe('https://lichess.org/b/1');
    expect(mergedPartial.tree.headers.Date).toBe('2026.12.20');
    expect(mergedPartial.tree.headers.Round).toBe('1');

    // Transient 0-move "*" snapshot for the same game must not yank cursor or liveTipNodeId back to root
    const nextTipId = mergedPartial.liveTipNodeId;
    const zeroMoveSnapshot =
      '[Event "Tata Steel"]\n[Site "https://lichess.org/b/1"]\n[White "Carlsen, M."]\n[Black "Gukesh, D."]\n[Result "*"]\n\n*';
    const afterEmpty = mergeLiveBroadcastPgnIntoTree(mergedPartial.tree, zeroMoveSnapshot, {
      allowReplaceDifferentGame: false,
      lastBroadcastTipNodeId: nextTipId,
    });
    expect(afterEmpty.tree.currentNodeId).toBe(nextTipId);
    expect(afterEmpty.liveTipNodeId).toBe(nextTipId);
  });

  it('regression: BroadcastPgnFileWatcher honors stop() called while start() is awaiting initial read', async () => {
    const dir = createTempDir('shamata-dgt-race-');
    const pgnPath = path.join(dir, 'games.pgn');
    fs.writeFileSync(
      pgnPath,
      '[Event "DGT"]\n[White "A"]\n[Black "B"]\n[Result "*"]\n\n1. e4 *\n',
      'utf-8'
    );

    const watcher = new BroadcastPgnFileWatcher();
    const updates: string[] = [];
    const startPromise = watcher.start(pgnPath, (payload) => {
      updates.push(payload.pgnText);
    });
    watcher.stop();
    const startRes = await startPromise;

    expect(startRes.ok).toBe(false);
    expect(watcher.getWatchedFilePath()).toBeNull();
    expect(updates).toHaveLength(0);
    watcher.stop();
  });
});
