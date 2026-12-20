import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersistentDatabaseEngine } from '../../../electron/databaseEngine';
import { LiveBroadcastStrip } from '../../components/LiveBroadcastStrip';
import {
  OpeningExplorerStrip,
  computePerformanceElo,
} from '../../components/OpeningExplorerStrip';
import { PlaySparPanel } from '../../components/PlaySparPanel';
import { PreparationPanel } from '../../components/PreparationPanel';
import type { UseLiveBroadcastResult } from '../../hooks/useLiveBroadcast';
import type {
  PlayerRatingLedger,
  PlaySession,
  PositionMoveStat,
} from '../../types/chess';
import { INITIAL_FEN } from '../chessRules';
import { computeBroadcastAlerts, type BroadcastBoardGame } from '../liveBroadcasts';
import { parseMultiGamePgnDatabase, queryDatabaseByPosition } from '../pgnDatabase';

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
      // ignore cleanup errors on Windows
    }
  }
});

const SAMPLE_PGN_GM = [
  '[Event "Classic Match"]',
  '[Date "2018.04.12"]',
  '[White "PlayerA"]',
  '[Black "PlayerB"]',
  '[WhiteElo "2550"]',
  '[BlackElo "2530"]',
  '[Result "1-0"]',
  '',
  '1. e4 e5 2. Nf3 Nc6 1-0',
  '',
  '[Event "Club Open"]',
  '[Date "2015.09.01"]',
  '[White "ClubW"]',
  '[Black "ClubB"]',
  '[WhiteElo "1920"]',
  '[BlackElo "1940"]',
  '[Result "0-1"]',
  '',
  '1. d4 d5 2. c4 e6 0-1',
].join('\n');

const SAMPLE_PGN_TWIC = [
  '[Event "TWIC Elite"]',
  '[Date "2024.11.03"]',
  '[White "GM One"]',
  '[Black "GM Two"]',
  '[WhiteElo "2710"]',
  '[BlackElo "2690"]',
  '[Result "1/2-1/2"]',
  '',
  '1. e4 c5 2. Nf3 d6 1/2-1/2',
  '',
  '[Event "TWIC Amateur"]',
  '[Date "????.??.??"]',
  '[White "Ama W"]',
  '[Black "Ama B"]',
  '[WhiteElo "2050"]',
  '[BlackElo "2050"]',
  '[Result "1-0"]',
  '',
  '1. e4 c5 2. Nc3 Nc6 1-0',
].join('\n');

function makeRatingLedger(): PlayerRatingLedger {
  return {
    currentElo: 1850,
    peakElo: 1900,
    ratedGamesCount: 12,
    wins: 6,
    draws: 3,
    losses: 3,
    whiteWins: 3,
    whiteDraws: 2,
    whiteLosses: 1,
    blackWins: 3,
    blackDraws: 1,
    blackLosses: 2,
    streak: 1,
    history: [],
  };
}

function makeMockLiveBroadcast(games: BroadcastBoardGame[]): UseLiveBroadcastResult {
  return {
    sourceKind: 'lichess',
    setSourceKind: vi.fn(),
    tournaments: [
      {
        id: 't1',
        name: 'Tata Steel Masters',
        rounds: [{ id: 'r1', name: 'Round 1', ongoing: true }],
      },
    ],
    remoteTours: null,
    loadingList: false,
    searchingRemote: false,
    selectedTourId: 't1',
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
    activeGameId: games[0]?.id ?? null,
    followLive: true,
    setFollowLive: vi.fn(),
    autoSyncMainBoard: true,
    setAutoSyncMainBoard: vi.fn(),
    streamMode: 'ndjson',
    lastUpdatedAt: 1700000000000,
    loadingGames: false,
    error: null,
    liveClocks: { white: '0:15:00', black: '0:02:10', activeTurn: 'w' },
    alerts: computeBroadcastAlerts(games, undefined, 'en'),
    activeTournamentName: 'Tata Steel Masters',
    activeRoundName: 'Round 1',
    refreshActiveRound: vi.fn(async () => undefined),
    selectBroadcastGame: vi.fn(),
    sendGameToRepertoire: vi.fn(),
    sendGameToHorizon: vi.fn(),
    saveGameToDatabase: vi.fn(async () => undefined),
    stopBroadcastSession: vi.fn(async () => undefined),
  };
}

