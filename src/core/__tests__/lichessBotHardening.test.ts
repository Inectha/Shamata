import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  computePolyglotZobrist,
  encodePolyglotKeyMove,
  PolyglotBookManager,
} from '../../../electron/polyglotBook';
import {
  computeWarmWorkerSyzygyOptionUpdate,
  resolveEffectivePlaySyzygyPath,
} from '../../../electron/uciManager';
import {
  computeBotReconnectDelayMs,
  createDefaultLichessBotConfig,
  ENGLISH_DEFAULT_GOODBYE_CHAT,
  ENGLISH_DEFAULT_GREETING_CHAT,
  exportLichessBotConfigJson,
  mergeLichessBotConfigUpdate,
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
    cfg.syzygyPath = 'D:/Syzygy/345;E:/Syzygy/6';
    cfg.bookPath = 'D:/Books/gm2001.bin';
    cfg.whitelist = ['GM_Friend', 'ClubMate'];

    const json = exportLichessBotConfigJson(cfg);
    const exportedEnvelope = JSON.parse(json) as {
      format: string;
      version: number;
      config: Record<string, unknown>;
    };
    expect(exportedEnvelope.format).toBe('shamata-lichess-bot-config');
    expect(exportedEnvelope.version).toBe(1);
    expect(exportedEnvelope.config.engineId).toBeUndefined();
    expect(exportedEnvelope.config.enginePath).toBeUndefined();
    expect(exportedEnvelope.config.syzygyPath).toBeUndefined();
    expect(exportedEnvelope.config.bookPath).toBeUndefined();

    const imported = parseImportedLichessBotConfigJson(json);
    expect(imported).not.toBeNull();
    expect(imported?.threads).toBe(4);
    expect(imported?.hashMb).toBe(256);
    expect(imported?.moveOverheadMs).toBe(150);
    expect(imported?.whitelist).toEqual(['GM_Friend', 'ClubMate']);
    expect(imported?.engineId).toBeUndefined();
    expect(imported?.enginePath).toBeUndefined();
    expect(imported?.engineName).toBeUndefined();
    expect(imported?.syzygyPath).toBeUndefined();
    expect(imported?.bookPath).toBeUndefined();

    const clamped = parseImportedLichessBotConfigJson(
      JSON.stringify({
        threads: 999,
        hashMb: 1,
        moveOverheadMs: -50,
        maxConcurrentGames: 40,
        engineId: 'foreign-engine',
        enginePath: 'C:/evil/other.exe',
        engineName: 'Foreign Engine',
        syzygyPath: 'Z:/bad/syzygy',
        bookPath: 'Z:/bad/custom-book.bin',
      })
    );
    expect(clamped?.threads).toBe(64);
    expect(clamped?.hashMb).toBe(16);
    expect(clamped?.moveOverheadMs).toBe(0);
    expect(clamped?.maxConcurrentGames).toBe(8);
    expect(clamped?.engineId).toBeUndefined();
    expect(clamped?.enginePath).toBeUndefined();
    expect(clamped?.engineName).toBeUndefined();
    expect(clamped?.syzygyPath).toBeUndefined();
    expect(clamped?.bookPath).toBeUndefined();

    expect(parseImportedLichessBotConfigJson('{invalid')).toBeNull();
    expect(parseImportedLichessBotConfigJson('[]')).toBeNull();
    expect(parseImportedLichessBotConfigJson('null')).toBeNull();
    expect(parseImportedLichessBotConfigJson('"123"')).toBeNull();
    expect(parseImportedLichessBotConfigJson('123')).toBeNull();
    expect(parseImportedLichessBotConfigJson('true')).toBeNull();
    expect(
      parseImportedLichessBotConfigJson(
        JSON.stringify({ format: 'shamata-lichess-bot-config', config: [] })
      )
    ).toBeNull();
    expect(
      parseImportedLichessBotConfigJson(
        JSON.stringify({ format: 'shamata-lichess-bot-config', config: null })
      )
    ).toBeNull();
  });

  it('sanitizes malformed whitelist, blacklist, allowedSpeeds, and customOptions on JSON import', () => {
    const sanitized = parseImportedLichessBotConfigJson(
      JSON.stringify({
        whitelist: 'not-an-array',
        blacklist: [123, null, '  spammer  ', ''],
        allowedSpeeds: ['blitz'],
        customOptions: ['invalid'],
        greetingChat: 42,
      })
    );
    expect(sanitized).not.toBeNull();
    expect(sanitized?.whitelist).toEqual([]);
    expect(sanitized?.blacklist).toEqual(['spammer']);
    expect(sanitized?.whitelist?.join(', ')).toBe('');
    expect(sanitized?.blacklist?.join(', ')).toBe('spammer');
    expect(sanitized?.allowedSpeeds).toEqual({
      ultraBullet: false,
      bullet: true,
      blitz: true,
      rapid: true,
      classical: false,
      correspondence: false,
    });
    expect(sanitized?.customOptions).toEqual({});
    expect(sanitized?.greetingChat).toBe(ENGLISH_DEFAULT_GREETING_CHAT);

    const partialSpeeds = parseImportedLichessBotConfigJson(
      JSON.stringify({
        allowedSpeeds: { ultraBullet: true, blitz: false, bogusspeed: true },
        whitelist: ['  Alice  ', 99, 'Bob'],
      })
    );
    expect(partialSpeeds?.allowedSpeeds?.ultraBullet).toBe(true);
    expect(partialSpeeds?.allowedSpeeds?.blitz).toBe(false);
    expect(partialSpeeds?.allowedSpeeds?.rapid).toBe(true);
    expect(partialSpeeds?.whitelist).toEqual(['Alice', 'Bob']);
  });

  it('strips prototype-pollution keys (__proto__/constructor), unknown keys, and type-confused fields on JSON import', () => {
    const protoImported = parseImportedLichessBotConfigJson(
      '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"unknownInjectedField":"evil","allowBots":"false","minInitialSec":"bad","maxInitialSec":-50,"ratedMode":"bogus"}'
    );
    expect(protoImported).not.toBeNull();
    expect(Object.prototype.hasOwnProperty.call(protoImported, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(protoImported, 'constructor')).toBe(false);
    expect((protoImported as Record<string, unknown>).unknownInjectedField).toBeUndefined();

    const merged = Object.assign({}, createDefaultLichessBotConfig(), protoImported);
    expect((merged as unknown as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(merged)).toBe(Object.prototype);
    expect(typeof merged.allowBots).toBe('boolean');
    expect(typeof merged.minInitialSec).toBe('number');
    expect(merged.maxInitialSec).toBeGreaterThanOrEqual(0);
    expect(['both', 'rated', 'casual']).toContain(merged.ratedMode);

    const nestedProtoImported = parseImportedLichessBotConfigJson(
      '{"format":"shamata-lichess-bot-config","config":{"__proto__":{"polluted":true}}}'
    );
    expect(nestedProtoImported).not.toBeNull();
    expect(Object.prototype.hasOwnProperty.call(nestedProtoImported, '__proto__')).toBe(false);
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

  it('computes ChessSoundKind on move increment, gameEnd once on completion, and resets when exiting live', () => {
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
      activePreset: 'live',
      activeGames: [baseGame],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: null,
    });
    expect(s1.sound).toBe('move');
    expect(s1.nextState).toEqual({ gameId: 'G1', moveCount: 1, status: 'started' });

    const sCapture = computeLichessBotSoundAction({
      activePreset: 'live',
      activeGames: [{ ...baseGame, uciMoves: ['e2e4', 'd7d5'], lastMoveSan: 'exd5' }],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: s1.nextState,
    });
    expect(sCapture.sound).toBe('capture');

    const sCheck = computeLichessBotSoundAction({
      activePreset: 'live',
      activeGames: [{ ...baseGame, uciMoves: ['e2e4', 'd7d5', 'f1b5'], lastMoveSan: 'Bb5+' }],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: sCapture.nextState,
    });
    expect(sCheck.sound).toBe('check');

    const sCastle = computeLichessBotSoundAction({
      activePreset: 'live',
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
      activePreset: 'live',
      activeGames: [],
      recentGames: [completedRecord],
      selectedLiveGameId: null,
      prev: sCastle.nextState,
    });
    expect(sEnd.sound).toBe('gameEnd');
    expect(sEnd.nextState).toBeNull();

    // Subsequent poll does not replay gameEnd
    const sAfterEnd = computeLichessBotSoundAction({
      activePreset: 'live',
      activeGames: [],
      recentGames: [completedRecord],
      selectedLiveGameId: null,
      prev: sEnd.nextState,
    });
    expect(sAfterEnd.sound).toBeNull();

    // Exiting live preset returns null sound and clears tracker state
    const sExited = computeLichessBotSoundAction({
      activePreset: 'analysis',
      activeGames: [baseGame],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: sCastle.nextState,
    });
    expect(sExited).toEqual({ sound: null, nextState: null });
  });

  it('resolveFollowedBotEvalCp returns lastEvalWhiteCp only when following live position in live preset', () => {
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
        activePreset: 'live',
        activeGames: [liveGame],
        selectedLiveGameId: 'LIVE99',
        siteHeader: 'https://lichess.org/LIVE99',
        currentFen: liveGame.currentFen,
      })
    ).toBe(135);

    // Stepped back to earlier FEN -> returns null
    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'live',
        activeGames: [liveGame],
        selectedLiveGameId: 'LIVE99',
        siteHeader: 'https://lichess.org/LIVE99',
        currentFen: liveGame.initialFen,
      })
    ).toBeNull();

    // Unrelated Lichess siteHeader -> returns null
    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'live',
        activeGames: [liveGame],
        selectedLiveGameId: 'LIVE99',
        siteHeader: 'https://lichess.org/OTHERGAME',
        currentFen: liveGame.currentFen,
      })
    ).toBeNull();

    // Outside live preset -> returns null
    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'analysis',
        activeGames: [liveGame],
        selectedLiveGameId: 'LIVE99',
        siteHeader: 'https://lichess.org/LIVE99',
        currentFen: liveGame.currentFen,
      })
    ).toBeNull();
  });

  it('defaults bookPath to empty string and trims bookPath/syzygyPath in mergeLichessBotConfigUpdate', () => {
    const base = createDefaultLichessBotConfig();
    expect(base.bookPath).toBe('');
    expect(base.syzygyPath).toBe('');

    const updated = mergeLichessBotConfigUpdate(base, {
      bookPath: '  D:/Books/custom_bot.bin  ',
      syzygyPath: '  D:/Syzygy/345;E:/Syzygy/6  ',
    });
    expect(updated.bookPath).toBe('D:/Books/custom_bot.bin');
    expect(updated.syzygyPath).toBe('D:/Syzygy/345;E:/Syzygy/6');
    expect(updated.allowedSpeeds.blitz).toBe(true);

    const cleared = mergeLichessBotConfigUpdate(updated, { bookPath: '   ' });
    expect(cleared.bookPath).toBe('');

    const coerced = mergeLichessBotConfigUpdate(updated, {
      bookPath: null as unknown as string,
      syzygyPath: 123 as unknown as string,
    });
    expect(coerced.bookPath).toBe('');
    expect(coerced.syzygyPath).toBe('');
  });

  it('resolves play-worker SyzygyPath fallback from matching engine config and resets stale warm worker paths', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-syzygy-test-'));
    try {
      const syzA = path.join(tmpDir, 'syzygyA');
      const syzB = path.join(tmpDir, 'syzygyB');
      fs.mkdirSync(syzA, { recursive: true });
      fs.mkdirSync(syzB, { recursive: true });

      const engines = [
        {
          name: 'Other Engine',
          path: path.join(tmpDir, 'other.exe'),
          enabled: true,
          syzygyPath: syzA,
        },
        {
          name: 'Shamata-NNUE',
          path: path.join(tmpDir, 'shamata.exe'),
          enabled: false,
          syzygyPath: syzB,
        },
      ];

      // Explicit per-bot path wins
      expect(
        resolveEffectivePlaySyzygyPath(`  ${syzA}  `, path.join(tmpDir, 'shamata.exe'), engines)
      ).toBe(syzA);

      // Empty/undefined falls back to exact matching engine path first
      expect(
        resolveEffectivePlaySyzygyPath(undefined, path.join(tmpDir, 'shamata.exe'), engines)
      ).toBe(syzB);

      // Unknown engine path falls back to enabled engine with syzygyPath, then Shamata engine
      expect(
        resolveEffectivePlaySyzygyPath('', path.join(tmpDir, 'unlisted.exe'), engines)
      ).toBe(syzA);
      expect(
        resolveEffectivePlaySyzygyPath('', path.join(tmpDir, 'unlisted.exe'), [
          { ...engines[0], enabled: false, syzygyPath: '' },
          engines[1],
        ])
      ).toBe(syzB);

      // Warm worker state transitions: set -> unchanged -> cleared (resets to '') -> stays cleared -> set again
      const step1 = computeWarmWorkerSyzygyOptionUpdate(syzA, null);
      expect(step1).toEqual({
        shouldSendOption: true,
        optionValue: syzA,
        nextLastApplied: syzA,
      });

      const step2 = computeWarmWorkerSyzygyOptionUpdate(syzA, step1.nextLastApplied);
      expect(step2).toEqual({
        shouldSendOption: false,
        optionValue: syzA,
        nextLastApplied: syzA,
      });

      const step3 = computeWarmWorkerSyzygyOptionUpdate(undefined, step2.nextLastApplied);
      expect(step3).toEqual({
        shouldSendOption: true,
        optionValue: '',
        nextLastApplied: '',
      });

      const step4 = computeWarmWorkerSyzygyOptionUpdate('', step3.nextLastApplied);
      expect(step4).toEqual({
        shouldSendOption: false,
        optionValue: '',
        nextLastApplied: '',
      });

      const step5 = computeWarmWorkerSyzygyOptionUpdate(syzB, step4.nextLastApplied);
      expect(step5).toEqual({
        shouldSendOption: true,
        optionValue: syzB,
        nextLastApplied: syzB,
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('queries a specific Polyglot .bin book via PolyglotBookManager.queryFile without mutating books.json', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-bot-book-'));
    try {
      const storageDir = path.join(tmpDir, 'storage');
      const customBinPath = path.join(tmpDir, 'custom-opening.bin');
      const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
      const key = computePolyglotZobrist(startFen);

      const entries = [
        { uci: 'e2e4', weight: 800, learn: 1 },
        { uci: 'd2d4', weight: 200, learn: 0 },
      ];
      const buf = Buffer.alloc(entries.length * 16);
      entries.forEach((entry, idx) => {
        const offset = idx * 16;
        buf.writeBigUInt64BE(key, offset);
        buf.writeUInt16BE(encodePolyglotKeyMove(entry.uci), offset + 8);
        buf.writeUInt16BE(entry.weight, offset + 10);
        buf.writeUInt32BE(entry.learn, offset + 12);
      });
      fs.writeFileSync(customBinPath, buf);

      const manager = new PolyglotBookManager(storageDir);
      expect(manager.listBooks()).toEqual([]);

      const moves = await manager.queryFile(customBinPath, startFen);
      expect(moves.length).toBe(2);
      expect(moves[0]).toMatchObject({
        uci: 'e2e4',
        san: 'e4',
        weight: 800,
        percent: 80,
        bookName: 'custom-opening.bin',
      });
      expect(moves[1]).toMatchObject({
        uci: 'd2d4',
        san: 'd4',
        weight: 200,
        percent: 20,
        bookName: 'custom-opening.bin',
      });
      // Global book list must remain untouched
      expect(manager.listBooks()).toEqual([]);
      expect(await manager.queryPosition(startFen)).toEqual([]);

      // Missing or invalid files return [] safely
      expect(await manager.queryFile(path.join(tmpDir, 'missing.bin'), startFen)).toEqual([]);
      const badBin = path.join(tmpDir, 'corrupt.bin');
      fs.writeFileSync(badBin, Buffer.from([1, 2, 3, 4, 5]));
      expect(await manager.queryFile(badBin, startFen)).toEqual([]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
