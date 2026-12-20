import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  decodeDatabaseCacheBuffer,
  encodeShdbCompressed,
  loadShdbV3Metadata,
  writeShdbV3File,
} from '../../../electron/binaryDbCodec';
import { PersistentDatabaseEngine } from '../../../electron/databaseEngine';
import {
  computeFallbackTwicIssues,
  CURATED_FREE_BOOKS,
  CURATED_FREE_ENGINES,
  extractZipEntries,
  fetchBufferWithTimeout,
  resolveSafeZipPath,
  selectEngineExecutable,
  selectWindowsEngineAsset,
} from '../../../electron/downloadHub';
import {
  isHubBookInstalled,
  isHubEngineInstalled,
  isHubPgnInstalled,
} from '../downloadHubMatch';
import { MATERIAL_PATTERN_FLAGS } from '../../../electron/pgnFastIndexer';
import { BOARD_THEMES, PIECE_SETS } from '../../components/ChessPieces';
import {
  parseUciInfoLine,
  parseUciOptionLine,
  prettifyEngineName,
  probeUciEngine,
  scanDirectoryForUciEngines,
  UciMultiEngineManager,
} from '../../../electron/uciManager';
import type { EngineLiveState } from '../../types/chess';
import {
  buildFenFromBoardMap,
  createNullMoveFen,
  evaluateGameEnd,
  extractPawnStructureKey,
  INITIAL_FEN,
  playMoveOnFen,
  playUciOnFen,
  uciPvToSan,
  validateCustomFenDetailed,
} from '../chessRules';
import {
  addMoveToTree,
  createEmptyGameTree,
  exportTreeToPgn,
  getMainlineNodes,
  importPgnToTree,
  promoteVariation,
  stepBackward,
} from '../gameTree';
import {
  parseChessDbResponse,
  parseLichessCloudResponse,
  selectMoveFromCloudLines,
} from '../cloudEngine';
import { computeEngineDisagreement, computePositionSharpness } from '../gmMetrics';
import { HELP_MANUAL_CHAPTERS } from '../helpContent';
import {
  mergeHorizonBranches,
  parseHorizonProject,
  restoreHorizonProjectTree,
  runHorizonTreeExploration,
  serializeHorizonProject,
} from '../horizonExplorer';
import {
  buildGameAnalysisPdfHtml,
  buildOpponentScoutingPdfHtml,
} from '../pdfExport';
import {
  buildPrefixTreeToNode,
  buildSrsDrillQueue,
  computeChapterSrsSummary,
  extractChapterLineSummaries,
  extractChapterLineSummariesWithMeta,
  extractNoveltyScanPositions,
  extractNoveltyScanPositionsWithMeta,
  extractPromotionFromUci,
  extractRepertoireDecisionNodes,
  mergePgnIntoTree,
  recordSrsReview,
  resetChapterSrsProgress,
} from '../repertoireSrs';
import { PolyglotBookManager } from '../../../electron/polyglotBook';
import {
  buildOfflineTablebaseFallback,
  countPiecesInFen,
  isTablebaseEligible,
  parseLichessTablebaseResponse,
} from '../tablebase';
import { TRANSLATIONS } from '../i18n';
import { detectOpeningForFenSequence } from '../openings';
import { analyzePositionTelemetry } from '../positionTelemetry';
import {
  filterAndSortDatabaseGames,
  parseMultiGamePgnDatabase,
  queryDatabaseByPawnStructure,
  queryDatabaseByPosition,
} from '../pgnDatabase';
import { BUILTIN_GM_DATABASE_PGN, FEATURED_STUDY_PGN } from '../sampleGames';