describe('Milestone M5: Opening Explorer, DB Position Filters & Cross-Pillar CTAs', () => {
  it('filters queryDatabaseByPosition by minElo and sourceName, extracts lastYear, and stays backward compatible without options', () => {
    const gmGames = parseMultiGamePgnDatabase(SAMPLE_PGN_GM, 100, 'GM Classics');
    const twicGames = parseMultiGamePgnDatabase(SAMPLE_PGN_TWIC, 100, 'TWIC 1500');
    const allGames = [...gmGames, ...twicGames];

    // 1. Backward compatible without options
    const unfiltered = queryDatabaseByPosition(allGames, INITIAL_FEN);
    expect(unfiltered.matchingGames).toHaveLength(4);
    const e4Stat = unfiltered.moveStats.find((s) => s.san === 'e4');
    expect(e4Stat).toBeDefined();
    expect(e4Stat?.games).toBe(3);
    expect(e4Stat?.lastYear).toBe(2024);

    const d4Stat = unfiltered.moveStats.find((s) => s.san === 'd4');
    expect(d4Stat?.games).toBe(1);
    expect(d4Stat?.lastYear).toBe(2015);

    // 2. minElo filter removes < 2200 games
    const highElo = queryDatabaseByPosition(allGames, INITIAL_FEN, { minElo: 2200 });
    expect(highElo.matchingGames).toHaveLength(2);
    expect(highElo.moveStats).toHaveLength(1);
    expect(highElo.moveStats[0].san).toBe('e4');
    expect(highElo.moveStats[0].games).toBe(2);
    expect(highElo.moveStats[0].avgElo).toBe(2620);
    expect(highElo.moveStats[0].lastYear).toBe(2024);

    // 3. sourceName filter isolates TWIC 1500
    const twicOnly = queryDatabaseByPosition(allGames, INITIAL_FEN, { sourceName: 'TWIC 1500' });
    expect(twicOnly.matchingGames).toHaveLength(2);
    expect(twicOnly.moveStats[0].games).toBe(2);
    expect(twicOnly.moveStats[0].lastYear).toBe(2024);

    // 4. Combined minElo + sourceName
    const combined = queryDatabaseByPosition(allGames, INITIAL_FEN, {
      minElo: 2400,
      sourceName: 'TWIC 1500',
    });
    expect(combined.matchingGames).toHaveLength(1);
    expect(combined.moveStats[0].games).toBe(1);
    expect(combined.moveStats[0].avgElo).toBe(2700);
    expect(combined.moveStats[0].lastYear).toBe(2024);
  });

  it('filters PersistentDatabaseEngine.queryPosition by minElo and sourceId and populates lastYear', async () => {
    const dir = createTempDir('shamata-m5-db-');
    const engine = new PersistentDatabaseEngine(dir);
    await engine.init(SAMPLE_PGN_GM);
    const added = await engine.addGamePgn(SAMPLE_PGN_TWIC, 'TWIC Capture');
    expect(added.ok).toBe(true);

    // No options (backward-compatible)
    const allRes = await engine.queryPosition(INITIAL_FEN);
    expect(allRes.matchingCount).toBe(4);
    expect(allRes.moveStats.find((s) => s.san === 'e4')?.lastYear).toBe(2024);

    // minElo filter
    const elo2400 = await engine.queryPosition(INITIAL_FEN, { minElo: 2400 });
    expect(elo2400.matchingCount).toBe(2);
    expect(elo2400.moveStats).toHaveLength(1);
    expect(elo2400.moveStats[0].games).toBe(2);
    expect(elo2400.moveStats[0].lastYear).toBe(2024);

    // sourceId filter (by id AND by name)
    const gmSourceOnly = await engine.queryPosition(INITIAL_FEN, {
      sourceId: 'builtin_gm_classics',
    });
    expect(gmSourceOnly.matchingCount).toBe(2);
    expect(gmSourceOnly.moveStats.find((s) => s.san === 'e4')?.lastYear).toBe(2018);
    expect(gmSourceOnly.moveStats.find((s) => s.san === 'd4')?.lastYear).toBe(2015);
  });

  it('computes expected Performance Elo for White and Black to move', () => {
    // 50% score -> equal to avgElo
    expect(
      computePerformanceElo(
        { games: 20, whiteWins: 5, draws: 10, blackWins: 5, avgElo: 2400 },
        'w'
      )
    ).toBe(2400);

    // White scoring 75% against 2400 -> +191 -> 2591
    const whitePerf = computePerformanceElo(
      { games: 20, whiteWins: 12, draws: 6, blackWins: 2, avgElo: 2400 },
      'w'
    );
    expect(whitePerf).toBe(2591);

    // Black scoring 75% when Black to move -> 2591
    const blackPerf = computePerformanceElo(
      { games: 20, whiteWins: 2, draws: 6, blackWins: 12, avgElo: 2400 },
      'b'
    );
    expect(blackPerf).toBe(2591);

    // Missing avgElo -> null
    expect(
      computePerformanceElo({ games: 5, whiteWins: 3, draws: 1, blackWins: 1 }, 'w')
    ).toBeNull();
  });

  it('renders OpeningExplorerStrip with filter chip, Perf/AvgElo/LastYear columns, and N < 10 low-sample dimming', () => {
    const moveStats: PositionMoveStat[] = [
      {
        san: 'e4',
        uci: 'e2e4',
        games: 42,
        whiteWins: 21,
        draws: 14,
        blackWins: 7,
        avgElo: 2450,
        lastYear: 2025,
      },
      {
        san: 'c4',
        uci: 'c2c4',
        games: 4,
        whiteWins: 2,
        draws: 1,
        blackWins: 1,
        avgElo: 2310,
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(OpeningExplorerStrip, {
        lang: 'en',
        fen: INITIAL_FEN,
        moveStats,
        sources: [
          { id: 's1', name: 'GM Classics' },
          { id: 's2', name: 'TWIC 1500' },
        ],
        selectedSource: 'all',
        minElo: 2200,
        onChangeSource: vi.fn(),
        onChangeMinElo: vi.fn(),
        onPlayMoveSan: vi.fn(),
      })
    );

    expect(html).toContain('data-testid="opening-explorer-strip"');
    expect(html).toContain('data-testid="opening-explorer-filter-chip"');
    expect(html).toContain('All Sources | Elo &gt;= 2200');
    expect(html).toContain('font-mono tabular-nums');
    expect(html).toContain('2450');
    expect(html).toContain('2025');
    expect(html).toContain('—'); // missing lastYear on c4

    // Low sample row (c4, N=4) is dimmed with opacity-50 and low-sample marker
    expect(html).toContain('data-testid="opening-explorer-row-c4"');
    expect(html).toContain('data-low-sample="true"');
    expect(html).toContain('opacity-50');
    expect(html).toContain('data-testid="opening-explorer-low-sample-c4"');
    expect(html).toContain('Low sample (N &lt; 10)');

    // Source selected + All Elo chip formatting
    const sourceHtml = renderToStaticMarkup(
      React.createElement(OpeningExplorerStrip, {
        lang: 'en',
        fen: INITIAL_FEN,
        moveStats,
        sources: [{ id: 's2', name: 'TWIC 1500' }],
        selectedSource: 's2',
        minElo: 0,
        onChangeSource: vi.fn(),
        onChangeMinElo: vi.fn(),
        onPlayMoveSan: vi.fn(),
      })
    );
    expect(sourceHtml).toContain('TWIC 1500 | All Elo');
  });

  it('mounts OpeningExplorerStrip inside PreparationPanel', () => {
    const games = parseMultiGamePgnDatabase(SAMPLE_PGN_TWIC, 50, 'TWIC 1500');
    const html = renderToStaticMarkup(
      React.createElement(PreparationPanel, {
        lang: 'en',
        fen: INITIAL_FEN,
        databaseGames: games,
        dbSources: [],
        dbTotalGames: games.length,
        dbImportProgress: null,
        polyglotBooks: [],
        savedGames: [],
        repertoire: [],
        srsStore: {},
        engines: [],
        activeDrill: null,
        onPlaySanMoveFromBook: vi.fn(),
        onLoadDatabaseGame: vi.fn(),
        onLoadDatabaseGameById: vi.fn(),
        onOpenDatabaseBrowser: vi.fn(),
        onOpenOpponentPrep: vi.fn(),
        onImportDatabasePgnFile: vi.fn(),
        onCancelDatabaseImport: vi.fn(),
        onRemoveDatabaseSource: vi.fn(),
        onAddPolyglotBook: vi.fn(),
        onRemovePolyglotBook: vi.fn(),
        onSaveCurrentToLibrary: vi.fn(),
        onDeleteLibraryGame: vi.fn(),
        onExportLibraryGamePgn: vi.fn(),
        onLoadRepertoireChapter: vi.fn(),
        onSaveCurrentTreeToRepertoire: vi.fn(),
        onDeleteRepertoireChapter: vi.fn(),
        onExportRepertoireChapterPgn: vi.fn(),
        onExportRepertoireChapterPdf: vi.fn(),
        onUpdateChapterFromCurrentTree: vi.fn(),
        onImportPgnToRepertoire: vi.fn(),
        onOpenRepertoireStudio: vi.fn(),
        onStartRepertoireDrill: vi.fn(),
        onScanRepertoireNovelties: vi.fn(async () => null),
        onStopRepertoireDrill: vi.fn(),
      })
    );

    expect(html).toContain('data-testid="opening-explorer-strip"');
    expect((html.match(/data-testid="opening-explorer-strip"/g) ?? []).length).toBe(1);
    expect(html).toContain('data-testid="opening-explorer-filter-chip"');
    expect(html).toContain('All Sources | All Elo');
  });

  it('renders 1-click Analyze in Studio CTA on PlaySparPanel (active & finished) and Analyze Story CTA on LiveBroadcastStrip', () => {
    const activeSession: PlaySession = {
      sessionId: 'spar-1',
      active: true,
      engineId: 'shamata',
      engineName: 'Shamata NNUE 0.2.1',
      playerColor: 'w',
      startFen: INITIAL_FEN,
      timeControl: { label: '10+5', initialSec: 600, incrementSec: 5 },
      whiteTimeMs: 590000,
      blackTimeMs: 600000,
      eloLimit: 2000,
      enginePace: 'normal',
      status: 'playing',
      engineThinking: false,
    };

    const activeSparHtml = renderToStaticMarkup(
      React.createElement(PlaySparPanel, {
        mode: 'sparring',
        lang: 'en',
        currentFen: INITIAL_FEN,
        engines: [],
        cloudEngines: [],
        playSession: activeSession,
        hintLoading: false,
        ratingLedger: makeRatingLedger(),
        engineMatch: null,
        hasOpeningBooks: false,
        onOpenRatingModal: vi.fn(),
        onStartPlaySession: vi.fn(),
        onRematch: vi.fn(),
        onExitToSetup: vi.fn(),
        onResignPlaySession: vi.fn(),
        onOfferDraw: vi.fn(),
        onTakebackPlayMove: vi.fn(),
        onForceEngineMoveNow: vi.fn(),
        onRequestHint: vi.fn(),
        onCoachTakeback: vi.fn(),
        onCoachPlayAnyway: vi.fn(),
        onSaveGamePgn: vi.fn(),
        onSaveGameToLibrary: vi.fn(),
        onSwitchToPostMortem: vi.fn(),
        onStartEngineMatch: vi.fn(),
        onTogglePauseMatchAfterGame: vi.fn(),
        onStopEngineMatch: vi.fn(),
        onExitEngineMatchToSetup: vi.fn(),
        onSelectMatchGame: vi.fn(),
        onExportMatchPgn: vi.fn(),
        onExportMatchPdf: vi.fn(),
      })
    );
    expect(activeSparHtml).toContain('data-testid="spar-next-step-analyze"');
    expect(activeSparHtml).toContain('Analyze in Studio');

    const finishedSparHtmlNl = renderToStaticMarkup(
      React.createElement(PlaySparPanel, {
        mode: 'sparring',
        lang: 'nl',
        currentFen: INITIAL_FEN,
        engines: [],
        cloudEngines: [],
        playSession: { ...activeSession, status: 'checkmate', winner: 'w', reason: 'Checkmate' },
        hintLoading: false,
        ratingLedger: makeRatingLedger(),
        engineMatch: null,
        hasOpeningBooks: false,
        onOpenRatingModal: vi.fn(),
        onStartPlaySession: vi.fn(),
        onRematch: vi.fn(),
        onExitToSetup: vi.fn(),
        onResignPlaySession: vi.fn(),
        onOfferDraw: vi.fn(),
        onTakebackPlayMove: vi.fn(),
        onForceEngineMoveNow: vi.fn(),
        onRequestHint: vi.fn(),
        onCoachTakeback: vi.fn(),
        onCoachPlayAnyway: vi.fn(),
        onSaveGamePgn: vi.fn(),
        onSaveGameToLibrary: vi.fn(),
        onSwitchToPostMortem: vi.fn(),
        onStartEngineMatch: vi.fn(),
        onTogglePauseMatchAfterGame: vi.fn(),
        onStopEngineMatch: vi.fn(),
        onExitEngineMatchToSetup: vi.fn(),
        onSelectMatchGame: vi.fn(),
        onExportMatchPgn: vi.fn(),
        onExportMatchPdf: vi.fn(),
      })
    );
    expect(finishedSparHtmlNl).toContain('data-testid="spar-next-step-analyze"');
    expect(finishedSparHtmlNl).toContain('Analyseer in Studio');

    const broadcastGames: BroadcastBoardGame[] = [
      {
        id: 'bg-1',
        white: 'Carlsen, M.',
        black: 'Gukesh, D.',
        whiteElo: '2831',
        blackElo: '2783',
        result: '*',
        pgn: '[TimeControl "5400+30"]\n\n1. e4 { [%clk 1:29:30] } 1... e5 { [%clk 1:28:10] } *',
      },
    ];
    const stripEn = renderToStaticMarkup(
      React.createElement(LiveBroadcastStrip, {
        lang: 'en',
        liveBroadcast: makeMockLiveBroadcast(broadcastGames),
        pieceSet: 'atelier',
        boardTheme: 'walnut',
        isCollapsed: false,
        onToggleCollapsed: vi.fn(),
        onOpenModal: vi.fn(),
        onAnalyzeInStudio: vi.fn(),
        onAddToRepertoire: vi.fn(),
      })
    );
    expect(stripEn).toContain('data-testid="broadcast-next-step-analyze"');
    expect(stripEn).toContain('Analyze Story');

    const stripNl = renderToStaticMarkup(
      React.createElement(LiveBroadcastStrip, {
        lang: 'nl',
        liveBroadcast: makeMockLiveBroadcast(broadcastGames),
        pieceSet: 'atelier',
        boardTheme: 'walnut',
        isCollapsed: false,
        onToggleCollapsed: vi.fn(),
        onOpenModal: vi.fn(),
      })
    );
    expect(stripNl).toContain('data-testid="broadcast-next-step-analyze"');
    expect(stripNl).toContain('Analyseer Verhaal');
  });

  it('wires db:queryPosition options and lichessBot:selectBookBin in electron main & preload', () => {
    const mainSrc = fs
      .readFileSync(path.resolve(process.cwd(), 'electron/main.ts'), 'utf8')
      .replace(/\r\n/g, '\n');
    const preloadSrc = fs
      .readFileSync(path.resolve(process.cwd(), 'electron/preload.ts'), 'utf8')
      .replace(/\r\n/g, '\n');

    expect(mainSrc).toContain("ipcMain.handle(\n    'db:queryPosition'");
    expect(mainSrc).toContain('queryPosition(fen, options)');
    expect(mainSrc).toContain("'lichessBot:selectBookBin'");
    expect(mainSrc).toContain("openDialogWithHarness('lichessBot:selectBookBin'");
    expect(mainSrc).toContain("extensions: ['bin']");

    expect(preloadSrc).toContain(
      "dbQueryPosition: (fen: string, options?: { minElo?: number; sourceId?: string }) =>"
    );
    expect(preloadSrc).toContain("ipcRenderer.invoke('db:queryPosition', fen, options)");
    expect(preloadSrc).toContain(
      "selectBotBookBinFile: () => ipcRenderer.invoke('lichessBot:selectBookBin')"
    );
  });
});
