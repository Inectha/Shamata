import { describe, expect, it } from 'vitest';
import {
  computeBotReconnectDelayMs,
  createDefaultLichessBotConfig,
  ENGLISH_DEFAULT_GOODBYE_CHAT,
  ENGLISH_DEFAULT_GREETING_CHAT,
  exportLichessBotConfigJson,
  migrateLegacyLichessBotChat,
  parseImportedLichessBotConfigJson,
} from '../lichessBotConfig';
import {
  computeLichessBotSoundAction,
  resolveFollowedBotEvalCp,
} from '../lichessBotSound';
import type { LichessCompletedGameRecord, LichessLiveGameState } from '../../types/chess';

describe('lichessBotHardening (L2 -> L3)', () => {
  it('computes exponential backoff and longer 429 rate-limit cooldown', () => {
    expect(computeBotReconnectDelayMs(0, false)).toBe(2000);
    expect(computeBotReconnectDelayMs(2, false)).toBe(8000);
    expect(computeBotReconnectDelayMs(10, false)).toBe(60000);

    expect(computeBotReconnectDelayMs(0, true)).toBe(60000);
    expect(computeBotReconnectDelayMs(2, true)).toBe(135000);
    expect(computeBotReconnectDelayMs(10, true)).toBe(300000);
  });

  it('round-trips community bot config JSON and clamps extreme hardware values', () => {
    const cfg = createDefaultLichessBotConfig({
      id: 'shamata-nnue',
      name: 'Shamata NNUE',
      path: 'C:/engines/shamata.exe',
    });
    cfg.threads = 4;
    cfg.hashMb = 256;
    cfg.moveOverheadMs = 150;

    const json = exportLichessBotConfigJson(cfg);
    const imported = parseImportedLichessBotConfigJson(json);
    expect(imported).not.toBeNull();
    expect(imported?.threads).toBe(4);
    expect(imported?.hashMb).toBe(256);
    expect(imported?.moveOverheadMs).toBe(150);

    const clamped = parseImportedLichessBotConfigJson(
      JSON.stringify({ threads: 999, hashMb: 1, moveOverheadMs: -50, maxConcurrentGames: 40 })
    );
    expect(clamped?.threads).toBe(64);
    expect(clamped?.hashMb).toBe(16);
    expect(clamped?.moveOverheadMs).toBe(0);
    expect(clamped?.maxConcurrentGames).toBe(8);

    expect(parseImportedLichessBotConfigJson('{invalid')).toBeNull();
  });

  it('migrates legacy Dutch chat defaults (including dash variants) to English while preserving custom messages', () => {
    for (const dash of ['—', '–', '--', '-']) {
      const migrated = migrateLegacyLichessBotChat({
        greetingChat: `Hallo! Succes en veel plezier ${dash} aangedreven door Shamata Chess Studio.`,
        goodbyeChat: 'Bedankt voor de partij!',
      });
      expect(migrated.migrated).toBe(true);
      expect(migrated.greetingChat).toBe(ENGLISH_DEFAULT_GREETING_CHAT);
      expect(migrated.goodbyeChat).toBe(ENGLISH_DEFAULT_GOODBYE_CHAT);
    }

    const custom = migrateLegacyLichessBotChat({
      greetingChat: 'Veel succes in deze trainingspartij!',
      goodbyeChat: 'GG WP!',
    });
    expect(custom.migrated).toBe(false);
    expect(custom.greetingChat).toBe('Veel succes in deze trainingspartij!');
    expect(custom.goodbyeChat).toBe('GG WP!');

    const importedLegacy = parseImportedLichessBotConfigJson(
      JSON.stringify({
        greetingChat: 'Hallo! Succes en veel plezier - aangedreven door Shamata Chess Studio.',
        goodbyeChat: 'Bedankt voor de partij!',
      })
    );
    expect(importedLegacy?.greetingChat).toBe(ENGLISH_DEFAULT_GREETING_CHAT);
    expect(importedLegacy?.goodbyeChat).toBe(ENGLISH_DEFAULT_GOODBYE_CHAT);
  });

  it('computes ChessSoundKind on move increment, gameEnd once on completion, and resets when exiting lichess-bot', () => {
    const baseGame: LichessLiveGameState = {
      gameId: 'G1',
      rated: false,
      variantKey: 'standard',
      speed: 'blitz',
      botColor: 'w',
      opponentName: 'Opponent',
      opponentRating: 2100,
      initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      currentFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      uciMoves: ['e2e4'],
      lastMoveSan: 'e4',
      wtimeMs: 180000,
      btimeMs: 180000,
      wincMs: 2000,
      bincMs: 2000,
      status: 'started',
      engineThinking: false,
      lastEvalWhiteCp: 42,
      lastDepth: 16,
      lastNps: 1200000,
      chatMessages: [],
      startedAt: 1000,
    };

    const s1 = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [baseGame],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: null,
    });
    expect(s1.sound).toBe('move');
    expect(s1.nextState).toEqual({ gameId: 'G1', moveCount: 1, status: 'started' });

    const sCapture = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [{ ...baseGame, uciMoves: ['e2e4', 'd7d5'], lastMoveSan: 'exd5' }],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: s1.nextState,
    });
    expect(sCapture.sound).toBe('capture');

    const sCheck = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [{ ...baseGame, uciMoves: ['e2e4', 'd7d5', 'f1b5'], lastMoveSan: 'Bb5+' }],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: sCapture.nextState,
    });
    expect(sCheck.sound).toBe('check');

    const sCastle = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [
        { ...baseGame, uciMoves: ['e2e4', 'd7d5', 'f1b5', 'c8d7'], lastMoveSan: 'O-O' },
      ],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: sCheck.nextState,
    });
    expect(sCastle.sound).toBe('castle');

    const completedRecord: LichessCompletedGameRecord = {
      gameId: 'G1',
      finishedAt: 2000,
      botColor: 'w',
      opponentName: 'Opponent',
      opponentRating: 2100,
      rated: false,
      speed: 'blitz',
      result: '1-0',
      botOutcome: 'win',
      status: 'mate',
      plies: 4,
      pgn: '1. e4 *',
    };

    const sEnd = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [],
      recentGames: [completedRecord],
      selectedLiveGameId: null,
      prev: sCastle.nextState,
    });
    expect(sEnd.sound).toBe('gameEnd');
    expect(sEnd.nextState).toBeNull();

    // Subsequent poll does not replay gameEnd
    const sAfterEnd = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [],
      recentGames: [completedRecord],
      selectedLiveGameId: null,
      prev: sEnd.nextState,
    });
    expect(sAfterEnd.sound).toBeNull();

    // Exiting lichess-bot preset returns null sound and clears tracker state
    const sExited = computeLichessBotSoundAction({
      activePreset: 'studio',
      activeGames: [baseGame],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: sCastle.nextState,
    });
    expect(sExited).toEqual({ sound: null, nextState: null });
  });

  it('resolveFollowedBotEvalCp returns lastEvalWhiteCp only when following live position in lichess-bot preset', () => {
    const liveGame: LichessLiveGameState = {
      gameId: 'LIVE99',
      rated: true,
      variantKey: 'standard',
      speed: 'blitz',
      botColor: 'w',
      opponentName: 'Rival',
      opponentRating: 2250,
      initialFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      currentFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      uciMoves: ['e2e4'],
      lastMoveSan: 'e4',
      wtimeMs: 180000,
      btimeMs: 180000,
      wincMs: 0,
      bincMs: 0,
      status: 'started',
      engineThinking: false,
      lastEvalWhiteCp: 135,
      lastDepth: 18,
      lastNps: 950000,
      chatMessages: [],
      startedAt: 1000,
    };

    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'lichess-bot',
        activeGames: [liveGame],
        selectedLiveGameId: 'LIVE99',
        siteHeader: 'https://lichess.org/LIVE99',
        currentFen: liveGame.currentFen,
      })
    ).toBe(135);

    // Stepped back to earlier FEN -> returns null
    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'lichess-bot',
        activeGames: [liveGame],
        selectedLiveGameId: 'LIVE99',
        siteHeader: 'https://lichess.org/LIVE99',
        currentFen: liveGame.initialFen,
      })
    ).toBeNull();

    // Unrelated Lichess siteHeader -> returns null
    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'lichess-bot',
        activeGames: [liveGame],
        selectedLiveGameId: 'LIVE99',
        siteHeader: 'https://lichess.org/OTHERGAME',
        currentFen: liveGame.currentFen,
      })
    ).toBeNull();

    // Outside lichess-bot preset -> returns null
    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'studio',
        activeGames: [liveGame],
        selectedLiveGameId: 'LIVE99',
        siteHeader: 'https://lichess.org/LIVE99',
        currentFen: liveGame.currentFen,
      })
    ).toBeNull();
  });
});
