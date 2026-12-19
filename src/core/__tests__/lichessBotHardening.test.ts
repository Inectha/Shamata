import { describe, expect, it } from 'vitest';
import {
  computeBotReconnectDelayMs,
  createDefaultLichessBotConfig,
  exportLichessBotConfigJson,
  parseImportedLichessBotConfigJson,
} from '../lichessBotConfig';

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
});