describe('Shamata Chess Core & Grandmaster Suite', () => {
  it('speelt zetten inclusief standaard rokade en genereert geldige SAN & UCI', () => {
    let fen = INITIAL_FEN;
    for (const [from, to] of [
      ['e2', 'e4'],
      ['e7', 'e5'],
      ['g1', 'f3'],
      ['b8', 'c6'],
      ['f1', 'c4'],
      ['g8', 'f6'],
    ]) {
      const res = playMoveOnFen(fen, from, to);
      expect(res).not.toBeNull();
      fen = res!.fen;
    }

    const castle = playMoveOnFen(fen, 'e1', 'g1');
    expect(castle).not.toBeNull();
    expect(castle!.san).toBe('O-O');
    expect(castle!.uci).toBe('e1g1');
  });

  it('maakt null-move dreigings-FEN en converteert UCI PV naar SAN tokens', () => {
    const afterE4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!;
    const nullFen = createNullMoveFen(afterE4.fen);
    expect(nullFen).not.toBeNull();
    expect(nullFen!.split(' ')[1]).toBe('w');

    const pv = uciPvToSan(INITIAL_FEN, ['e2e4', 'c7c5', 'g1f3', 'd7d6']);
    expect(pv.sanMoves).toEqual(['e4', 'c5', 'Nf3', 'd6']);
    expect(pv.previewFens.length).toBe(4);
  });

  it('beheert geneste variatiebomen, zijlijn-promotie en PGN import/export', () => {
    let tree = createEmptyGameTree();
    tree = addMoveToTree(tree, 'e2', 'e4')!;
    const e4Id = tree.currentNodeId;
    tree = addMoveToTree(tree, 'e7', 'e5')!;
    tree = stepBackward(tree);
    expect(tree.currentNodeId).toBe(e4Id);

    // Voeg Siciliaans 1...c5 toe als zijlijn en promoot deze naar hoofdvariant
    tree = addMoveToTree(tree, 'c7', 'c5')!;
    const c5Id = tree.currentNodeId;
    expect(tree.nodes[e4Id].children.length).toBe(2);

    tree = promoteVariation(tree, c5Id);
    expect(tree.nodes[e4Id].children[0]).toBe(c5Id);

    // Importeer rijke GM-partij met geneste varianten en NAGs
    const kasparov = importPgnToTree(FEATURED_STUDY_PGN);
    expect(kasparov).not.toBeNull();
    expect(kasparov!.headers.White).toContain('Kasparov');
    const exported = exportTreeToPgn(kasparov!);
    expect(exported).toContain('Rxd4 $3');
    expect(exported).toContain('24... Kb6');
  });

  it('herkent ECO-openingen en zoekt zowel op exacte stelling als pionnenstructuur', () => {
    const db = parseMultiGamePgnDatabase(BUILTIN_GM_DATABASE_PGN);
    expect(db.length).toBeGreaterThanOrEqual(7);

    const startQuery = queryDatabaseByPosition(db, INITIAL_FEN);
    expect(startQuery.moveStats.length).toBeGreaterThan(0);

    const e4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!;
    const c5 = playMoveOnFen(e4.fen, 'c7', 'c5')!;
    const opening = detectOpeningForFenSequence([INITIAL_FEN, e4.fen, c5.fen]);
    expect(opening?.eco).toBe('B20');

    const pawnKey = extractPawnStructureKey(c5.fen);
    expect(pawnKey).toContain('e4');
    const pawnHits = queryDatabaseByPawnStructure(db, c5.fen);
    expect(pawnHits.length).toBeGreaterThan(0);
  });

  it('berekent scherpte / only-move druk en multi-engine meningsverschil en normaliseert UCI info', () => {
    // Zwart aan zet met score cp -80 => vanuit Wit perspectief +80!
    const parsed = parseUciInfoLine(
      'info depth 22 seldepth 31 multipv 1 score cp -80 wdl 120 580 300 nodes 1250000 nps 2100000 pv g8f6 b1c3',
      'b'
    );
    expect(parsed?.scoreCp).toBe(80);
    expect(parsed?.wdl).toEqual([300, 580, 120]);

    const sharp = computePositionSharpness([
      {
        multipv: 1,
        depth: 20,
        scoreCp: 35,
        scoreMate: null,
        wdl: [420, 210, 370],
        nodes: 1000,
        nps: 1000,
        timeMs: 100,
        uciMoves: ['d1d4'],
      },
      {
        multipv: 2,
        depth: 20,
        scoreCp: -210,
        scoreMate: null,
        nodes: 1000,
        nps: 1000,
        timeMs: 100,
        uciMoves: ['f4d6'],
      },
    ]);
    expect(sharp.isOnlyMove).toBe(true);

    const diff = computeEngineDisagreement([
      {
        engineId: 'sf',
        name: 'Stockfish',
        color: '#C99A5B',
        status: 'analyzing',
        fen: INITIAL_FEN,
        depth: 20,
        nodes: 100,
        nps: 100,
        lines: [
          {
            multipv: 1,
            depth: 20,
            scoreCp: 28,
            scoreMate: null,
            nodes: 100,
            nps: 100,
            timeMs: 50,
            uciMoves: ['e2e4'],
            sanMoves: ['e4'],
          },
        ],
      },
      {
        engineId: 'lc0',
        name: 'Leela',
        color: '#6FA3B8',
        status: 'analyzing',
        fen: INITIAL_FEN,
        depth: 12,
        nodes: 100,
        nps: 100,
        lines: [
          {
            multipv: 1,
            depth: 12,
            scoreCp: 34,
            scoreMate: null,
            nodes: 100,
            nps: 100,
            timeMs: 50,
            uciMoves: ['d2d4'],
            sanMoves: ['d4'],
          },
        ],
      },
    ]);
    expect(diff.hasDisagreement).toBe(true);
    expect(diff.bestMoveDiffers).toBe(true);
  });

  async function canRunExternalEngine(exePath: string, label: string): Promise<boolean> {
    const strict = process.env.SHAMATA_REQUIRE_EXTERNAL_ENGINES === '1';
    const probe = await probeUciEngine(exePath);
    if (probe.ok) return true;
    if (!strict) {
      console.warn(
        `[shamata.test] Skipping external engine test (${label}): ${probe.error ?? 'probe failed'}`
      );
      return false;
    }
    expect(probe.ok, probe.error).toBe(true);
    return true;
  }

  it('ontdekt en communiceert live met echte lokale UCI-engines (Stockfish / Lc0)', async () => {
    const enginesDir = 'C:\\Aquarium2021\\Data\\Engines';
    if (!fs.existsSync(enginesDir)) return;

    const strict = process.env.SHAMATA_REQUIRE_EXTERNAL_ENGINES === '1';
    const found = scanDirectoryForUciEngines(enginesDir);
    if (found.length === 0) {
      if (!strict) {
        console.warn(
          `[shamata.test] Skipping external engine test: no UCI engines scanned in ${enginesDir}`
        );
        return;
      }
      expect(found.length).toBeGreaterThan(0);
    }

    const stockfish = found.find((e) => e.name.toLowerCase().includes('stockfish'));
    if (!stockfish) {
      if (!strict) {
        console.warn('[shamata.test] Skipping external engine test: Stockfish not found in scan');
        return;
      }
      expect(stockfish).toBeDefined();
      return;
    }

    if (!(await canRunExternalEngine(stockfish.path, stockfish.name))) return;

    let latestStates: unknown[] = [];
    const manager = new UciMultiEngineManager((states) => {
      latestStates = states;
    });

    try {
      // Multi-move persistent sparring session with Stockfish (with Elo limit + move history)
      const afterE4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!;
      const moveRes1 = await manager.playSingleMove({
        sessionId: 'spar_test_1',
        enginePath: stockfish!.path,
        startFen: INITIAL_FEN,
        uciMoves: ['e2e4'],
        fen: afterE4.fen,
        movetimeMs: 450,
        eloLimit: 1900,
        isNewGame: true,
      });
      expect(moveRes1.bestMove).toBeTruthy();
      expect(moveRes1.canceled).toBeFalsy();

      const afterReply1 = playUciOnFen(afterE4.fen, moveRes1.bestMove!)!;
      expect(afterReply1).not.toBeNull();
      const afterNf3 = playMoveOnFen(afterReply1.fen, 'g1', 'f3')!;
      expect(afterNf3).not.toBeNull();

      // Second consecutive move reuses warm persistent process!
      const moveRes2 = await manager.playSingleMove({
        sessionId: 'spar_test_1',
        enginePath: stockfish!.path,
        startFen: INITIAL_FEN,
        uciMoves: ['e2e4', moveRes1.bestMove!, 'g1f3'],
        fen: afterNf3.fen,
        movetimeMs: 450,
        eloLimit: 1900,
        isNewGame: false,
      });
      expect(moveRes2.bestMove).toBeTruthy();
      expect(playUciOnFen(afterNf3.fen, moveRes2.bestMove!)).not.toBeNull();

      // Test Lc0 sparring move too if present
      const lc0 = found.find((e) => e.name.toLowerCase().includes('leela'));
      const lc0Runnable = lc0 ? await canRunExternalEngine(lc0.path, lc0.name) : false;
      if (lc0 && lc0Runnable) {
        const lc0Move = await manager.playSingleMove({
          sessionId: 'spar_test_lc0',
          enginePath: lc0.path,
          startFen: INITIAL_FEN,
          uciMoves: ['d2d4'],
          fen: playMoveOnFen(INITIAL_FEN, 'd2', 'd4')!.fen,
          movetimeMs: 800,
          eloLimit: null,
          isNewGame: true,
        });
        expect(lc0Move.bestMove).toBeTruthy();
      }

      // Test parallelle multi-engine analyse (Stockfish + Leela indien aanwezig)
      const runnableEngines = [stockfish];
      if (lc0 && lc0Runnable && lc0.path !== stockfish.path) {
        runnableEngines.push(lc0);
      } else if (found.length > 1) {
        const extra = found.find((e) => e.path !== stockfish.path);
        if (extra && (await canRunExternalEngine(extra.path, extra.name))) {
          runnableEngines.push(extra);
        }
      }
      const activeConfigs = runnableEngines.slice(0, 2).map((eng, i) => ({
        id: `test_${i}`,
        name: eng.name,
        path: eng.path,
        enabled: true,
        color: '#C99A5B',
        threads: 1,
        hash: 64,
        multiPv: 2,
      }));

      manager.configureEngines(activeConfigs);
      manager.startAnalysis(INITIAL_FEN, false, 10);

      await new Promise((r) => setTimeout(r, 1400));
      expect(latestStates.length).toBe(activeConfigs.length);
    } finally {
      manager.disposeAll();
    }
  }, 30000);

  it('detecteert drievoudige herhaling en valideert eigen bordstellingen in de Stelling-editor', () => {
    const fens = [INITIAL_FEN];
    let cur = INITIAL_FEN;
    // Play Nf3 Nf6 Ng1 Ng8 twice to reach startpos 3 times
    for (let cycle = 0; cycle < 2; cycle++) {
      for (const [f, t] of [
        ['g1', 'f3'],
        ['g8', 'f6'],
        ['f3', 'g1'],
        ['f6', 'g8'],
      ]) {
        cur = playMoveOnFen(cur, f, t)!.fen;
        fens.push(cur);
      }
    }
    const end = evaluateGameEnd(fens);
    expect(end.isOver).toBe(true);
    expect(end.status).toBe('draw');
    expect(end.resultPgn).toBe('1/2-1/2');

    const customFen = buildFenFromBoardMap(
      {
        e1: { color: 'w', role: 'king' },
        d1: { color: 'w', role: 'queen' },
        e8: { color: 'b', role: 'king' },
      },
      'w',
      { K: false, Q: false, k: false, q: false }
    );
    expect(validateCustomFenDetailed(customFen).valid).toBe(true);

    // Invalid position without black king
    const badFen = buildFenFromBoardMap(
      { e1: { color: 'w', role: 'king' } },
      'w',
      { K: false, Q: false, k: false, q: false }
    );
    expect(validateCustomFenDetailed(badFen).valid).toBe(false);
  });

  it('berekent Stelling-Röntgen (hangende stukken, vrijpionnen, open lijnen) en draait Horizon IDeA Minimax', async () => {
    // Stelling met een hangend zwart paard op e5 (aangevallen door witte toren op e1), open e-lijn, en witte vrijpion op d6
    const tacticalFen = '4k3/pp3ppp/3P4/4n3/8/8/PP3PPP/4R1K1 w - - 0 1';
    const tel = analyzePositionTelemetry(tacticalFen)!;
    expect(tel).not.toBeNull();
    expect(tel.hangingSquares).toContain('e5');
    expect(tel.pawns.whitePassed).toContain('d6');
    expect(tel.openFiles).toContain('e');

    // Test Horizon Minimax met mock-evaluator (en indien Stockfish aanwezig, ook echt!)
    const startTree = createEmptyGameTree(tacticalFen);
    const mockRes = await runHorizonTreeExploration({
      tree: startTree,
      nodeId: 'root',
      enginePath: 'mock',
      topCandidates: 2,
      repliesPerCandidate: 2,
      movetimeMs: 100,
      evaluateTopLines: async ({ fen }) => {
        if (fen === tacticalFen) {
          return [
            { uciMove: 'e1e5', scoreCp: 480, scoreMate: null, pvUci: ['e1e5', 'e8d7'] },
            { uciMove: 'f2f4', scoreCp: 320, scoreMate: null, pvUci: ['f2f4', 'e8d7'] },
          ];
        }
        return [
          { uciMove: 'e8d7', scoreCp: 450, scoreMate: null, pvUci: ['e8d7'] },
          { uciMove: 'e8f8', scoreCp: 540, scoreMate: null, pvUci: ['e8f8'] },
        ];
      },
    });
    expect(mockRes.branches.length).toBe(2);
    expect(mockRes.branches[0].candidateSan).toBe('Rxe5+');
    // Black chooses minimizing reply (450 over 540)!
    expect(mockRes.branches[0].minimaxCp).toBe(450);
    expect(mockRes.updatedTree.nodes['root'].children.length).toBe(2);
  });

  it('parset alle UCI option-types (spin, check, combo, string, button) en heeft volledige EN/NL i18n-pariteit', () => {
    const spin = parseUciOptionLine('option name Threads type spin default 1 min 1 max 1024');
    expect(spin).toEqual({
      name: 'Threads',
      type: 'spin',
      defaultValue: 1,
      min: 1,
      max: 1024,
    });

    const check = parseUciOptionLine('option name UCI_ShowWDL type check default false');
    expect(check).toEqual({
      name: 'UCI_ShowWDL',
      type: 'check',
      defaultValue: false,
    });

    const combo = parseUciOptionLine(
      'option name Backend type combo default eigen var eigen var blas var onednn var multiplex'
    );
    expect(combo).toEqual({
      name: 'Backend',
      type: 'combo',
      defaultValue: 'eigen',
      vars: ['eigen', 'blas', 'onednn', 'multiplex'],
    });

    const strEmpty = parseUciOptionLine('option name SyzygyPath type string default <empty>');
    expect(strEmpty).toEqual({
      name: 'SyzygyPath',
      type: 'string',
      defaultValue: '',
    });

    const strFilled = parseUciOptionLine(
      'option name EvalFile type string default nn-1c0000000000.nnue'
    );
    expect(strFilled).toEqual({
      name: 'EvalFile',
      type: 'string',
      defaultValue: 'nn-1c0000000000.nnue',
    });

    const btn = parseUciOptionLine('option name Clear Hash type button');
    expect(btn).toEqual({
      name: 'Clear Hash',
      type: 'button',
    });

    // Verify EN & NL translation dictionaries and help chapters match in completeness
    expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(Object.keys(TRANSLATIONS.nl).sort());
    expect(HELP_MANUAL_CHAPTERS.en.length).toBeGreaterThanOrEqual(8);
    expect(HELP_MANUAL_CHAPTERS.en.length).toBe(HELP_MANUAL_CHAPTERS.nl.length);
  });

  it('probet echte lokale UCI-engines (Stockfish & Leela) voor naam, auteur en alle UCI-opties', async () => {
    const enginesDir = 'C:\\Aquarium2021\\Data\\Engines';
    if (!fs.existsSync(enginesDir)) return;

    const strict = process.env.SHAMATA_REQUIRE_EXTERNAL_ENGINES === '1';
    const found = scanDirectoryForUciEngines(enginesDir);
    if (found.length === 0) {
      if (!strict) {
        console.warn(
          `[shamata.test] Skipping external engine probe test: no UCI engines scanned in ${enginesDir}`
        );
        return;
      }
      expect(found.length).toBeGreaterThan(0);
    }

    const stockfish = found.find((e) => e.name.toLowerCase().includes('stockfish'));
    if (stockfish) {
      const sfProbe = await probeUciEngine(stockfish.path);
      if (!sfProbe.ok) {
        if (!strict) {
          console.warn(
            `[shamata.test] Skipping external engine probe test (${stockfish.name}): ${sfProbe.error ?? 'probe failed'}`
          );
          return;
        }
        expect(sfProbe.ok, sfProbe.error).toBe(true);
      }
      expect((sfProbe.detectedName ?? '').toLowerCase()).toContain('stockfish');
      const optNames = sfProbe.options.map((o) => o.name);
      expect(optNames).toContain('Threads');
      expect(optNames).toContain('Hash');
      expect(optNames).toContain('MultiPV');
      expect(optNames).toContain('SyzygyPath');
    }

    const lc0 = found.find((e) => e.name.toLowerCase().includes('leela'));
    if (lc0) {
      const lc0Probe = await probeUciEngine(lc0.path);
      if (!lc0Probe.ok) {
        if (!strict) {
          console.warn(
            `[shamata.test] Skipping external engine probe test (${lc0.name}): ${lc0Probe.error ?? 'probe failed'}`
          );
          return;
        }
        expect(lc0Probe.ok, lc0Probe.error).toBe(true);
      }
      expect((lc0Probe.detectedName ?? '').toLowerCase()).toContain('lc0');
      expect(lc0Probe.options.length).toBeGreaterThan(10);
      expect(lc0Probe.options.some((o) => o.name === 'WeightsFile')).toBe(true);
    }
  }, 25000);

  it('filtert, sorteert en doorzoekt PGN-databases met alle criteria in de Database Browser', () => {
    const db = parseMultiGamePgnDatabase(BUILTIN_GM_DATABASE_PGN, 5000, 'GM Classics');
    expect(db.length).toBeGreaterThanOrEqual(8);
    expect(db[0].sourceName).toBe('GM Classics');
    expect(db[0].movesPreview).toBeTruthy();

    // Filter op speler + Elo + sorteren op Elo
    const carlsenGames = filterAndSortDatabaseGames(db, {
      scope: 'all',
      fen: INITIAL_FEN,
      query: 'Carlsen',
      result: 'all',
      minElo: 2800,
      ecoFilter: '',
      sourceName: 'all',
      sortBy: 'elo',
      sortDir: 'desc',
    });
    expect(carlsenGames.length).toBeGreaterThanOrEqual(2);
    expect(carlsenGames[0].whiteElo || carlsenGames[0].blackElo).toBeTruthy();

    // Filter op geannoteerde partijen (Kasparov-Topalov)
    const annotated = filterAndSortDatabaseGames(db, {
      scope: 'annotated',
      fen: INITIAL_FEN,
      query: '',
      result: '1-0',
      minElo: 0,
      ecoFilter: 'B07',
      sourceName: 'GM Classics',
      sortBy: 'moves',
      sortDir: 'desc',
    });
    expect(annotated.length).toBe(1);
    expect(annotated[0].white).toContain('Kasparov');
  });

  it('slaat geïmporteerde PGN-databases persistent op schijf op en doorzoekt ze direct en na herstart', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-db-test-'));
    try {
      const samplePgnFile = path.join(tmpDir, 'twic_sample.pgn');
      fs.writeFileSync(
        samplePgnFile,
        [
          '[Event "TWIC Test 1"]',
          '[Site "Online"]',
          '[Date "2026.01.05"]',
          '[White "Carlsen, Magnus"]',
          '[Black "Nakamura, Hikaru"]',
          '[Result "1-0"]',
          '[WhiteElo "2835"]',
          '[BlackElo "2795"]',
          '[ECO "C65"]',
          '',
          '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 4. d3 Bc5 1-0',
          '',
          '[Event "TWIC Test 2"]',
          '[Site "Online"]',
          '[Date "2026.01.06"]',
          '[White "Gukesh, Dommaraju"]',
          '[Black "Praggnanandhaa, R"]',
          '[Result "1/2-1/2"]',
          '[WhiteElo "2780"]',
          '[BlackElo "2758"]',
          '[ECO "D37"]',
          '',
          '1. d4 d5 2. c4 e6 3. Nf3 Nf6 4. Nc3 Be7 1/2-1/2',
          '',
        ].join('\n'),
        'utf-8'
      );

      const dbStoreDir = path.join(tmpDir, 'store');
      const engine1 = new PersistentDatabaseEngine(dbStoreDir);
      await engine1.init(BUILTIN_GM_DATABASE_PGN);

      const imported = await engine1.importPgnFile(samplePgnFile);
      expect(imported.ok).toBe(true);
      expect(imported.source?.gameCount).toBe(2);

      // Even if background worker is skipped in Vitest fallback or completed inline, query works immediately
      const carlsenRes = await engine1.queryGames({
        scope: 'all',
        fen: INITIAL_FEN,
        query: 'Carlsen',
        result: 'all',
        minElo: 2800,
        ecoFilter: '',
        sourceName: 'twic_sample.pgn',
        sortBy: 'index',
        sortDir: 'asc',
        offset: 0,
        limit: 20,
      });
      expect(carlsenRes.totalMatching).toBe(1);
      expect(carlsenRes.items[0].white).toContain('Carlsen');

      // Verify full PGN retrieval by ID
      const fullPgn = engine1.getGamePgn(carlsenRes.items[0].id);
      expect(fullPgn).toContain('1. e4 e5');

      // Verify offset/limit chunk queries used by virtual infinite scrolling
      const chunk2 = await engine1.queryGames({
        scope: 'all',
        fen: INITIAL_FEN,
        query: '',
        result: 'all',
        minElo: 0,
        ecoFilter: '',
        sourceName: 'twic_sample.pgn',
        sortBy: 'index',
        sortDir: 'asc',
        offset: 1,
        limit: 1,
      });
      expect(chunk2.totalMatching).toBe(2);
      expect(chunk2.items.length).toBe(1);
      expect(chunk2.items[0].white).toContain('Gukesh');

      // Wait briefly for position index fallback to complete and verify EPD position lookup (after 1. e4 e5 2. Nf3)
      const after2Nf3 = playMoveOnFen(
        playMoveOnFen(playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!.fen, 'e7', 'e5')!.fen,
        'g1',
        'f3'
      )!.fen;
      const posRes = await engine1.queryPosition(after2Nf3);
      expect(posRes.matchingCount).toBeGreaterThanOrEqual(1);
      expect(posRes.moveStats.some((m) => m.san === 'Nc6')).toBe(true);

      // Simulate full app restart by instantiating a brand new PersistentDatabaseEngine on same store dir
      const engine2 = new PersistentDatabaseEngine(dbStoreDir);
      await engine2.init(BUILTIN_GM_DATABASE_PGN);
      const persistedSources = engine2.listSources();
      expect(persistedSources.some((s) => s.name === 'twic_sample.pgn')).toBe(true);
      expect(engine2.getTotalGamesCount()).toBeGreaterThanOrEqual(10);

      // Remove custom database cleanly
      const customSrc = persistedSources.find((s) => s.name === 'twic_sample.pgn')!;
      const removed = engine2.removeSource(customSrc.id);
      expect(removed.ok).toBe(true);
      expect(engine2.listSources().some((s) => s.id === customSrc.id)).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }, 15000);

  it('houdt Stockfish en Leela beide actief bij snel opeenvolgend navigeren (multi-engine stop/start race)', async () => {
    const enginesDir = 'C:\\Aquarium2021\\Data\\Engines';
    if (!fs.existsSync(enginesDir)) return;

    const strict = process.env.SHAMATA_REQUIRE_EXTERNAL_ENGINES === '1';
    const found = scanDirectoryForUciEngines(enginesDir);
    if (found.length === 0) {
      if (!strict) {
        console.warn(
          `[shamata.test] Skipping multi-engine race test: no UCI engines scanned in ${enginesDir}`
        );
        return;
      }
      expect(found.length).toBeGreaterThan(0);
    }

    const stockfish = found.find((e) => e.name.toLowerCase().includes('stockfish'));
    const lc0 = found.find((e) => e.name.toLowerCase().includes('leela'));
    if (!stockfish || !lc0) return;

    if (!(await canRunExternalEngine(stockfish.path, stockfish.name))) return;
    if (!(await canRunExternalEngine(lc0.path, lc0.name))) return;

    let latestStates: EngineLiveState[] = [];
    const manager = new UciMultiEngineManager((states) => {
      latestStates = states;
    });

    try {
      manager.configureEngines([
        {
          id: 'sf_race',
          name: stockfish.name,
          path: stockfish.path,
          enabled: true,
          color: '#E5A95D',
          threads: 1,
          hash: 64,
          multiPv: 1,
        },
        {
          id: 'lc0_race',
          name: lc0.name,
          path: lc0.path,
          enabled: true,
          color: '#67B8DE',
          threads: 1,
          hash: 64,
          multiPv: 1,
        },
      ]);

      const fens = [
        INITIAL_FEN,
        'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
        'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
        'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
      ];

      // Rapidly fire searches while backing up & stepping forward across moves
      for (const f of fens) {
        manager.startAnalysis(f, false, 18);
        await new Promise((r) => setTimeout(r, 55));
      }

      // Wait up to 4s until both engines report active PV lines on the final position
      const deadline = Date.now() + 4500;
      while (Date.now() < deadline) {
        const sfState = latestStates.find((s) => s.engineId === 'sf_race');
        const lc0State = latestStates.find((s) => s.engineId === 'lc0_race');
        if (
          sfState &&
          lc0State &&
          sfState.lines.length > 0 &&
          lc0State.lines.length > 0 &&
          sfState.depth >= 1 &&
          lc0State.depth >= 1
        ) {
          break;
        }
        await new Promise((r) => setTimeout(r, 120));
      }

      const sfFinal = latestStates.find((s) => s.engineId === 'sf_race');
      const lc0Final = latestStates.find((s) => s.engineId === 'lc0_race');
      expect(sfFinal?.status).not.toBe('error');
      expect(lc0Final?.status).not.toBe('error');
      expect(sfFinal?.lines.length ?? 0).toBeGreaterThanOrEqual(1);
      expect(lc0Final?.lines.length ?? 0).toBeGreaterThanOrEqual(1);
    } finally {
      manager.disposeAll();
    }
  }, 30000);

  it('draait Horizon Minimax over 3 lagen met multi-engine consensus en swing-detectie', async () => {
    const { runHorizonTreeExploration } = await import('../horizonExplorer');
    const tree = createEmptyGameTree(INITIAL_FEN);
    const seenEngines = new Set<string>();

    const out = await runHorizonTreeExploration({
      tree,
      nodeId: tree.rootId,
      engines: [
        { id: 'sf', name: 'Stockfish 19', path: 'sf.exe', color: '#C99A5B' },
        { id: 'lc0', name: 'Lc0', path: 'lc0.exe', color: '#6FA3B8' },
      ],
      treeDepth: 3,
      topCandidates: 2,
      repliesPerCandidate: 2,
      movetimeMs: 150,
      consensusMode: 'average',
      autoInsertToTree: true,
      evaluateTopLines: async ({ enginePath, fen }) => {
        seenEngines.add(enginePath);
        if (fen === INITIAL_FEN) {
          return [
            { uciMove: 'e2e4', scoreCp: enginePath === 'sf.exe' ? 30 : 20, scoreMate: null, pvUci: ['e2e4', 'e7e5'] },
            { uciMove: 'd2d4', scoreCp: enginePath === 'sf.exe' ? 80 : 60, scoreMate: null, pvUci: ['d2d4', 'd7d5'] },
          ];
        }
        // Simulate d2d4 getting refuted at ply 2 while e2e4 stays solid
        if (fen.includes('4P3')) {
          return [
            { uciMove: 'e7e5', scoreCp: 45, scoreMate: null, pvUci: ['e7e5', 'g1f3'] },
            { uciMove: 'c7c5', scoreCp: 50, scoreMate: null, pvUci: ['c7c5'] },
          ];
        }
        if (fen.includes('3P4')) {
          return [
            { uciMove: 'd7d5', scoreCp: -20, scoreMate: null, pvUci: ['d7d5', 'c2c4'] },
            { uciMove: 'g8f6', scoreCp: 10, scoreMate: null, pvUci: ['g8f6'] },
          ];
        }
        // Ply 3 replies
        return [
          { uciMove: 'g1f3', scoreCp: 42, scoreMate: null, pvUci: ['g1f3'] },
          { uciMove: 'c2c4', scoreCp: -15, scoreMate: null, pvUci: ['c2c4'] },
        ];
      },
    });

    expect(seenEngines.has('sf.exe')).toBe(true);
    expect(seenEngines.has('lc0.exe')).toBe(true);
    expect(out.nodesEvaluated).toBeGreaterThanOrEqual(6);
    expect(out.branches.length).toBe(2);
    // e4 overtakes d4 after Minimax back-propagation!
    expect(out.branches[0].candidateSan).toBe('e4');
    expect(out.branches[0].principalLineSan.length).toBeGreaterThanOrEqual(2);
    expect(out.branches[0].endFen).toBeTruthy();
    expect(out.branches[0].engineScores?.length).toBe(2);
    expect(out.branches[1].candidateSan).toBe('d4');
    expect(out.branches[1].swingCp).toBeLessThan(0);
  });

  it('berekent exacte Polyglot Zobrist keys en leest lokale .bin openingsboeken uit', async () => {
    const {
      computePolyglotZobrist,
      encodePolyglotKeyMove,
      PolyglotBookManager,
    } = await import('../../../electron/polyglotBook');

    // Canonical Polyglot spec test vectors
    expect(computePolyglotZobrist(INITIAL_FEN)).toBe(0x463b96181691fc9cn);
    const afterE4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!.fen;
    expect(computePolyglotZobrist(afterE4)).toBe(0x823c9b50fd114196n);

    // Write a tiny sorted 2-entry binary Polyglot book in temp dir and query it
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-book-'));
    try {
      const binPath = path.join(tmpDir, 'gm_test.bin');
      const e4Key = computePolyglotZobrist(INITIAL_FEN);
      const afterE4Key = computePolyglotZobrist(afterE4);
      const entries = [
        { key: e4Key, move: encodePolyglotKeyMove('e2e4'), weight: 500, learn: 0 },
        { key: e4Key, move: encodePolyglotKeyMove('d2d4'), weight: 300, learn: 0 },
        { key: afterE4Key, move: encodePolyglotKeyMove('c7c5'), weight: 450, learn: 0 },
      ].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : b.weight - a.weight));

      const buf = Buffer.alloc(entries.length * 16);
      entries.forEach((ent, i) => {
        const off = i * 16;
        buf.writeBigUInt64BE(ent.key, off);
        buf.writeUInt16BE(ent.move, off + 8);
        buf.writeUInt16BE(ent.weight, off + 10);
        buf.writeUInt32BE(ent.learn, off + 12);
      });
      fs.writeFileSync(binPath, buf);

      const mgr = new PolyglotBookManager(path.join(tmpDir, 'store'));
      const added = mgr.addBook(binPath);
      expect(added.ok).toBe(true);
      expect(added.book?.entryCount).toBe(3);

      const startHits = await mgr.queryPosition(INITIAL_FEN);
      expect(startHits.length).toBe(2);
      expect(startHits[0].san).toBe('e4');
      expect(startHits[0].percent).toBeGreaterThan(60);

      const replyHits = await mgr.queryPosition(afterE4);
      expect(replyHits.length).toBe(1);
      expect(replyHits[0].san).toBe('c5');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('stelt tegenstander-scoutingprofielen op en parset Cloud Engine evaluaties (Lichess & ChessDB)', async () => {
    const { parseChessDbResponse, parseLichessCloudResponse } = await import('../cloudEngine');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-scout-'));
    try {
      const pgnFile = path.join(tmpDir, 'scout.pgn');
      fs.writeFileSync(
        pgnFile,
        [
          '[Event "Open 1"]',
          '[Date "2026.02.01"]',
          '[White "AlphaGM"]',
          '[Black "RivalPlayer"]',
          '[Result "1-0"]',
          '[WhiteElo "2710"]',
          '[BlackElo "2640"]',
          '[ECO "B90"]',
          '[Opening "Sicilian Najdorf"]',
          '',
          '1. e4 c5 2. Nf3 d6 1-0',
          '',
          '[Event "Open 2"]',
          '[Date "2026.02.02"]',
          '[White "BetaGM"]',
          '[Black "RivalPlayer"]',
          '[Result "1-0"]',
          '[WhiteElo "2690"]',
          '[BlackElo "2642"]',
          '[ECO "B90"]',
          '[Opening "Sicilian Najdorf"]',
          '',
          '1. e4 c5 2. Nf3 d6 1-0',
          '',
        ].join('\n'),
        'utf-8'
      );

      const db = new PersistentDatabaseEngine(path.join(tmpDir, 'db'));
      await db.init();
      await db.importPgnFile(pgnFile);

      const players = db.listPlayers('Rival');
      expect(players.length).toBe(1);
      expect(players[0].games).toBe(2);

      const afterE4 = playMoveOnFen(INITIAL_FEN, 'e2', 'e4')!.fen;
      const dossier = await db.profileOpponent({
        playerName: 'RivalPlayer',
        color: 'b',
        currentFen: afterE4,
      });
      expect(dossier.totalGames).toBe(2);
      expect(dossier.losses).toBe(2);
      expect(dossier.ecoStats[0].eco).toBe('B90');
      expect(dossier.ecoStats[0].isVulnerability).toBe(true);
      expect(dossier.positionMoves[0].san).toBe('c5');

      const lichessState = parseLichessCloudResponse(
        { id: 'c1', name: 'Lichess', provider: 'lichess', enabled: true, color: '#93C5FD', multiPv: 2 },
        INITIAL_FEN,
        { depth: 44, knodes: 120000, pvs: [{ cp: 28, moves: 'e2e4 e7e5' }] }
      );
      expect(lichessState.depth).toBe(44);
      expect(lichessState.lines[0].scoreCp).toBe(28);

      // ChessDB returns side-to-move POV; for Black to move (+40 means +0.40 for Black => -40 White POV)
      const chessDbState = parseChessDbResponse(
        { id: 'c2', name: 'ChessDB', provider: 'chessdb', enabled: true, color: '#A7F3D0', multiPv: 2 },
        afterE4,
        { status: 'ok', moves: [{ uci: 'c7c5', score: 40 }] }
      );
      expect(chessDbState.lines[0].scoreCp).toBe(-40);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('selecteert spar-zetten uit Cloud Engine MultiPV-lijnen (topzet & Elo-variatie)', () => {
    // White-POV scores while it is Black's turn: +20 is best (-0.20 for Black), +32 is slightly worse, +250 is a blunder
    const sampleLines = [
      { multipv: 1, depth: 36, scoreCp: 20, scoreMate: null, nodes: 1000, nps: 0, timeMs: 0, uciMoves: ['c7c5'] },
      { multipv: 2, depth: 36, scoreCp: 32, scoreMate: null, nodes: 1000, nps: 0, timeMs: 0, uciMoves: ['e7e5'] },
      { multipv: 3, depth: 36, scoreCp: 250, scoreMate: null, nodes: 1000, nps: 0, timeMs: 0, uciMoves: ['g7g5'] },
    ];
    // Full strength / >= 2400 always selects the strongest #1 line even with high roll
    expect(selectMoveFromCloudLines(sampleLines, 'b', null, 0.99)).toBe('c7c5');
    expect(selectMoveFromCloudLines(sampleLines, 'b', 2500, 0.99)).toBe('c7c5');
    // At 1800 Elo (maxDrop = 96cp), c7c5 and e7e5 are valid candidates, while +250cp g7g5 is filtered out
    expect(selectMoveFromCloudLines(sampleLines, 'b', 1800, 0.1)).toBe('c7c5');
    expect(selectMoveFromCloudLines(sampleLines, 'b', 1800, 0.95)).toBe('e7e5');
  });

  it('codeert/decodeert SHDB v2 binaire database-caches en filtert op materiaalpatronen', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-shdb-'));
    try {
      // Sample game reaching a pure rook endgame (K+R+P vs K+R)
      const pgnFile = path.join(tmpDir, 'endgames.pgn');
      const rookEndgamePgn = `[Event "GM Endgame Study"]
[Site "Wijk aan Zee"]
[Date "2025.01.18"]
[White "Carlsen, M."]
[Black "Caruana, F."]
[WhiteElo "2832"]
[BlackElo "2805"]
[Result "1-0"]
[FEN "8/5pk1/6p1/8/3R4/6P1/5PK1/3r4 w - - 0 40"]
[SetUp "1"]

40. Rxd1 Kf6 41. Rd6+ Ke5 42. Rd7 Ke6 43. Ra7 f6 44. Kf3 Kf5 45. Ra5+ Ke6 46. Ke4 g5 1-0
`;
      fs.writeFileSync(pgnFile, rookEndgamePgn, 'utf-8');

      const db = new PersistentDatabaseEngine(path.join(tmpDir, 'db'));
      await db.init();
      await db.importPgnFile(pgnFile);

      // Verify binary SHDB v3 on-disk file was written and round-trips with zero in-RAM PGN blobs
      const cacheFiles = fs.readdirSync(path.join(tmpDir, 'db')).filter((f) => f.endsWith('.shdb'));
      expect(cacheFiles.length).toBeGreaterThanOrEqual(1);
      const pagedMeta = await loadShdbV3Metadata(path.join(tmpDir, 'db', cacheFiles[0]));
      expect(pagedMeta.length).toBe(1);
      expect(pagedMeta[0].pgn).toBe(''); // Kept out of V8 heap on disk!
      expect((pagedMeta[0].materialFlags ?? 0) & MATERIAL_PATTERN_FLAGS.ROOK_ENDGAME).not.toBe(0);

      // Re-init DB from disk (SHDB v3 paged mode) and verify O(1) disk PGN retrieval
      const dbPaged = new PersistentDatabaseEngine(path.join(tmpDir, 'db'));
      await dbPaged.init();
      const loadedId = (
        await dbPaged.queryGames({
          scope: 'all',
          fen: INITIAL_FEN,
          query: 'Carlsen',
          result: 'all',
          minElo: 0,
          ecoFilter: '',
          sourceName: 'all',
          sortBy: 'index',
          sortDir: 'asc',
          offset: 0,
          limit: 5,
        })
      ).items[0].id;
      const diskPgn = dbPaged.getGamePgn(loadedId);
      expect(diskPgn).toContain('Carlsen');

      // Direct v2 + v3 encode/decode sanity check
      const rawFull = decodeDatabaseCacheBuffer(
        fs.readFileSync(path.join(tmpDir, 'db', cacheFiles[0]))
      );
      const reEncodedV2 = encodeShdbCompressed(rawFull);
      const reDecodedV2 = decodeDatabaseCacheBuffer(reEncodedV2);
      expect(reDecodedV2[0].white).toBe('Carlsen, M.');

      const v3Temp = path.join(tmpDir, 'direct.shdb');
      writeShdbV3File(v3Temp, rawFull);
      const v3Paged = await loadShdbV3Metadata(v3Temp);
      expect(v3Paged[0].pgnLen).toBeGreaterThan(20);

      // Verify queryGames filters by materialPattern
      const rookRes = await db.queryGames({
        scope: 'all',
        fen: INITIAL_FEN,
        query: '',
        result: 'all',
        minElo: 0,
        ecoFilter: '',
        materialPattern: 'rook_endgame',
        sourceName: 'all',
        sortBy: 'index',
        sortDir: 'asc',
        offset: 0,
        limit: 50,
      });
      expect(rookRes.totalMatching).toBe(1);

      const oppBishopRes = await db.queryGames({
        scope: 'all',
        fen: INITIAL_FEN,
        query: '',
        result: 'all',
        minElo: 0,
        ecoFilter: '',
        materialPattern: 'opposite_bishops',
        sourceName: 'all',
        sortBy: 'index',
        sortDir: 'asc',
        offset: 0,
        limit: 50,
      });
      expect(oppBishopRes.totalMatching).toBe(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('herkent 7-mans eindspelstellingen en parset Syzygy Tablebase WDL/DTZ', () => {
    const lucenaFen = '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1';
    expect(countPiecesInFen(lucenaFen)).toBe(5);
    expect(isTablebaseEligible(lucenaFen)).toBe(true);
    expect(isTablebaseEligible(INITIAL_FEN)).toBe(false);

    const parsed = parseLichessTablebaseResponse(lucenaFen, {
      category: 'win',
      dtz: 19,
      dtm: 31,
      moves: [
        { uci: 'c1d1', san: 'Rd1+', category: 'loss', dtz: -18, dtm: -30, zeroing: false },
        { uci: 'c1c8', san: 'Rc8+', category: 'draw', dtz: 0, dtm: null, zeroing: false },
      ],
    });
    expect(parsed.category).toBe('win');
    expect(parsed.moves[0].san).toBe('Rd1+');
    // Opponent 'loss' after Rd1+ means 'win' for the mover
    expect(parsed.moves[0].category).toBe('win');
    expect(parsed.moves[0].dtz).toBe(18);
    expect(parsed.moves[1].category).toBe('draw');
  });

  it('extraheert alle repertoire-zijlijnen voor SRS-training en scant nieuwtjes/afwijkingen', async () => {
    const repPgn = '1. e4 c5 (1... e5 2. Nf3 Nc6 3. Bb5 a6) 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 *';
    const repTree = importPgnToTree(repPgn)!;
    const chapter = { id: 'rep_w', side: 'w' as const };
    const cards = extractRepertoireDecisionNodes(chapter, repTree);
    // Must cover both Sicilian mainline AND Ruy Lopez sideline decision points
    expect(cards.length).toBeGreaterThanOrEqual(7);
    expect(cards.some((c) => c.expectedSans.includes('Bb5'))).toBe(true);
    expect(cards.some((c) => c.expectedSans.includes('Be3'))).toBe(true);

    // Record a mistake on the first card and verify SRS prioritizes it first
    const now = 1_700_000_000_000;
    let store = recordSrsReview({}, cards[0].cardKey, true, now);
    store = recordSrsReview(store, cards[1].cardKey, false, now);
    const summary = computeChapterSrsSummary(chapter, repTree, store, now);
    expect(summary.lapsedCount).toBe(1);
    const queue = buildSrsDrillQueue(chapter, repTree, store, 'srs', now);
    expect(queue[0].cardKey).toBe(cards[1].cardKey);

    // Novelty scanner against a mini DB
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-nov-'));
    try {
      const pgnFile = path.join(tmpDir, 'theory.pgn');
      fs.writeFileSync(
        pgnFile,
        `[Event "Candidates"]
[Date "2025.04.10"]
[White "Gukesh"]
[Black "Nepo"]
[WhiteElo "2780"]
[BlackElo "2770"]
[Result "1/2-1/2"]

1. e4 c6 2. d4 d5 *
`,
        'utf-8'
      );
      const db = new PersistentDatabaseEngine(path.join(tmpDir, 'db'));
      await db.init();
      await db.importPgnFile(pgnFile);

      const scanNodes = extractNoveltyScanPositions(repTree, 'w');
      const scan = await db.scanRepertoireNovelties({ positions: scanNodes });
      // Opponent played 1...c6 in DB, which is NOT covered in our repertoire (only c5 and e5)
      expect(scan.uncoveredDeviations.some((d) => d.dbMoveSan === 'c6')).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('bewaart en hervat Horizon Minimax projecten inclusief handmatige tak-labels', () => {
    const projectJson = serializeHorizonProject({
      format: 'shamata-horizon-v1',
      savedAt: 1700000000000,
      title: 'Najdorf 6.Bg5 Prep',
      rootFen: INITIAL_FEN,
      config: {
        engineIds: ['sf'],
        topCandidates: 3,
        repliesPerCandidate: 2,
        treeDepth: 3,
        movetimeMs: 280,
        autoInsertToTree: true,
        consensusMode: 'average',
      },
      nodesEvaluated: 18,
      branches: [
        {
          candidateSan: 'e4',
          candidateUci: 'e2e4',
          directCp: 25,
          directMate: null,
          minimaxCp: 32,
          minimaxMate: null,
          swingCp: 7,
          bestReplySan: 'c5',
          principalLineSan: ['e4', 'c5'],
          principalLineUci: ['e2e4', 'c7c5'],
          endFen: INITIAL_FEN,
          tag: 'forced',
          note: 'Main tournament weapon',
        },
      ],
    });

    const loaded = parseHorizonProject(projectJson);
    expect(loaded).not.toBeNull();
    expect(loaded!.branches[0].tag).toBe('forced');
    expect(loaded!.branches[0].note).toBe('Main tournament weapon');

    const merged = mergeHorizonBranches(
      loaded!.branches,
      [
        {
          candidateSan: 'e4',
          candidateUci: 'e2e4',
          directCp: 30,
          directMate: null,
          minimaxCp: 38,
          minimaxMate: null,
          swingCp: 8,
          bestReplySan: 'c5',
          principalLineSan: ['e4', 'c5', 'Nf3'],
          principalLineUci: ['e2e4', 'c7c5', 'g1f3'],
          endFen: INITIAL_FEN,
        },
        {
          candidateSan: 'd4',
          candidateUci: 'd2d4',
          directCp: 22,
          directMate: null,
          minimaxCp: 24,
          minimaxMate: null,
          swingCp: 2,
          bestReplySan: 'Nf6',
          principalLineSan: ['d4', 'Nf6'],
          principalLineUci: ['d2d4', 'g8f6'],
          endFen: INITIAL_FEN,
        },
      ],
      'w'
    );
    expect(merged.length).toBe(2);
    expect(merged[0].candidateUci).toBe('e2e4');
    expect(merged[0].minimaxCp).toBe(38);
    expect(merged[0].tag).toBe('forced');
    expect(merged[0].note).toBe('Main tournament weapon');
  });

  it('herstelt de originele partij (PGN) en exacte zetpositie bij het laden van een Horizon-project', () => {
    const gmPgn = `[Event "Tata Steel"]
[White "Carlsen, M"]
[Black "Giri, A"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 *`;
    const gmTree = importPgnToTree(gmPgn)!;
    // Navigate to 2... Nc6
    const afterE4 = gmTree.nodes[gmTree.rootId].children[0];
    const afterE5 = gmTree.nodes[afterE4].children[0];
    const afterNf3 = gmTree.nodes[afterE5].children[0];
    const afterNc6 = gmTree.nodes[afterNf3].children[0];
    const rootFen = gmTree.nodes[afterNc6].fen;

    const projectJson = serializeHorizonProject({
      format: 'shamata-horizon-v1',
      savedAt: 1700000000000,
      title: 'Ruy Lopez Prep',
      rootFen,
      pgn: exportTreeToPgn(gmTree),
      rootNodeUciPath: ['e2e4', 'e7e5', 'g1f3', 'b8c6'],
      config: {
        engineIds: ['sf'],
        topCandidates: 3,
        repliesPerCandidate: 2,
        treeDepth: 3,
        movetimeMs: 280,
        autoInsertToTree: false,
        consensusMode: 'average',
      },
      nodesEvaluated: 12,
      branches: [],
    });

    const parsed = parseHorizonProject(projectJson)!;
    expect(parsed.pgn).toContain('Carlsen, M');
    expect(parsed.rootNodeUciPath).toEqual(['e2e4', 'e7e5', 'g1f3', 'b8c6']);

    const restored = restoreHorizonProjectTree(parsed);
    expect(restored.headers.White).toBe('Carlsen, M');
    expect(restored.nodes[restored.currentNodeId].fen).toBe(rootFen);
    // Original full mainline (including moves after 2... Nc6) is preserved
    const mainlineSans = getMainlineNodes(restored).slice(1).map((n) => n.san);
    expect(mainlineSans).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6']);
  });

  it('bouwt Repertoire prefix-context, offline Syzygy fallback en PDF-dossier HTML', () => {
    const repPgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 (3... Nf6 4. d3) 4. c3 *';
    const repTree = importPgnToTree(repPgn)!;
    const lineSummaries = extractChapterLineSummaries(repTree);
    expect(lineSummaries.length).toBe(2);

    const cards = extractRepertoireDecisionNodes({ id: 'rep1', side: 'w' }, repTree);
    const deepCard = cards.find((c) => c.expectedSans.includes('d3'));
    expect(deepCard).toBeDefined();

    // Prefix tree keeps 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 inside Move Tree & Notation!
    const prefixTree = buildPrefixTreeToNode(repTree, deepCard!.nodeId, 'SRS Drill: Italian');
    const prefixMain = Object.values(prefixTree.nodes).filter((n) => n.san);
    expect(prefixMain.length).toBe(6);

    const reset = resetChapterSrsProgress(
      { id: 'rep1' },
      { 'rep1|a': { cardKey: 'rep1|a', intervalDays: 3, easeFactor: 2.3, repetitions: 2, lapses: 0, dueAt: 10 }, 'rep2|b': { cardKey: 'rep2|b', intervalDays: 1, easeFactor: 2.3, repetitions: 1, lapses: 0, dueAt: 10 } }
    );
    expect(Object.keys(reset)).toEqual(['rep2|b']);

    // Offline Syzygy UCI fallback & PDF HTML
    const lucenaFen = '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1';
    const offlineTb = buildOfflineTablebaseFallback(lucenaFen, [
      { uciMove: 'c1d1', scoreCp: null, scoreMate: 12, pvUci: ['c1d1'] },
    ]);
    expect(offlineTb?.source).toBe('local-engine');
    expect(offlineTb?.moves[0].san).toBe('Rd1+');
    expect(offlineTb?.moves[0].category).toBe('win');

    const pdfHtml = buildGameAnalysisPdfHtml(repTree, INITIAL_FEN, 'nl');
    expect(pdfHtml).toContain('<svg');
    const scoutPdf = buildOpponentScoutingPdfHtml(
      {
        playerName: 'Topalov',
        totalGames: 10,
        asWhiteGames: 5,
        asBlackGames: 5,
        wins: 6,
        draws: 3,
        losses: 1,
        winPct: 60,
        drawPct: 30,
        lossPct: 10,
        avgPlayerElo: 2780,
        avgOpponentElo: 2740,
        ecoStats: [{ eco: 'B90', opening: 'Sicilian Najdorf', color: 'b', games: 4, wins: 1, draws: 1, losses: 2, scorePct: 38, isVulnerability: true, latestDate: '2024.01.01' }],
        positionMoves: [],
        recentGames: [],
      },
      INITIAL_FEN,
      'nl'
    );
    expect(scoutPdf).toContain('Topalov');
    expect(scoutPdf).toContain('B90');
  });

  it('pakt ZIP-archieven uit voor de Open-Source Download Hub en biedt alle 10 bordthema’s & 5 stukkensets', () => {
    expect(Object.keys(BOARD_THEMES).length).toBe(10);
    expect(BOARD_THEMES.custom).toBeDefined();
    expect(PIECE_SETS.length).toBe(8);
    expect(CURATED_FREE_BOOKS.length).toBeGreaterThanOrEqual(2);
    expect(CURATED_FREE_ENGINES.length).toBeGreaterThanOrEqual(9);
    expect(CURATED_FREE_BOOKS.length).toBeGreaterThanOrEqual(9);

    // Construct a minimal valid stored ZIP buffer with 1 .pgn entry and verify extractZipEntries
    const fileNameBuf = Buffer.from('test.pgn', 'utf-8');
    const contentBuf = Buffer.from('1. e4 e5 *', 'utf-8');
    const lfh = Buffer.alloc(30 + fileNameBuf.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0, 8); // stored
    lfh.writeUInt32LE(contentBuf.length, 18);
    lfh.writeUInt32LE(contentBuf.length, 22);
    lfh.writeUInt16LE(fileNameBuf.length, 26);
    fileNameBuf.copy(lfh, 30);

    const cdOffset = lfh.length + contentBuf.length;
    const cd = Buffer.alloc(46 + fileNameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 10); // stored
    cd.writeUInt32LE(contentBuf.length, 20);
    cd.writeUInt32LE(contentBuf.length, 24);
    cd.writeUInt16LE(fileNameBuf.length, 28);
    cd.writeUInt32LE(0, 42); // localHeaderOffset
    fileNameBuf.copy(cd, 46);

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10);
    eocd.writeUInt32LE(cd.length, 12);
    eocd.writeUInt32LE(cdOffset, 16);

    const zipBuf = Buffer.concat([lfh, contentBuf, cd, eocd]);
    const extracted = extractZipEntries(zipBuf);
    expect(extracted.length).toBe(1);
    expect(extracted[0].fileName).toBe('test.pgn');
    expect(extracted[0].data.toString('utf-8')).toBe('1. e4 e5 *');
  });

  it('genereert houtnerf-, marmer- en krant-oppervlakstijlen inclusief schuine zwart-wit strepen', async () => {
    const { BOARD_THEMES, BOARD_TEXTURES, getSquareSurfaceStyle } = await import(
      '../../components/ChessPieces'
    );
    expect(BOARD_TEXTURES.map((t) => t.id)).toEqual([
      'none',
      'wood',
      'marble',
      'linen',
      'slate',
      'newspaper',
    ]);
    expect(BOARD_THEMES.newspaper).toBeDefined();

    const newsDark = getSquareSurfaceStyle(BOARD_THEMES.newspaper, false, 'newspaper');
    expect(String(newsDark.backgroundImage ?? newsDark.background)).toContain(
      'repeating-linear-gradient(-45deg'
    );

    const woodDark = getSquareSurfaceStyle(BOARD_THEMES.mahogany, false, 'wood', 65, 1);
    expect(String(woodDark.backgroundImage ?? woodDark.background)).toContain('feTurbulence');
    expect(String(woodDark.backgroundImage ?? woodDark.background)).toContain('feDisplacementMap');
    expect(woodDark.boxShadow).toContain('inset');

    const marbleLightA = getSquareSurfaceStyle(BOARD_THEMES.slate, true, 'marble', 65, 1);
    const marbleLightB = getSquareSurfaceStyle(BOARD_THEMES.slate, true, 'marble', 65, 9);
    expect(String(marbleLightA.backgroundImage ?? marbleLightA.background)).toContain('feTurbulence');
    expect(String(marbleLightA.backgroundImage ?? marbleLightA.background)).toContain(
      'feDisplacementMap'
    );
    expect(marbleLightA.backgroundPosition).not.toBe(marbleLightB.backgroundPosition);
    expect(BOARD_THEMES.nordic.recommendedAccent).toBe('#5E9ED6');
  });

  it('parset SHAMATA_JSON v1 en v2-velden (tb_hit, headline, move_budget_ms, ponder_hit, pv, trades_queen) veilig', async () => {
    const { parseShamataStudioJson } = await import('../../../electron/uciManager');

    const v1Line =
      'info string SHAMATA_JSON {"live":true,"depth":6,"sharpness":42,"sharpness_label":"Balanced","obj_wdl":[320,520,160],"human_wdl":[350,480,170],"engine_move":"e2e4","human_move":"e2e4","candidates":[{"move":"e2e4","obj_cp":28,"practical_cp":25,"risk":18,"depth_jump":5,"opp_gap":12,"computer_move":true}]}';
    const v1 = parseShamataStudioJson(v1Line);
    expect(v1).not.toBeNull();
    expect(v1!.tb_hit).toBeUndefined();
    expect(v1!.move_budget_ms).toBeUndefined();
    expect(v1!.ponder_hit).toBeUndefined();
    expect(v1!.headline).toBeUndefined();
    expect(v1!.candidates[0].trades_queen).toBeUndefined();
    expect(v1!.candidates[0].pv).toBeUndefined();

    const v2Line =
      'info string SHAMATA_JSON {"live":false,"depth":12,"sharpness":74,"sharpness_label":"Sharp","obj_wdl":[610,310,80],"human_wdl":[540,320,140],"engine_move":"d1h5","human_move":"g1f3","human_mode":true,"style":"Attack","time_pressure":15,"eval_net":"gen11_c768.nnue","tb_hit":true,"move_budget_ms":1450,"ponder_hit":false,"headline":"Tactical queen sortie forces weakness","candidates":[{"move":"d1h5","obj_cp":135,"practical_cp":110,"risk":64,"fragility":48,"volatility_cp":35,"depth_jump":22,"own_gap":18,"opp_gap":95,"root_nodes":42000,"computer_move":true,"trades_queen":false,"pv":["d1h5","g7g6","h5e5"],"reason":"Direct king-side initiative"}]}';
    const v2 = parseShamataStudioJson(v2Line);
    expect(v2).not.toBeNull();
    expect(v2!.tb_hit).toBe(true);
    expect(v2!.move_budget_ms).toBe(1450);
    expect(v2!.ponder_hit).toBe(false);
    expect(v2!.headline).toBe('Tactical queen sortie forces weakness');
    expect(v2!.candidates[0].trades_queen).toBe(false);
    expect(v2!.candidates[0].pv).toEqual(['d1h5', 'g7g6', 'h5e5']);

    const malformedV2Line =
      'info string SHAMATA_JSON {"sharpness":50,"obj_wdl":[333,334,333],"human_wdl":[333,334,333],"engine_move":"e2e4","human_move":"e2e4","tb_hit":"yes","move_budget_ms":"fast","ponder_hit":1,"headline":"","candidates":[{"move":"e2e4","obj_cp":10,"practical_cp":10,"risk":10,"depth_jump":0,"opp_gap":0,"computer_move":true,"trades_queen":"no","pv":["e2e4",123,""]}]}';
    const malformed = parseShamataStudioJson(malformedV2Line);
    expect(malformed).not.toBeNull();
    expect(malformed!.tb_hit).toBeUndefined();
    expect(malformed!.move_budget_ms).toBeUndefined();
    expect(malformed!.ponder_hit).toBeUndefined();
    expect(malformed!.headline).toBeUndefined();
    expect(malformed!.candidates[0].trades_queen).toBeUndefined();
    expect(malformed!.candidates[0].pv).toEqual(['e2e4']);
  });

  it('parset SHAMATA_JSON, past Shamata-profielen toe en ontvangt live Studio-updates van shamata-0.15.0.exe', async () => {
    const { parseShamataStudioJson } = await import('../../../electron/uciManager');
    const {
      applyShamataProfile,
      buildDefaultShamataEngineConfig,
      SHAMATA_DEFAULT_EXE,
    } = await import('../shamataProfiles');
    const { buildShamataMoveStory } = await import('../shamataStory');

    const sampleLine =
      'info string SHAMATA_JSON {"live":true,"depth":6,"sharpness":78,"sharpness_label":"Critical / Knife-Edge","obj_wdl":[410,490,100],"human_wdl":[560,280,160],"engine_move":"b5c6","human_move":"b5a4","style":"Attack","time_pressure":20,"candidates":[{"move":"b5c6","obj_cp":86,"practical_cp":60,"risk":72,"depth_jump":45,"opp_gap":120,"computer_move":true,"reason":"Deep tactical justification"}]}';
    const parsed = parseShamataStudioJson(sampleLine);
    expect(parsed).not.toBeNull();
    expect(parsed!.sharpness).toBe(78);
    expect(parsed!.sharpness_label).toBe('Critical / Knife-Edge');
    expect(parsed!.engine_move).toBe('b5c6');
    expect(parsed!.human_move).toBe('b5a4');
    expect(parsed!.candidates[0].computer_move).toBe(true);

    const storyNl = buildShamataMoveStory(
      parsed!,
      'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
      'nl'
    );
    expect(storyNl.headline).toContain('Kritieke stelling');
    expect(storyNl.choiceSummary).toContain('Bxc6');
    expect(storyNl.choiceSummary).toContain('Ba4');
    expect(storyNl.candidateStories[0].summary).toContain('diepte 6');
    expect(storyNl.candidateStories[0].summary).toContain('Hoog risico');

    const { computeEngineDisagreement } = await import('../gmMetrics');
    const dis = computeEngineDisagreement(
      [
        {
          engineId: 'e1',
          name: 'Stockfish 19',
          color: '#C99A5B',
          status: 'analyzing',
          fen: INITIAL_FEN,
          depth: 22,
          nodes: 1000,
          nps: 1000,
          lines: [
            { multipv: 1, depth: 22, scoreCp: 85, scoreMate: null, nodes: 1000, nps: 1000, timeMs: 100, uciMoves: ['e2e4'], sanMoves: ['e4'] },
          ],
        },
        {
          engineId: 'e2',
          name: 'Leela Chess Zero (Lc0)',
          color: '#6FA3B8',
          status: 'analyzing',
          fen: INITIAL_FEN,
          depth: 14,
          nodes: 500,
          nps: 500,
          lines: [
            { multipv: 1, depth: 14, scoreCp: 20, scoreMate: null, nodes: 500, nps: 500, timeMs: 100, uciMoves: ['d2d4'], sanMoves: ['d4'] },
          ],
        },
      ],
      'nl'
    );
    expect(dis.hasDisagreement).toBe(true);
    expect(dis.reasoning).toBeTruthy();

    const bundledExe = path.join(process.cwd(), 'resources', 'engines', 'shamata.exe');
    expect(fs.existsSync(bundledExe)).toBe(true);

    const baseCfg = buildDefaultShamataEngineConfig(SHAMATA_DEFAULT_EXE);
    expect(baseCfg.customOptions?.HumanMode).toBe(true);
    expect(baseCfg.customOptions?.BroadcastJson).toBe(true);
    expect(baseCfg.customOptions?.Style).toBe('Practical');

    const studioCfg = applyShamataProfile(baseCfg, 'studio');
    expect(studioCfg.customOptions?.HumanMode).toBe(true);
    expect(studioCfg.customOptions?.BroadcastJson).toBe(true);
    expect(studioCfg.customOptions?.Style).toBe('Practical');

    const sparCfg = applyShamataProfile(baseCfg, 'sparring');
    expect(sparCfg.customOptions?.UCI_LimitStrength).toBe(true);
    expect(sparCfg.customOptions?.HumanMode).toBe(true);
    expect(sparCfg.customOptions?.BroadcastJson).toBe(true);
    expect(sparCfg.customOptions?.SparringFocus).toBe('TestTactics');

    const shamataExe = fs.existsSync(SHAMATA_DEFAULT_EXE) ? SHAMATA_DEFAULT_EXE : bundledExe;
    if (!fs.existsSync(shamataExe)) return;

    let probe = await probeUciEngine(shamataExe);
    if (!probe.ok) {
      probe = await probeUciEngine(shamataExe);
    }
    const isIllegalInstruction =
      !probe.ok && /3221225501|0xC000001D|STATUS_ILLEGAL_INSTRUCTION/i.test(probe.error ?? '');
    if (isIllegalInstruction) {
      const hint =
        'Bundled shamata.exe exited with 0xC000001D (STATUS_ILLEGAL_INSTRUCTION). Rebuild Shamata-NNUE with RUSTFLAGS="-C target-cpu=x86-64-v2".';
      if (process.env.CI === 'true') {
        console.warn(`[CI] Skipping live shamata.exe probe/analysis: ${hint}`);
        return;
      }
      throw new Error(`${probe.error} — ${hint}`);
    }
    expect(probe.ok, probe.error).toBe(true);
    expect((probe.detectedName ?? '').toLowerCase()).toContain('shamata');
    const optNames = probe.options.map((o) => o.name);
    for (const reqOpt of [
      'Threads',
      'Hash',
      'OwnBook',
      'SyzygyPath',
      'UCI_LimitStrength',
      'UCI_Elo',
      'HumanMode',
      'BroadcastJson',
      'UCI_ShowWDL',
      'Style',
      'SparringFocus',
      'TimePressure',
    ]) {
      expect(optNames).toContain(reqOpt);
    }

    let latestStates: Array<{
      engineId: string;
      status?: string;
      studioReport?: {
        live?: boolean;
        style?: string;
        sharpness: number;
        engine_move: string;
        human_move: string;
        candidates: unknown[];
      } | null;
      infoStrings?: string[];
    }> = [];
    let sawLiveReportBeforeBestmove = false;
    const manager = new UciMultiEngineManager((states) => {
      latestStates = states;
      const s = states.find((x) => x.engineId === baseCfg.id);
      if (s?.studioReport?.live) {
        sawLiveReportBeforeBestmove = true;
      }
    });
    try {
      // Omit customOptions to verify analysis always enforces HumanMode, BroadcastJson, and Style=Practical
      manager.configureEngines([
        {
          ...baseCfg,
          path: shamataExe,
          threads: 1,
          hash: 32,
          multiPv: 3,
          customOptions: {},
        },
      ]);
      manager.startAnalysis(
        'r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4',
        false,
        12
      );
      let st = latestStates.find((s) => s.engineId === baseCfg.id);
      for (let i = 0; i < 55; i++) {
        st = latestStates.find((s) => s.engineId === baseCfg.id);
        if (st?.studioReport && sawLiveReportBeforeBestmove && st.studioReport.candidates.length >= 1) {
          break;
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      expect(st).toBeDefined();
      expect(st?.studioReport).toBeTruthy();
      expect(st?.studioReport?.style).toBe('Practical');
      expect(st?.studioReport?.engine_move).toBeTruthy();
      expect(st?.studioReport?.human_move).toBeTruthy();
      expect(sawLiveReportBeforeBestmove).toBe(true);
      expect(st?.studioReport?.candidates.length).toBeGreaterThanOrEqual(1);
      expect((st?.infoStrings ?? []).length).toBeGreaterThanOrEqual(1);
    } finally {
      manager.disposeAll();
    }
  }, 20000);

  it('selecteert de juiste Windows-architectuur in Download Hub en geeft Shamata een hoofdletter', () => {
    const sfAssets = [
      { name: 'stockfish-windows-arm64-universal.zip' },
      { name: 'stockfish-windows-x86-64-universal.zip' },
      { name: 'stockfish-ubuntu-x86-64-avx2.tar' },
    ];
    const sfConfig = CURATED_FREE_ENGINES.find((e) => e.id === 'eng_stockfish');
    expect(sfConfig).toBeDefined();

    const pickedX64 = selectWindowsEngineAsset(sfAssets, sfConfig!.assetKeyword, 'x64');
    expect(pickedX64?.name).toBe('stockfish-windows-x86-64-universal.zip');

    const pickedArm64 = selectWindowsEngineAsset(sfAssets, sfConfig!.assetKeyword, 'arm64');
    expect(pickedArm64?.name).toBe('stockfish-windows-arm64-universal.zip');

    // Ook zonder keyword-match mag x64 nooit een arm64-binary kiezen (vanwege '64' in 'arm64')
    const pickedFallbackX64 = selectWindowsEngineAsset(sfAssets, 'nonexistent-keyword', 'x64');
    expect(pickedFallbackX64?.name).toBe('stockfish-windows-x86-64-universal.zip');

    expect(prettifyEngineName('shamata.exe')).toBe('Shamata');
  });

  it('auditeert en valideert alle PGN/FEN import- en export-edgecases (BOM, CRLF, FEN, ontbrekende headers, geneste varianten)', () => {
    // 1. UTF-8 BOM + CRLF + accented chars + comments + NAGs + nested variation
    const bomPgn =
      '\uFEFF[Event "Test Toernooi"]\r\n' +
      '[Site "Amsterdam, NL"]\r\n' +
      '[Date "2026.12.18"]\r\n' +
      '[White "Jansen, Jan"]\r\n' +
      '[Black "Grünfeld, Ernst"]\r\n' +
      '[Result "1-0"]\r\n\r\n' +
      '1. e4 e5 {Open spel} 2. Nf3! Nc6 3. Bb5 (3. Bc4 Bc5) 3... a6 4. Ba4 Nf6 1-0\r\n';
    const tree = importPgnToTree(bomPgn);
    expect(tree).not.toBeNull();
    expect(tree!.headers.White).toBe('Jansen, Jan');
    expect(tree!.headers.Black).toBe('Grünfeld, Ernst');
    expect(tree!.headers.Site).toBe('Amsterdam, NL');

    const exported = exportTreeToPgn(tree!);
    expect(exported).toContain('[Event "Test Toernooi"]');
    expect(exported).toContain('[Site "Amsterdam, NL"]');
    expect(exported).toContain('[Round "?"]');
    expect(exported).toContain('3. Bc4 Bc5');
    expect(exported).toContain('Open spel');
    expect(exported).toContain('$1');

    // 2. Round-trip with missing STR headers adds compliant defaults
    const minimalTree = createEmptyGameTree(INITIAL_FEN, {
      Event: '',
      Site: '',
      Date: '',
      Round: '',
      White: '',
      Black: '',
      Result: '',
    });
    const minimalPgn = exportTreeToPgn(minimalTree);
    expect(minimalPgn).toContain('[Event "?"]');
    expect(minimalPgn).toContain('[Site "?"]');
    expect(minimalPgn).toContain('[Date "????.??.??"]');
    expect(minimalPgn).toContain('[Result "*"]');

    // 3. Direct FEN with BOM imports cleanly and exports with SetUp "1" + FEN
    const fenStr = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const fenTree = importPgnToTree(`\uFEFF${fenStr}`);
    expect(fenTree).not.toBeNull();
    const fenExport = exportTreeToPgn(fenTree!);
    expect(fenExport).toContain('[SetUp "1"]');
    expect(fenExport).toContain(`[FEN "${fenStr}"]`);

    // 4. Empty input returns null cleanly
    expect(importPgnToTree('')).toBeNull();
    expect(importPgnToTree('   \uFEFF  ')).toBeNull();
  });

  it('valideert herbouwde HorizonMinimax: pat/mat terminal-detectie, mixed Mate+CP consensus, forbidden-exclusie en strikte FEN-validatie', async () => {
    const {
      combineEngineEvaluations,
      parseHorizonProject,
      runHorizonTreeExploration,
      sortHorizonBranches,
    } = await import('../horizonExplorer');

    // 1. Stalemate trap detection: White has Kb6, Qc7 vs Black Ka8; 1.Qb7# is mate, 1.Kc6?? is stalemate (0 cp!)
    const nearMateFen = 'k7/2Q5/1K6/8/8/8/8/8 w - - 0 1';
    const tree = createEmptyGameTree(nearMateFen);
    let leafEngineCalls = 0;

    const res = await runHorizonTreeExploration({
      tree,
      nodeId: tree.rootId,
      engines: [
        { id: 'e1', name: 'Shamata', path: 'shamata.exe', color: '#C99A5B' },
        { id: 'e2', name: 'Stockfish', path: 'sf.exe', color: '#6FA3B8' },
      ],
      treeDepth: 2,
      topCandidates: 2,
      repliesPerCandidate: 2,
      movetimeMs: 120,
      consensusMode: 'average',
      excludedCandidateUcis: ['c7c8'],
      evaluateTopLines: async ({ enginePath, fen }) => {
        if (fen === nearMateFen) {
          // Engine 1 proposes Qb7# and Kc6?? (stalemate), Engine 2 also proposes excluded Qc8#
          if (enginePath === 'shamata.exe') {
            return [
              { uciMove: 'c7c8', scoreCp: null, scoreMate: 1, pvUci: ['c7c8'] },
              { uciMove: 'c7b7', scoreCp: null, scoreMate: 1, pvUci: ['c7b7'] },
              { uciMove: 'b6c6', scoreCp: 900, scoreMate: null, pvUci: ['b6c6'] },
            ];
          }
          return [
            { uciMove: 'c7b7', scoreCp: null, scoreMate: 1, pvUci: ['c7b7'] },
            { uciMove: 'c7a7', scoreCp: null, scoreMate: 1, pvUci: ['c7a7'] },
          ];
        }
        leafEngineCalls += 1;
        return [];
      },
    });

    // Excluded move c7c8 must be skipped, and terminal mate/stalemate leaves require 0 leaf engine calls!
    expect(res.branches.some((b) => b.candidateUci === 'c7c8')).toBe(false);
    expect(leafEngineCalls).toBe(0);

    const mateBranch = res.branches.find((b) => b.candidateUci === 'c7b7');
    expect(mateBranch).toBeDefined();
    expect(mateBranch!.minimaxMate).toBeGreaterThan(0);
    expect(mateBranch!.engineScores?.length).toBe(2);

    const staleBranch = res.branches.find((b) => b.candidateUci === 'b6c6');
    if (staleBranch) {
      expect(staleBranch.minimaxCp).toBe(0);
      expect(staleBranch.minimaxMate).toBeNull();
      expect(staleBranch.swingCp).toBeLessThan(-500);
    }

    // 2. Mixed Mate + Centipawn bounded consensus (must not explode to 50000 cp)
    const mixed = combineEngineEvaluations(
      [
        { scoreCp: null, scoreMate: 3 },
        { scoreCp: 450, scoreMate: null },
      ],
      'w',
      'average'
    );
    expect(mixed.scoreMate).toBeNull();
    expect(mixed.scoreCp).toBeGreaterThan(450);
    expect(mixed.scoreCp!).toBeLessThanOrEqual(1620);

    // 3. Forbidden branches sort below valid candidates
    const sorted = sortHorizonBranches(
      [
        { ...res.branches[0], candidateSan: 'ForbiddenBest', minimaxCp: 500, minimaxMate: null, tag: 'forbidden' },
        { ...res.branches[0], candidateSan: 'ValidSecond', minimaxCp: 40, minimaxMate: null, tag: 'none' },
      ],
      'w'
    );
    expect(sorted[0].candidateSan).toBe('ValidSecond');
    expect(sorted[1].candidateSan).toBe('ForbiddenBest');

    // 4. Reject corrupted FEN in parseHorizonProject
    expect(
      parseHorizonProject(
        JSON.stringify({
          format: 'shamata-horizon-v1',
          rootFen: 'invalid-fen-string',
          branches: [],
        })
      )
    ).toBeNull();
  });

  it('berekent Shamata Spelers-Elo (FIDE 400-pt cap, dynamische K-factor), Adaptieve Elo en Blunder Coach drempels', async () => {
    const {
      computeAdaptiveTargetElo,
      computeExpectedScore,
      computeKFactor,
      createInitialRatingLedger,
      detectBlunderCoachDrop,
      recordRatedGameResult,
    } = await import('../eloRating');

    // FIDE 400-pt difference cap: +900 gap equals +400 gap expected score
    const exp400 = computeExpectedScore(1500, 1900);
    const exp900 = computeExpectedScore(1500, 2400);
    expect(exp900).toBeCloseTo(exp400, 6);
    expect(computeExpectedScore(1600, 1600)).toBeCloseTo(0.5, 6);

    // Dynamic K-factor progression: 40 (<10 games) -> 24 (10..29) -> 20 (>=30) -> 10 (>=2400)
    expect(computeKFactor(0, 1500)).toBe(40);
    expect(computeKFactor(9, 1500)).toBe(40);
    expect(computeKFactor(12, 1800)).toBe(24);
    expect(computeKFactor(35, 2100)).toBe(20);
    expect(computeKFactor(15, 2450)).toBe(10);

    // Record rated win against equal 1500 opponent (provisional K=40 -> +20 Elo)
    let ledger = createInitialRatingLedger(1500);
    const g1 = recordRatedGameResult(ledger, {
      opponentName: 'Shamata-NNUE',
      opponentElo: 1500,
      playerColor: 'w',
      result: 'win',
      plies: 42,
    });
    expect(g1.change.delta).toBe(20);
    expect(g1.updatedLedger.currentElo).toBe(1520);
    expect(g1.updatedLedger.peakElo).toBe(1520);
    expect(g1.updatedLedger.streak).toBe(1);
    ledger = g1.updatedLedger;

    // Adaptive opponent target Elo with -75 / 0 / +75 offsets
    expect(computeAdaptiveTargetElo(ledger.currentElo, -75)).toBe(1445);
    expect(computeAdaptiveTargetElo(ledger.currentElo, 0)).toBe(1520);
    expect(computeAdaptiveTargetElo(ledger.currentElo, 75)).toBe(1595);

    // Blunder Coach detection (from Black's perspective & winning-position suppression)
    const blkBlunder = detectBlunderCoachDrop({
      evalBeforeWhiteCp: -30, // Black slightly better (+30 for Black)
      evalAfterWhiteCp: 240, // White now +2.40 (-240 for Black -> 270 cp drop!)
      playerColor: 'b',
      sensitivity: 'blunders',
    });
    expect(blkBlunder.triggered).toBe(true);
    expect(blkBlunder.dropCp).toBe(270);

    const stillWinning = detectBlunderCoachDrop({
      evalBeforeWhiteCp: 1100,
      evalAfterWhiteCp: 800, // Dropped 300 cp, but White is still +8.00 winning -> do not nag!
      playerColor: 'w',
      sensitivity: 'mistakes',
    });
    expect(stillWinning.triggered).toBe(false);
  });

  it('berekent Engine Match statistieken (ΔElo, foutmarge, LOS %), adjudicatie en multi-game PGN export', async () => {
    const {
      checkMatchAdjudication,
      computeMatchStats,
      exportEngineMatchPgn,
      samplePairedBookOpening,
    } = await import('../engineMatch');

    const games = [
      { gameNumber: 1, whiteContender: 'A' as const, whiteName: 'A', blackName: 'B', result: '1-0' as const, winnerContender: 'A' as const, terminationReason: 'Mate', openingSummary: 'C50', plies: 60, durationMs: 4000, pgn: '[Event "M"]\n\n1. e4 e5 1-0' },
      { gameNumber: 2, whiteContender: 'B' as const, whiteName: 'B', blackName: 'A', result: '0-1' as const, winnerContender: 'A' as const, terminationReason: 'Resign', openingSummary: 'C50', plies: 54, durationMs: 3800, pgn: '[Event "M"]\n\n1. e4 e5 0-1' },
      { gameNumber: 3, whiteContender: 'A' as const, whiteName: 'A', blackName: 'B', result: '1/2-1/2' as const, winnerContender: 'draw' as const, terminationReason: 'Draw', openingSummary: 'D30', plies: 84, durationMs: 5100, pgn: '[Event "M"]\n\n1. d4 d5 1/2-1/2' },
      { gameNumber: 4, whiteContender: 'B' as const, whiteName: 'B', blackName: 'A', result: '1/2-1/2' as const, winnerContender: 'draw' as const, terminationReason: 'Draw', openingSummary: 'D30', plies: 88, durationMs: 5200, pgn: '[Event "M"]\n\n1. d4 d5 1/2-1/2' },
    ];
    const stats = computeMatchStats(games);
    expect(stats.pointsA).toBe(3);
    expect(stats.pointsB).toBe(1);
    expect(stats.scorePctA).toBe(75);
    expect(stats.eloDiffA).toBeGreaterThan(180);
    expect(stats.eloErrorMargin).toBeGreaterThan(0);
    expect(stats.losPctA).toBeGreaterThan(90);

    // Draw adjudication after ply 80 when 6 plies stay within +/- 10 cp
    const drawAdj = checkMatchAdjudication([5, -4, 8, 0, -9, 3], 84, {
      adjudicateDraw: true,
      adjudicateResign: true,
    });
    expect(drawAdj.adjudicated).toBe(true);
    expect(drawAdj.result).toBe('1/2-1/2');

    // Resign adjudication after ply 24 when 4 plies >= +750 cp
    const resignAdj = checkMatchAdjudication([760, 810, 845, 920], 30, {
      adjudicateDraw: true,
      adjudicateResign: true,
    });
    expect(resignAdj.adjudicated).toBe(true);
    expect(resignAdj.result).toBe('1-0');

    // Paired book opening sampler
    const sampled = await samplePairedBookOpening(
      INITIAL_FEN,
      2,
      async (fen) =>
        fen === INITIAL_FEN
          ? [{ uci: 'e2e4', san: 'e4', weight: 100, percent: 100, learn: 0, bookName: 'gm' }]
          : [{ uci: 'c7c5', san: 'c5', weight: 100, percent: 100, learn: 0, bookName: 'gm' }],
      () => 0.2
    );
    expect(sampled.sanMoves).toEqual(['e4', 'c5']);

    const multiPgn = exportEngineMatchPgn({
      matchId: 'm1',
      status: 'finished',
      pauseAfterCurrentGame: false,
      config: {} as never,
      currentGameNumber: 4,
      currentWhiteContender: 'B',
      pairedOpeningFen: INITIAL_FEN,
      pairedOpeningMovesUci: [],
      pairedOpeningMovesSan: [],
      games,
      telemetry: {} as never,
      startedAt: 0,
    });
    expect(multiPgn.split('[Event "M"]').length - 1).toBe(4);
  });

  it('ondersteunt variatieboom-promotie naar hoofdlijn, pad-breadcrumbs, vector-SVG PDF-rapporten en Lichess Bot challenge-filters', async () => {
    const {
      countSubtreeMoves,
      formatVariationCode,
      getActiveLineageInfo,
      promoteVariationToMainline,
    } = await import('../gameTree');
    const {
      SHAMATA_LOGO_PLACEHOLDER,
      buildGameAnalysisPdfHtml,
      buildRepertoirePdfHtml,
      renderMiniBoardSvgHtml,
    } = await import('../pdfExport');
    const {
      createDefaultLichessBotConfig,
      evaluateLichessChallenge,
      getLichessBotPresetPatch,
    } = await import('../lichessBotConfig');

    // 1. Variation codes & nested promotion to mainline
    expect(formatVariationCode('', 1)).toBe('A');
    expect(formatVariationCode('A', 2)).toBe('A2');
    expect(formatVariationCode('A2', 1)).toBe('A2a');

    const nestedPgn = '1. e4 e5 (1... c5 2. Nf3 d6 (2... Nc6 3. Bb5)) 2. Nf3 Nc6 *';
    let vTree = importPgnToTree(nestedPgn)!;
    const bb5Node = Object.values(vTree.nodes).find((n) => n.san === 'Bb5')!;
    vTree = { ...vTree, currentNodeId: bb5Node.id };

    const lineage = getActiveLineageInfo(vTree);
    expect(lineage.isInSideVariation).toBe(true);
    expect(lineage.forks.length).toBe(2);
    expect(lineage.forks[0].code).toBe('A');
    expect(lineage.forks[1].code).toBe('A1');
    expect(countSubtreeMoves(vTree, vTree.rootId)).toBeGreaterThanOrEqual(7);

    const promoted = promoteVariationToMainline(vTree, bb5Node.id);
    const newMainSans = getMainlineNodes(promoted)
      .slice(1)
      .map((n) => n.san);
    expect(newMainSans).toEqual(['e4', 'c5', 'Nf3', 'Nc6', 'Bb5']);

    // 2. Vector-SVG Chess Diagram & Branded PDF Dossiers (no Unicode chess glyphs!)
    const svg = renderMiniBoardSvgHtml(INITIAL_FEN, 200, {
      orientation: 'b',
      highlightSquares: ['e2', 'e4'],
    });
    expect(svg).toContain('<svg');
    expect(svg).toContain('<path');
    expect(svg).toContain('#F2D88F');
    expect(svg).not.toContain('♔');

    const gameHtml = buildGameAnalysisPdfHtml(vTree, INITIAL_FEN, 'nl');
    expect(gameHtml).toContain(SHAMATA_LOGO_PLACEHOLDER);
    expect(gameHtml).toContain('side-var');

    const repHtml = buildRepertoirePdfHtml(
      {
        id: 'r1',
        title: 'Najdorf Prep',
        side: 'b',
        eco: 'B90',
        pgn: nestedPgn,
        notes: 'Actief tegenspel op c-lijn.',
        updatedAt: Date.now(),
      },
      'nl'
    );
    expect(repHtml).toContain('Najdorf Prep');
    expect(repHtml).toContain('Zwart-perspectief');

    // 3. Lichess Bot Presets & Official Challenge Filter Decline Reasons
    const baseBotCfg = {
      ...createDefaultLichessBotConfig({ id: 'sh', name: 'Shamata', path: 'shamata.exe' }),
      ...getLichessBotPresetPatch('safe'),
      blacklist: ['bad_actor'],
      whitelist: ['trusted_gm'],
    };

    expect(
      evaluateLichessChallenge(
        {
          challengerName: 'bad_actor',
          challengerRating: 1800,
          isChallengerBot: false,
          variantKey: 'standard',
          rated: false,
          speed: 'blitz',
          initialSec: 180,
          incrementSec: 2,
        },
        baseBotCfg,
        { activeGamesCount: 0, pauseNewChallenges: false }
      ).declineReason
    ).toBe('generic');

    expect(
      evaluateLichessChallenge(
        {
          challengerName: 'OtherBot',
          challengerRating: 2200,
          isChallengerBot: true,
          variantKey: 'standard',
          rated: false,
          speed: 'blitz',
          initialSec: 180,
          incrementSec: 2,
        },
        baseBotCfg,
        { activeGamesCount: 0, pauseNewChallenges: false }
      ).declineReason
    ).toBe('noBot');

    expect(
      evaluateLichessChallenge(
        {
          challengerName: 'ClubPlayer',
          challengerRating: 1800,
          isChallengerBot: false,
          variantKey: 'atomic',
          rated: false,
          speed: 'blitz',
          initialSec: 180,
          incrementSec: 2,
        },
        baseBotCfg,
        { activeGamesCount: 0, pauseNewChallenges: false }
      ).declineReason
    ).toBe('standard');

    expect(
      evaluateLichessChallenge(
        {
          challengerName: 'RatedChallenger',
          challengerRating: 1800,
          isChallengerBot: false,
          variantKey: 'standard',
          rated: true,
          speed: 'blitz',
          initialSec: 180,
          incrementSec: 2,
        },
        baseBotCfg,
        { activeGamesCount: 0, pauseNewChallenges: false }
      ).declineReason
    ).toBe('casual');

    // Whitelisted friend bypasses speed/bot restrictions
    expect(
      evaluateLichessChallenge(
        {
          challengerName: 'trusted_gm',
          challengerRating: 2650,
          isChallengerBot: true,
          variantKey: 'standard',
          rated: false,
          speed: 'bullet',
          initialSec: 60,
          incrementSec: 0,
        },
        baseBotCfg,
        { activeGamesCount: 0, pauseNewChallenges: false }
      ).accept
    ).toBe(true);
  });

  it('stelt engine threads, hash en move overhead slim af op CPU/RAM en engine-type (Auto-Tune)', async () => {
    const { computeEngineAutotune, detectEngineAutotuneKind } = await import('../engineAutotune');

    expect(detectEngineAutotuneKind('Stockfish 19', 'C:\\Engines\\stockfish.exe')).toBe('cpu-nnue');
    expect(detectEngineAutotuneKind('Shamata NNUE', 'C:\\Engines\\shamata.exe')).toBe('cpu-nnue');
    expect(detectEngineAutotuneKind('Lc0 0.31', 'C:\\Engines\\lc0-cuda.exe')).toBe('gpu-neural');

    // High-core workstation, single Lichess bot game
    const botHigh = computeEngineAutotune({
      hardware: {
        platform: 'win32',
        arch: 'x64',
        cpuModel: 'AMD Ryzen 9',
        logicalCores: 16,
        totalRamMb: 32768,
        freeRamMb: 18000,
      },
      engineName: 'Shamata NNUE',
      mode: 'lichess_bot',
      concurrentSlots: 1,
    });
    expect(botHigh.threads).toBe(8);
    expect(botHigh.hashMb).toBe(1024);
    expect(botHigh.moveOverheadMs).toBe(120);

    // Dual concurrent Lichess bot games splits cores & hash safely
    const botDual = computeEngineAutotune({
      hardware: {
        platform: 'win32',
        arch: 'x64',
        cpuModel: 'Intel i7',
        logicalCores: 8,
        totalRamMb: 16384,
        freeRamMb: 8000,
      },
      engineName: 'Stockfish 19',
      mode: 'lichess_bot',
      concurrentSlots: 2,
    });
    expect(botDual.threads).toBe(3);
    expect(botDual.hashMb).toBe(1024);
    expect(botDual.moveOverheadMs).toBe(120);

    // Low-spec laptop stays safe and responsive
    const lowSpec = computeEngineAutotune({
      hardware: {
        platform: 'win32',
        arch: 'x64',
        cpuModel: 'Intel i3',
        logicalCores: 4,
        totalRamMb: 4096,
        freeRamMb: 1800,
      },
      engineName: 'Shamata NNUE',
      mode: 'lichess_bot',
      concurrentSlots: 1,
    });
    expect(lowSpec.threads).toBe(3);
    expect(lowSpec.hashMb).toBe(512);
    expect(lowSpec.moveOverheadMs).toBe(180);

    // GPU/Neural engine keeps CPU threads & hash modest
    const lc0 = computeEngineAutotune({
      hardware: {
        platform: 'win32',
        arch: 'x64',
        cpuModel: 'AMD Ryzen 9',
        logicalCores: 16,
        totalRamMb: 32768,
        freeRamMb: 18000,
      },
      engineName: 'Lc0 0.31',
      enginePath: 'C:\\Engines\\lc0.exe',
      mode: 'analysis',
      concurrentSlots: 1,
    });
    expect(lc0.threads).toBe(2);
    expect(lc0.hashMb).toBe(128);
  });

  it('beveiligt Download Hub ZIP-extractie, exe-selectie, streaming cancel, TWIC-fallback en canonieke matching', async () => {
    const baseDir = path.join(os.tmpdir(), 'shamata-hub-test-base');

    // 1. Zip-slip / path-traversal guard
    expect(resolveSafeZipPath(baseDir, '../evil.exe')).toBeNull();
    expect(resolveSafeZipPath(baseDir, 'sub/../../evil.exe')).toBeNull();
    expect(resolveSafeZipPath(baseDir, 'C:\\Windows\\System32\\cmd.exe')).toBeNull();
    expect(resolveSafeZipPath(baseDir, 'stockfish/stockfish-windows.exe')).toBe(
      path.resolve(baseDir, 'stockfish', 'stockfish-windows.exe')
    );

    // 2. Smart .exe selection skips helper/uninstaller/bench binaries
    const picked = selectEngineExecutable(
      ['C:\\dir\\unins000.exe', 'C:\\dir\\bench-helper.exe', 'C:\\dir\\lc0.exe'],
      'Leela Chess Zero (Lc0)',
      'windows',
      ['lc0', 'leela']
    );
    expect(picked).toBe('C:\\dir\\lc0.exe');

    // 3. Dynamic TWIC fallback progresses past hardcoded 1585
    const future = new Date(Date.UTC(2026, 11, 19)); // 2026-12-19
    const fallback = computeFallbackTwicIssues(future, 4);
    expect(fallback.length).toBe(4);
    expect(fallback[0].issue).toBeGreaterThan(1650);
    expect(fallback[0].isFallback).toBe(true);
    expect(fallback[0].issue).toBe(fallback[1].issue + 1);

    // 4. Streaming progress + AbortSignal cancellation
    const byteEvents: Array<{ r: number; t: number | null }> = [];
    const okBuf = await fetchBufferWithTimeout('https://example.test/file.bin', 5000, {
      onBytes: (r, t) => byteEvents.push({ r, t }),
      fetchImpl: (async () =>
        new Response(new Uint8Array(1024), {
          status: 200,
          headers: { 'content-length': '1024' },
        })) as typeof fetch,
    });
    expect(okBuf.length).toBe(1024);
    expect(byteEvents.length).toBeGreaterThan(0);
    expect(byteEvents[byteEvents.length - 1]).toEqual({ r: 1024, t: 1024 });

    const abortCtrl = new AbortController();
    abortCtrl.abort();
    await expect(
      fetchBufferWithTimeout('https://example.test/file.bin', 5000, {
        signal: abortCtrl.signal,
        fetchImpl: (async () => new Response('nope', { status: 200 })) as typeof fetch,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });

    // 5. Canonical installed matching (no false Komodo/Broadcast/Lc0 positives)
    const komodoInstalled = isHubBookInstalled({
      url: 'https://example.test/komodo.bin',
      name: 'Komodo Master Book (komodo.bin)',
      fileName: 'komodo.bin',
      manifest: [],
      polyglotBooks: [
        {
          id: 'b1',
          name: 'komodo',
          filePath: 'C:\\Users\\x\\.shamata-downloads\\books\\komodo.bin',
          entryCount: 100,
          sizeBytes: 1000,
          addedAt: 1,
        },
      ],
    });
    const komodoVarietyInstalled = isHubBookInstalled({
      url: 'https://example.test/KomodoVariety.zip',
      name: 'Komodo Variety Book (KomodoVariety.bin)',
      fileName: 'KomodoVariety.bin',
      manifest: [],
      polyglotBooks: [
        {
          id: 'b1',
          name: 'komodo',
          filePath: 'C:\\Users\\x\\.shamata-downloads\\books\\komodo.bin',
          entryCount: 100,
          sizeBytes: 1000,
          addedAt: 1,
        },
      ],
    });
    expect(komodoInstalled).toBe(true);
    expect(komodoVarietyInstalled).toBe(false);

    expect(
      isHubPgnInstalled({
        url: 'https://lichess.org/api/broadcast/abc.pgn',
        title: 'Tata Steel Masters',
        manifest: [
          {
            id: 'https://lichess.org/api/broadcast/abc.pgn',
            kind: 'pgn',
            title: 'Tata Steel Masters',
            url: 'https://lichess.org/api/broadcast/abc.pgn',
          },
        ],
        dbSources: [],
      })
    ).toBe(true);

    const lc0Status = isHubEngineInstalled({
      id: 'eng_lc0',
      aliases: ['lc0', 'leela'],
      manifest: [
        { id: 'eng_lc0', kind: 'engine', title: 'Lc0', versionTag: 'v0.31.2' },
      ],
      engines: [],
    });
    expect(lc0Status).toEqual({ installed: true, versionTag: 'v0.31.2' });
  });

  it('bewaart promoties in buildPrefixTreeToNode, detecteert stille limieten en verifieert db/book edge cases (v1.3 P1 + 05-db-and-books)', async () => {
    // 1. Promotion preservation in SRS prefix tree
    expect(extractPromotionFromUci('e7e8q')).toBe('queen');
    expect(extractPromotionFromUci('a2a1n')).toBe('knight');
    expect(extractPromotionFromUci('e2e4')).toBeUndefined();

    const promoFen = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1';
    let promoTree = createEmptyGameTree(promoFen, { Event: 'Promo Test' });
    promoTree = addMoveToTree(promoTree, 'e7', 'e8', 'queen')!;
    const promotedNodeId = promoTree.currentNodeId;
    const prefix = buildPrefixTreeToNode(promoTree, promotedNodeId, 'Promo SRS');
    const prefixCur = prefix.nodes[prefix.currentNodeId];
    expect(prefixCur.uci).toBe('e7e8q');
    expect(prefixCur.san).toMatch(/^e8=Q/);

    // 2. Truncation metadata for line summaries & novelty scan
    let branchTree = createEmptyGameTree(INITIAL_FEN, { Event: 'Branch' });
    branchTree = addMoveToTree(branchTree, 'e2', 'e4')!;
    const afterE4 = branchTree.currentNodeId;
    branchTree = addMoveToTree(branchTree, 'e7', 'e5')!;
    branchTree = { ...branchTree, currentNodeId: afterE4 };
    branchTree = addMoveToTree(branchTree, 'c7', 'c5')!;
    branchTree = { ...branchTree, currentNodeId: afterE4 };
    branchTree = addMoveToTree(branchTree, 'e7', 'e6')!;

    const lineMeta = extractChapterLineSummariesWithMeta(branchTree, 2);
    expect(lineMeta.lines.length).toBe(2);
    expect(lineMeta.truncated).toBe(true);
    expect(lineMeta.totalLines).toBe(3);

    const noveltyMeta = extractNoveltyScanPositionsWithMeta(branchTree, 'w', 2);
    expect(noveltyMeta.positions.length).toBe(2);
    expect(noveltyMeta.truncated).toBe(true);
    expect(noveltyMeta.totalUniquePositions).toBeGreaterThan(2);

    // 3. 05-db-and-books hunt: Polyglot book empty/corrupt/remove safety
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-book-hunt-'));
    try {
      const bm = new PolyglotBookManager(tmpDir);
      expect(await bm.queryPosition(INITIAL_FEN)).toEqual([]);

      const badBin = path.join(tmpDir, 'corrupt.bin');
      fs.writeFileSync(badBin, Buffer.from('not-a-polyglot-book'));
      const badRes = bm.addBook(badBin);
      expect(badRes.ok).toBe(false);

      // Valid minimal 16-byte entry (all zeros or dummy) -> remove -> query returns []
      const dummyBin = path.join(tmpDir, 'dummy.bin');
      fs.writeFileSync(dummyBin, Buffer.alloc(16, 0));
      const added = bm.addBook(dummyBin);
      expect(added.ok).toBe(true);
      const bookId = added.book!.id;
      bm.removeBook(bookId);
      expect(bm.listBooks().length).toBe(0);
      expect(await bm.queryPosition(INITIAL_FEN)).toEqual([]);

      // DB cancel safety: canceling before/during import leaves sources untouched
      const dbEngine = new PersistentDatabaseEngine(tmpDir);
      const pgnPath = path.join(tmpDir, 'cancel.pgn');
      fs.writeFileSync(
        pgnPath,
        '[Event "T"]\n[White "A"]\n[Black "B"]\n\n1. e4 e5 2. Nf3 Nc6 *\n',
        'utf-8'
      );
      const p = dbEngine.importPgnFile(pgnPath);
      dbEngine.cancelImport();
      const res = await p;
      // Either completed cleanly (small file) or canceled cleanly — never throws
      expect(typeof res.ok).toBe('boolean');
      if (res.canceled) {
        expect(dbEngine.listSources().length).toBe(0);
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('voegt een PGN-partij niet-destructief samen in een bestaand repertoirehoofdstuk (mergePgnIntoTree)', () => {
    const base = importPgnToTree('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *')!;
    const extra = '1. e4 c5 2. Nf3 d6 3. d4 cxd4 *';
    const merged = mergePgnIntoTree(base, extra);
    expect(merged.ok).toBe(true);
    expect(merged.addedMoves).toBe(5); // c5, Nf3, d6, d4, cxd4

    const lines = extractChapterLineSummaries(merged.tree, 10);
    expect(lines.length).toBe(2);
    expect(lines.some((l) => l.lineText.includes('Bb5'))).toBe(true);
    expect(lines.some((l) => l.lineText.includes('c5'))).toBe(true);

    // Re-merging same line adds 0 duplicate moves
    const remerge = mergePgnIntoTree(merged.tree, extra);
    expect(remerge.ok).toBe(true);
    expect(remerge.addedMoves).toBe(0);

    // Mismatched FEN is rejected safely
    const badFen = '[FEN "4k3/8/8/8/8/8/8/4K2R w K - 0 1"]\n\n1. O-O *';
    const mismatch = mergePgnIntoTree(base, badFen);
    expect(mismatch.ok).toBe(false);
  });
});
