import { describe, expect, it } from 'vitest';
import { INITIAL_FEN } from '../chessRules';
import type { EngineMatchGameRecord, EngineMatchState } from '../engineMatch';
import type { HorizonBranchResult, HorizonConfig } from '../horizonExplorer';
import {
  buildEngineMatchPdfHtml,
  buildHorizonDossierPdfHtml,
  buildOpponentScoutingPdfHtml,
} from '../pdfStudioDossiers';
import { SHAMATA_LOGO_PLACEHOLDER } from '../pdfPrintTheme';
import type { LanguageId, OpponentProfileResponse } from '../../types/chess';

const UNICODE_CHESS_GLYPH_RE = /[♔♕♖♗♘♙♚♛♜♝♞♟]/;
const RAW_PGN_TAG_RE = /\[%(?:eval|clk|cal|csl)/i;

function assertCommonPdfInvariants(html: string, lang: LanguageId): void {
  expect(html).toContain(`<!doctype html>`);
  expect(html).toContain(`<html lang="${lang}">`);
  expect(html).toContain(SHAMATA_LOGO_PLACEHOLDER);
  expect(html).toContain('tabular-nums');
  expect(html).toContain('#FFFDF9');
  expect(html).not.toMatch(UNICODE_CHESS_GLYPH_RE);
  expect(html).not.toMatch(RAW_PGN_TAG_RE);
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('undefined');
  expect(html).not.toContain('NaN');
  expect(html).not.toContain('[object Object]');
}

function makeRichOpponentProfile(): OpponentProfileResponse {
  const recentGames = Array.from({ length: 14 }, (_, idx) => ({
    id: `g_${idx + 1}`,
    sourceId: 'src1',
    sourceName: 'Masters.pgn',
    white: idx % 2 === 0 ? 'V. Anand & Co' : 'M. Carlsen',
    black: idx % 2 === 0 ? 'M. Carlsen' : 'A. Giri',
    whiteElo: '2750',
    blackElo: '2830',
    result: idx % 3 === 0 ? '1-0' : idx % 3 === 1 ? '1/2-1/2' : '0-1',
    date: `2025.0${(idx % 9) + 1}.15`,
    event: `Tata Steel Masters #${idx + 1}`,
    eco: idx % 2 === 0 ? 'B90' : 'C65',
    opening: 'Sicilian Najdorf',
    plyCount: 64,
    hasAnnotations: false,
    movesPreview: '1. e4 c5 2. Nf3 d6',
  }));

  return {
    playerName: 'M. Carlsen <script>alert(1)</script> & Team',
    totalGames: 20,
    asWhiteGames: 10,
    asBlackGames: 10,
    wins: 9,
    draws: 7,
    losses: 4,
    winPct: 45,
    drawPct: 35,
    lossPct: 20,
    avgPlayerElo: 2832,
    avgOpponentElo: 2745,
    ecoStats: [
      {
        eco: 'C65',
        opening: 'Ruy Lopez: Berlin Defense',
        color: 'w',
        games: 10,
        wins: 6,
        draws: 3,
        losses: 1,
        scorePct: 75,
        latestDate: '2025.05.01',
        isVulnerability: false,
      },
      {
        eco: 'B90',
        opening: 'Sicilian Najdorf: English Attack & Bg5',
        color: 'b',
        games: 10,
        wins: 3,
        draws: 4,
        losses: 3,
        scorePct: 40,
        latestDate: '2025.04.20',
        isVulnerability: true,
      },
    ],
    positionMoves: [
      { san: 'c5', games: 12, wins: 5, draws: 4, losses: 3, scorePct: 58 },
      { san: 'e5', games: 8, wins: 4, draws: 3, losses: 1, scorePct: 69 },
    ],
    recentGames,
  };
}

function makeMatchGames(
  count: number,
  winnerSequence: Array<'A' | 'B' | 'draw'>,
  swapColors: boolean
): EngineMatchGameRecord[] {
  return Array.from({ length: count }, (_, idx) => {
    const gameNumber = idx + 1;
    const winnerContender = winnerSequence[idx % winnerSequence.length];
    const whiteContender: 'A' | 'B' = swapColors && gameNumber % 2 === 0 ? 'B' : 'A';
    const whiteName = whiteContender === 'A' ? 'Shamata NNUE' : 'Stockfish 19 <test>';
    const blackName = whiteContender === 'A' ? 'Stockfish 19 <test>' : 'Shamata NNUE';
    const result: '1-0' | '0-1' | '1/2-1/2' =
      winnerContender === 'draw'
        ? '1/2-1/2'
        : winnerContender === whiteContender
          ? '1-0'
          : '0-1';
    return {
      gameNumber,
      whiteContender,
      whiteName,
      blackName,
      result,
      winnerContender,
      terminationReason: 'Checkmate & clean endgame',
      openingSummary: `B90 Najdorf #${gameNumber}`,
      plies: 68 + idx,
      durationMs: idx === 0 ? 450 : idx === 1 ? 1240 : 75000,
      pgn: `[Event "Match ${gameNumber}"]\n\n1. e4 c5 ${result}`,
    };
  });
}

function makeBaseMatchState(overrides?: Partial<EngineMatchState>): EngineMatchState {
  const config: EngineMatchState['config'] = {
    contenderA: { engineId: 'a', name: 'Shamata NNUE', eloLimit: null },
    contenderB: { engineId: 'b', name: 'Stockfish 19 & Co', eloLimit: 2900 },
    format: '1v1',
    sprt: {
      enabled: true,
      elo0: 0,
      elo1: 10,
      alpha: 0.05,
      beta: 0.05,
      minGames: 10,
    },
    totalGames: 20,
    swapColors: true,
    timeMode: 'movetime',
    movetimeMs: 250,
    clockInitialSec: 60,
    clockIncrementSec: 1,
    openingMode: 'book',
    bookDepthPlies: 8,
    equalizeHardware: false,
    sharedThreads: 2,
    sharedHashMb: 256,
    adjudicateDraw: true,
    adjudicateResign: true,
    ...(overrides?.config ?? {}),
  };

  return {
    matchId: 'm-test-1',
    status: 'finished',
    pauseAfterCurrentGame: false,
    currentGameNumber: 20,
    currentWhiteContender: 'A',
    pairedOpeningFen: INITIAL_FEN,
    pairedOpeningMovesUci: [],
    pairedOpeningMovesSan: [],
    games: makeMatchGames(20, ['A'], true),
    telemetry: {
      thinkingContender: null,
      depth: 18,
      nps: 2500000,
      evalWhiteCp: 45,
      lastMoveSan: 'e4',
      whiteTimeMs: 0,
      blackTimeMs: 0,
    },
    startedAt: 1700000000000,
    ...overrides,
    config,
  };
}

describe('pdfStudioDossiers (M3 — Scouting, Horizon & Match PDF Overhaul)', () => {
  describe('E2 — buildOpponentScoutingPdfHtml', () => {
    it('renders full scouting brief, WDL bar, color split, position moves, targets, and up to 12 recent games in EN and NL without cross-language leaks', () => {
      const profile = makeRichOpponentProfile();
      const fenAfterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';

      const htmlEn = buildOpponentScoutingPdfHtml(profile, fenAfterE4, 'en', {
        userProfile: {
          playerName: 'A. Second',
          elo: '2520',
          title: 'IM',
          defaultSite: 'Studio',
          club: 'Shamata',
          autoApplyToPgn: true,
          completedOnboarding: true,
          lastSeenVersion: '1.5.0',
        },
      });
      assertCommonPdfInvariants(htmlEn, 'en');
      expect(htmlEn).toContain('Executive Scouting Brief');
      expect(htmlEn).toContain('compact-dossier');
      expect(htmlEn).toContain('Win / Draw / Loss Distribution');
      expect(htmlEn).toContain('Avg Elo');
      expect(htmlEn).toContain('W / D / L');
      expect(htmlEn).toContain('As White');
      expect(htmlEn).toContain('As Black');
      expect(htmlEn).toContain('pill-target');
      expect(htmlEn).toContain('TARGET');
      expect(htmlEn).toContain('Recent Reference Games');
      expect(htmlEn).toContain('Tata Steel Masters #12');
      expect(htmlEn).not.toContain('Tata Steel Masters #13'); // capped at 12
      expect(htmlEn).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
      expect(htmlEn).toContain('&amp;');
      // Strict EN separation
      expect(htmlEn).not.toContain('Gem. Elo');
      expect(htmlEn).not.toContain('DOELWIT');
      expect(htmlEn).not.toContain('Notities');
      expect(htmlEn).not.toContain('Tijd');
      expect(htmlEn).not.toContain('Engine-eigen');

      const htmlNl = buildOpponentScoutingPdfHtml(profile, fenAfterE4, 'nl');
      assertCommonPdfInvariants(htmlNl, 'nl');
      expect(htmlNl).toContain('Samenvatting Voorbereiding');
      expect(htmlNl).toContain('Winst / Remise / Verlies Verdeling');
      expect(htmlNl).toContain('Gem. Elo');
      expect(htmlNl).toContain('W / R / V');
      expect(htmlNl).toContain('Als Wit');
      expect(htmlNl).toContain('Als Zwart');
      expect(htmlNl).toContain('DOELWIT');
      expect(htmlNl).toContain('Recente Referentiepartijen');
      // Strict NL separation
      expect(htmlNl).not.toContain('Avg Elo');
      expect(htmlNl).not.toContain('Executive Scouting Brief');
      expect(htmlNl).not.toContain('Recent Reference Games');
    });

    it('handles empty / minimal opponent profile gracefully in both EN and NL', () => {
      const emptyProfile: OpponentProfileResponse = {
        playerName: 'Newcomer',
        totalGames: 0,
        asWhiteGames: 0,
        asBlackGames: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        winPct: 0,
        drawPct: 0,
        lossPct: 0,
        avgPlayerElo: null,
        avgOpponentElo: null,
        ecoStats: [],
        positionMoves: [],
        recentGames: [],
      };

      for (const lang of ['en', 'nl'] as const) {
        const html = buildOpponentScoutingPdfHtml(emptyProfile, INITIAL_FEN, lang);
        assertCommonPdfInvariants(html, lang);
        expect(html).toContain('empty-state');
      }
    });
  });

  describe('E4 — buildHorizonDossierPdfHtml', () => {
    const blackMove14Fen =
      'rnbq1rk1/pp2ppbp/3p1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R b KQ - 2 14';
    const config: HorizonConfig = {
      engineIds: ['shamata', 'sf19'],
      topCandidates: 4,
      repliesPerCandidate: 2,
      treeDepth: 3,
      movetimeMs: 400,
      autoInsertToTree: true,
      consensusMode: 'average',
    };

    const branches: HorizonBranchResult[] = [
      {
        candidateSan: 'Bg7',
        candidateUci: 'f8g7',
        directCp: -35,
        directMate: null,
        minimaxCp: -65,
        minimaxMate: null,
        swingCp: 30,
        bestReplySan: 'O-O',
        principalLineSan: ['Bg7', 'O-O', 'c5'],
        principalLineUci: ['f8g7', 'e1g1', 'c7c5'],
        endFen: blackMove14Fen,
        tag: 'forced',
        note: 'Clean kingside development [%eval -0.65] <script>x</script>',
        engineScores: [
          { engineName: 'Shamata NNUE', color: '#C99A5B', scoreCp: -60, scoreMate: null },
          { engineName: 'Stockfish 19', color: '#5EC2B7', scoreCp: -70, scoreMate: null },
        ],
      },
      {
        candidateSan: 'Nc6',
        candidateUci: 'b8c6',
        directCp: -40,
        directMate: null,
        minimaxCp: -20,
        minimaxMate: null,
        swingCp: -20,
        bestReplySan: 'Qd2',
        principalLineSan: ['Nc6', 'Qd2', 'Bd7'],
        principalLineUci: ['b8c6', 'd1d2', 'c8d7'],
        endFen: blackMove14Fen,
        tag: 'interesting',
      },
      {
        candidateSan: 'Ng4',
        candidateUci: 'f6g4',
        directCp: -50,
        directMate: null,
        minimaxCp: 240,
        minimaxMate: null,
        swingCp: -290,
        bestReplySan: 'fxg4',
        principalLineSan: ['Ng4', 'fxg4', 'Bxg4'],
        principalLineUci: ['f6g4', 'f3g4', 'c8g4'],
        endFen: blackMove14Fen,
        tag: 'forbidden',
        note: 'Refuted tactical shot',
      },
    ];

    it('renders multi-engine breakdown, Black-to-move PV numbering (14...), all status pills, and localized EN/NL headers', () => {
      const htmlEn = buildHorizonDossierPdfHtml({
        rootFen: blackMove14Fen,
        config,
        engineNames: ['Shamata NNUE', 'Stockfish 19'],
        branches,
        lang: 'en',
      });
      assertCommonPdfInvariants(htmlEn, 'en');
      expect(htmlEn).toContain('Principal Variation &amp; Notes');
      expect(htmlEn).toContain('14... Bg7 15. O-O c5');
      expect(htmlEn).toContain('1-Ply vs. Horizon Delta');
      expect(htmlEn).toContain('Shamata NNUE');
      expect(htmlEn).toContain('Stockfish 19');
      expect(htmlEn).toContain('pill-forced');
      expect(htmlEn).toContain('FORCED');
      expect(htmlEn).toContain('pill-interesting');
      expect(htmlEn).toContain('INTERESTING');
      expect(htmlEn).toContain('pill-forbidden');
      expect(htmlEn).toContain('FORBIDDEN');
      expect(htmlEn).toContain('pill-trap');
      expect(htmlEn).toContain('TRAP');
      expect(htmlEn).toContain('&lt;script&gt;x&lt;/script&gt;');
      // Strict EN separation
      expect(htmlEn).not.toContain('Notities');
      expect(htmlEn).not.toContain('Tijd');
      expect(htmlEn).not.toContain('Engine-eigen');

      const htmlNl = buildHorizonDossierPdfHtml({
        rootFen: blackMove14Fen,
        config: { ...config, consensusMode: 'conservative' },
        engineNames: ['Shamata NNUE', 'Stockfish 19'],
        branches,
        lang: 'nl',
      });
      assertCommonPdfInvariants(htmlNl, 'nl');
      expect(htmlNl).toContain('Hoofdvariant &amp; Notities');
      expect(htmlNl).toContain('14... Bg7 15. O-O c5');
      expect(htmlNl).toContain('1-Ply vs. Horizon-verschil');
      expect(htmlNl).toContain('Voorzichtig (Minimax)');
      expect(htmlNl).not.toContain('Principal Variation');
    });

    it('renders empty state when 0 branches are provided', () => {
      for (const lang of ['en', 'nl'] as const) {
        const html = buildHorizonDossierPdfHtml({
          rootFen: INITIAL_FEN,
          config,
          engineNames: [],
          branches: [],
          lang,
        });
        assertCommonPdfInvariants(html, lang);
        expect(html).toContain('empty-state');
        expect(html).not.toContain('Horizon Leaf Positions');
        expect(html).not.toContain('Horizon Eindstellingen');
      }
    });

    it('guards non-finite (NaN/Infinity) evals, mate === 0, and non-finite Horizon config values safely', () => {
      const badBranches: HorizonBranchResult[] = [
        {
          candidateSan: 'Nf3',
          candidateUci: 'g1f3',
          directCp: Number.NaN,
          directMate: 0,
          minimaxCp: Number.POSITIVE_INFINITY,
          minimaxMate: Number.NaN,
          swingCp: Number.NaN,
          bestReplySan: 'd5',
          principalLineSan: ['Nf3', 'd5'],
          principalLineUci: ['g1f3', 'd7d5'],
          endFen: INITIAL_FEN,
          engineScores: [
            { engineName: 'Engine 1', color: '#C99A5B', scoreCp: Number.NaN, scoreMate: 0 },
            { engineName: 'Engine 2', color: '#5EC2B7', scoreCp: Number.NEGATIVE_INFINITY, scoreMate: Number.POSITIVE_INFINITY },
          ],
        },
      ];

      for (const lang of ['en', 'nl'] as const) {
        const html = buildHorizonDossierPdfHtml({
          rootFen: INITIAL_FEN,
          config: {
            ...config,
            treeDepth: Number.NaN as unknown as 3,
            topCandidates: Number.POSITIVE_INFINITY,
            movetimeMs: Number.NaN,
          },
          engineNames: ['Engine 1', 'Engine 2'],
          branches: badBranches,
          lang,
        });
        assertCommonPdfInvariants(html, lang);
        expect(html).not.toContain('Infinity');
        expect(html).not.toContain('-M0');
        expect(html).not.toContain('+M0');
        expect(html).not.toContain('MNaN');
      }
    });
  });

  describe('E5 — buildEngineMatchPdfHtml', () => {
    it('renders Pentanomial SPRT H1 when swapColors is true, color split, LOS meter, opening/duration, and strict EN/NL separation', () => {
      const state = makeBaseMatchState();

      const htmlEn = buildEngineMatchPdfHtml(state, 'en');
      assertCommonPdfInvariants(htmlEn, 'en');
      expect(htmlEn).toContain('LOS % &amp; Time');
      expect(htmlEn).toContain('Engine-native hardware');
      expect(htmlEn).toContain('nowrap-cell');
      expect(htmlEn).toContain('Pentanomial');
      expect(htmlEn).toContain('WL + DD');
      expect(htmlEn).toContain('H1 Accepted');
      expect(htmlEn).toContain('Color Split (White vs Black)');
      expect(htmlEn).toContain('B90 Najdorf #1');
      expect(htmlEn).toContain('450 ms');
      expect(htmlEn).toContain('1.2s');
      expect(htmlEn).toContain('1m 15s');
      expect(htmlEn).toContain('los-tick-95');
      expect(htmlEn).toContain('Win / Draw / Loss Distribution');
      expect(htmlEn).toContain('&lt;test&gt;');
      // Strict EN separation
      expect(htmlEn).not.toContain('Tijd');
      expect(htmlEn).not.toContain('Engine-eigen');
      expect(htmlEn).not.toContain('Notities');

      const htmlNl = buildEngineMatchPdfHtml(state, 'nl');
      assertCommonPdfInvariants(htmlNl, 'nl');
      expect(htmlNl).toContain('Shamata Engine-matchrapport');
      expect(htmlNl).toContain('LOS % &amp; Tempo');
      expect(htmlNl).toContain('Engine-eigen hardware');
      expect(htmlNl).toContain('Halve zetten');
      expect(htmlNl.toUpperCase()).toContain('HALVE ZETTEN');
      expect(htmlNl).toContain('halve zetten');
      expect(htmlNl).toContain('nowrap-cell');
      expect(htmlNl).toContain('Pentanomial');
      expect(htmlNl).toContain('H1 Geaccepteerd');
      expect(htmlNl).toContain('Kleurverdeling (Wit vs Zwart)');
      expect(htmlNl).toContain('Winst / Remise / Verlies Verdeling');
      expect(htmlNl).not.toContain('Engine-native hardware');
      expect(htmlNl).not.toContain('Shamata Engine Match Rapport');
    });

    it('renders Trinomial SPRT when swapColors is false', () => {
      const state = makeBaseMatchState({
        games: makeMatchGames(12, ['A', 'draw', 'A', 'B'], false),
        config: {
          ...makeBaseMatchState().config,
          swapColors: false,
          equalizeHardware: true,
          timeMode: 'clock',
        },
      });

      const htmlEn = buildEngineMatchPdfHtml(state, 'en');
      assertCommonPdfInvariants(htmlEn, 'en');
      expect(htmlEn).toContain('Trinomial (unpaired)');
      expect(htmlEn).not.toContain('Pentanomial');
      expect(htmlEn).toContain('2 Threads, 256 MB Hash');
      expect(htmlEn).toContain('60s + 1s');

      const htmlNl = buildEngineMatchPdfHtml(state, 'nl');
      assertCommonPdfInvariants(htmlNl, 'nl');
      expect(htmlNl).toContain('Trinomial (ongepaard)');
      expect(htmlNl).not.toContain('Pentanomial');
    });

    it('renders explicit localized empty-state row when state.games is empty', () => {
      const emptyState = makeBaseMatchState({
        games: [],
        config: {
          ...makeBaseMatchState().config,
          sprt: undefined,
        },
      });

      const htmlEn = buildEngineMatchPdfHtml(emptyState, 'en');
      assertCommonPdfInvariants(htmlEn, 'en');
      expect(htmlEn).toContain('No completed match games recorded yet.');
      expect(htmlEn).not.toContain('Tijd');
      expect(htmlEn).not.toContain('Engine-eigen');

      const htmlNl = buildEngineMatchPdfHtml(emptyState, 'nl');
      assertCommonPdfInvariants(htmlNl, 'nl');
      expect(htmlNl).toContain('Nog geen matchpartijen voltooid.');
    });

    it('guards non-finite (NaN/Infinity) SPRT config/bounds, totalGames, plies, and durationMs safely', () => {
      const badState = makeBaseMatchState({
        games: [
          {
            gameNumber: Number.NaN,
            whiteContender: 'A',
            whiteName: 'Engine A',
            blackName: 'Engine B',
            result: '1/2-1/2',
            winnerContender: 'draw',
            terminationReason: 'Draw',
            openingSummary: 'C50',
            plies: Number.POSITIVE_INFINITY,
            durationMs: Number.NaN,
            pgn: '[Event "Bad"]\n\n1/2-1/2',
          },
        ],
        config: {
          ...makeBaseMatchState().config,
          totalGames: Number.NaN,
          movetimeMs: Number.POSITIVE_INFINITY,
          sprt: {
            enabled: true,
            elo0: Number.NaN,
            elo1: Number.POSITIVE_INFINITY,
            alpha: Number.NaN,
            beta: Number.NEGATIVE_INFINITY,
            minGames: 10,
          },
        },
      });

      for (const lang of ['en', 'nl'] as const) {
        const html = buildEngineMatchPdfHtml(badState, lang);
        assertCommonPdfInvariants(html, lang);
        expect(html).not.toContain('Infinity');
        expect(html).toContain('nowrap-cell');
      }
    });
  });
});
