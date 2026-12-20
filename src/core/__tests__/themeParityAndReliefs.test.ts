import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BOARD_TEXTURES,
  BOARD_THEMES,
  getSquareSurfaceStyle,
} from '../../components/ChessPieces';
import type {
  LichessCompletedGameRecord,
  LichessLiveGameState,
} from '../../types/chess';
import {
  ENGLISH_DEFAULT_GOODBYE_CHAT,
  ENGLISH_DEFAULT_GREETING_CHAT,
  migrateLegacyLichessBotChat,
} from '../lichessBotConfig';
import {
  computeLichessBotSoundAction,
  resolveFollowedBotEvalCp,
} from '../lichessBotSound';

function assertValidSvgXml(svg: string): void {
  expect(svg.startsWith('<svg ')).toBe(true);
  expect(svg.endsWith('</svg>')).toBe(true);
  expect(svg).toContain("xmlns='http://www.w3.org/2000/svg'");
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)(?:\s[^<>]*?)?\s*(\/?)>/g;
  const stack: string[] = [];
  let match: RegExpExecArray | null;
  let totalMatchedLen = 0;
  while ((match = tagRe.exec(svg)) !== null) {
    totalMatchedLen += match[0].length;
    const full = match[0];
    const name = match[1];
    const selfClosing = match[2] === '/';
    if (full.startsWith('</')) {
      expect(stack.pop()).toBe(name);
    } else if (!selfClosing) {
      stack.push(name);
    }
  }
  expect(stack).toEqual([]);
  expect(totalMatchedLen).toBe(svg.length);
}

function makeBotGame(overrides: Partial<LichessLiveGameState> = {}): LichessLiveGameState {
  return {
    gameId: 'GAME0001',
    rated: false,
    variantKey: 'standard',
    speed: 'blitz',
    botColor: 'w',
    opponentName: 'Tester',
    opponentRating: 2000,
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
    lastEvalWhiteCp: 35,
    lastDepth: 15,
    lastNps: 800000,
    chatMessages: [],
    startedAt: 1000,
    ...overrides,
  };
}

describe('Board reliefs, Lichess Bot transitions & Theme CSS parity regressions', () => {
  it('generates valid SVG data URIs, zero shorthand background, and distinct adjacent backgroundPosition across all 10 themes × 6 textures × 64 seeds', () => {
    const themes = Object.values(BOARD_THEMES);
    const textures = BOARD_TEXTURES.map((t) => t.id);
    const intensities = [0, 1, 50, 65, 100, -10, 200];
    const seenSvgs = new Set<string>();

    expect(themes).toHaveLength(10);
    expect(textures).toHaveLength(6);

    for (const theme of themes) {
      for (const tex of textures) {
        for (const isLight of [true, false]) {
          for (const intensity of intensities) {
            const positions: string[] = [];
            for (let seed = 0; seed < 64; seed++) {
              const style = getSquareSurfaceStyle(theme, isLight, tex, intensity, seed);
              expect('background' in style).toBe(false);
              expect(typeof style.backgroundImage).toBe('string');

              const bgImg = style.backgroundImage as string;

              if (tex === 'none' || intensity <= 0) {
                expect(bgImg).toContain('linear-gradient(');
                expect(bgImg).not.toContain('data:image/svg+xml');
                expect(style.boxShadow).toBeUndefined();
                continue;
              }

              const uriMatch = bgImg.match(/url\("data:image\/svg\+xml,([^"]+)"\)/);
              expect(uriMatch).not.toBeNull();
              const decodedSvg = decodeURIComponent(uriMatch![1]);
              if (!seenSvgs.has(decodedSvg)) {
                assertValidSvgXml(decodedSvg);
                seenSvgs.add(decodedSvg);
              }

              if (tex === 'wood' || tex === 'marble' || tex === 'slate' || tex === 'linen') {
                expect(bgImg).not.toContain('repeating-linear-gradient');
              }

              if (tex === 'newspaper' && !isLight) {
                expect(bgImg).toContain('repeating-linear-gradient(-45deg,');
              } else if (tex === 'newspaper' && isLight) {
                expect(bgImg).not.toContain('repeating-linear-gradient');
              }

              expect(typeof style.backgroundPosition).toBe('string');
              positions.push(style.backgroundPosition as string);
            }

            if (tex !== 'none' && intensity > 0) {
              expect(new Set(positions).size).toBe(64);
              for (let r = 0; r < 8; r++) {
                for (let c = 0; c < 8; c++) {
                  const idx = r * 8 + c;
                  if (c < 7) expect(positions[idx]).not.toBe(positions[idx + 1]);
                  if (r < 7) expect(positions[idx]).not.toBe(positions[idx + 8]);
                }
              }
            }
          }
        }
      }
    }
    expect(seenSvgs.size).toBeGreaterThan(20);
  }, 30000);

  it('handles multi-ply jumps, game switching, abort/resign/mate completion, preset switching, and duplicate snapshots in computeLichessBotSoundAction', () => {
    const g1Start = makeBotGame({ gameId: 'G1', uciMoves: [], lastMoveSan: '' });
    const s0 = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [g1Start],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: null,
    });
    expect(s0.sound).toBeNull();

    // Multi-ply jump 0 -> 3
    const g1Ply3 = makeBotGame({
      gameId: 'G1',
      uciMoves: ['e2e4', 'e7e5', 'g1f3'],
      lastMoveSan: 'Nf3',
    });
    const s3 = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [g1Ply3],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: s0.nextState,
    });
    expect(s3.sound).toBe('move');

    // Repeated identical snapshot must not double-fire
    const s3Dup = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [g1Ply3],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: s3.nextState,
    });
    expect(s3Dup.sound).toBeNull();

    // Switch to second active game G2 at ply 4 -> no spurious move sound
    const g2Ply4 = makeBotGame({
      gameId: 'G2',
      uciMoves: ['d2d4', 'd7d5', 'c2c4', 'e7e6'],
      lastMoveSan: 'e6',
    });
    const sSwitch = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [g1Ply3, g2Ply4],
      recentGames: [],
      selectedLiveGameId: 'G2',
      prev: s3Dup.nextState,
    });
    expect(sSwitch.sound).toBeNull();
    expect(sSwitch.nextState?.gameId).toBe('G2');

    // G2 finishes in activeGames ('resign'), then moves to recentGames -> gameEnd fires once
    const sFinishActive = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [g1Ply3, { ...g2Ply4, status: 'resign' }],
      recentGames: [],
      selectedLiveGameId: 'G2',
      prev: sSwitch.nextState,
    });
    expect(sFinishActive.sound).toBe('gameEnd');

    const recentG2: LichessCompletedGameRecord = {
      gameId: 'G2',
      finishedAt: 5000,
      botColor: 'w',
      opponentName: 'Tester',
      opponentRating: 1800,
      rated: false,
      speed: 'blitz',
      result: '1-0',
      botOutcome: 'win',
      status: 'resign',
      plies: 4,
      pgn: '1. d4 d5 2. c4 e6 1-0',
    };
    const sMovedRecent = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [g1Ply3],
      recentGames: [recentG2],
      selectedLiveGameId: 'G2',
      prev: sFinishActive.nextState,
    });
    expect(sMovedRecent.sound).toBeNull();

    // 0-move abort directly into recentGames
    const sAbortPrev = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [makeBotGame({ gameId: 'G3', uciMoves: [], lastMoveSan: '', status: 'created' })],
      recentGames: [],
      selectedLiveGameId: 'G3',
      prev: null,
    });
    const sAbortEnd = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [],
      recentGames: [
        { ...recentG2, gameId: 'G3', status: 'aborted', result: '*', botOutcome: 'aborted', plies: 0 },
      ],
      selectedLiveGameId: null,
      prev: sAbortPrev.nextState,
    });
    expect(sAbortEnd.sound).toBe('gameEnd');

    // Preset switch away & back
    const sAway = computeLichessBotSoundAction({
      activePreset: 'analysis',
      activeGames: [g1Ply3],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: sSwitch.nextState,
    });
    expect(sAway).toEqual({ sound: null, nextState: null });

    const sBack = computeLichessBotSoundAction({
      activePreset: 'lichess-bot',
      activeGames: [g1Ply3],
      recentGames: [],
      selectedLiveGameId: 'G1',
      prev: sAway.nextState,
    });
    expect(sBack.sound).toBeNull();
    expect(sBack.nextState).toEqual({ gameId: 'G1', moveCount: 3, status: 'started' });
  });

  it('resolves falsy 0 and negative evals in resolveFollowedBotEvalCp and guards siteHeader/FEN mismatches', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const gZero = makeBotGame({ gameId: 'ZERO01', lastEvalWhiteCp: 0, currentFen: fen });
    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'lichess-bot',
        activeGames: [gZero],
        selectedLiveGameId: 'ZERO01',
        siteHeader: 'https://lichess.org/ZERO01',
        currentFen: fen,
      })
    ).toBe(0);

    const gNeg = makeBotGame({ gameId: 'NEG001', lastEvalWhiteCp: -150, currentFen: fen });
    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'lichess-bot',
        activeGames: [gNeg],
        selectedLiveGameId: 'NEG001',
        siteHeader: 'https://lichess.org/NEG001',
        currentFen: fen,
      })
    ).toBe(-150);

    const gNull = makeBotGame({ gameId: 'NULL01', lastEvalWhiteCp: null, currentFen: fen });
    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'lichess-bot',
        activeGames: [gNull],
        selectedLiveGameId: 'NULL01',
        siteHeader: 'https://lichess.org/NULL01',
        currentFen: fen,
      })
    ).toBeNull();

    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'lichess-bot',
        activeGames: [gZero],
        selectedLiveGameId: 'ZERO01',
        siteHeader: 'https://lichess.org/OTHER',
        currentFen: fen,
      })
    ).toBeNull();

    expect(
      resolveFollowedBotEvalCp({
        activePreset: 'lichess-bot',
        activeGames: [gZero],
        selectedLiveGameId: 'ZERO01',
        siteHeader: 'https://lichess.org/ZERO01',
        currentFen: gZero.initialFen,
      })
    ).toBeNull();
  });

  it('migrates padded legacy Dutch chat defaults across dash variants without clobbering partial user edits', () => {
    for (const dash of ['—', '–', '--', '-']) {
      const res = migrateLegacyLichessBotChat({
        greetingChat: `  Hallo! Succes en veel plezier   ${dash}   aangedreven door Shamata Chess Studio. \n`,
        goodbyeChat: '  Bedankt voor de partij!  ',
      });
      expect(res.migrated).toBe(true);
      expect(res.greetingChat).toBe(ENGLISH_DEFAULT_GREETING_CHAT);
      expect(res.goodbyeChat).toBe(ENGLISH_DEFAULT_GOODBYE_CHAT);
    }

    const partial = migrateLegacyLichessBotChat({
      greetingChat: 'Hallo! Succes en veel plezier — Shamata Studio',
      goodbyeChat: 'Bedankt voor de partij! GG',
    });
    expect(partial.migrated).toBe(false);
    expect(partial.greetingChat).toBe('Hallo! Succes en veel plezier — Shamata Studio');
    expect(partial.goodbyeChat).toBe('Bedankt voor de partij! GG');
  });

  it('ensures semantic --sh-* CSS tokens across all 8 environments, accent isolation, and panel token migration', () => {
    const rootDir = path.resolve(__dirname, '..', '..');
    const indexCss = fs.readFileSync(path.join(rootDir, 'index.css'), 'utf8');
    const lightCss = fs.readFileSync(path.join(rootDir, 'lightTheme.css'), 'utf8');

    // All 8 theme environments define the complete neutral token set while keeping --shamata-accent separate
    const semanticTokens = [
      '--sh-bg-app',
      '--sh-bg-panel',
      '--sh-bg-surface',
      '--sh-bg-elevated',
      '--sh-bg-subtle',
      '--sh-bg-input',
      '--sh-border-subtle',
      '--sh-border-strong',
      '--sh-text-primary',
      '--sh-text-secondary',
      '--sh-text-muted',
    ];
    for (const selector of [
      ':root {',
      'html[data-theme="light"] {',
      'html[data-theme="dark"][data-tone="cool"] {',
      'html[data-theme="light"][data-tone="cool"] {',
      'html[data-theme="dark"][data-tone="forest"] {',
      'html[data-theme="dark"][data-tone="burgundy"] {',
      'html[data-theme="dark"][data-tone="oled"] {',
      'html[data-theme="light"][data-tone="sage"] {',
    ]) {
      const start = indexCss.indexOf(selector);
      expect(start, `Missing block ${selector}`).toBeGreaterThan(-1);
      const end = indexCss.indexOf('}', start);
      const block = indexCss.slice(start, end + 1);
      for (const tok of semanticTokens) {
        expect(block).toContain(`${tok}:`);
      }
      expect(block).not.toContain('--shamata-accent');
    }
    expect(indexCss).toContain('html[data-theme][data-tone][data-custom-accent="true"]');
    expect(indexCss).toContain('--shamata-accent:');

    // MoveTreePanel.tsx uses semantic tokens for surfaces/borders/neutral text while preserving accent & NAG rules
    const moveTreeSrc = fs.readFileSync(path.join(rootDir, 'components', 'MoveTreePanel.tsx'), 'utf8');
    for (const cls of [
      'bg-[var(--sh-bg-panel)]',
      'bg-[var(--sh-bg-surface)]',
      'bg-[var(--sh-bg-subtle)]',
      'bg-[var(--sh-bg-elevated)]',
      'border-[var(--sh-border-subtle)]',
      'border-[var(--sh-border-strong)]',
      'text-[var(--sh-text-primary)]',
      'text-[var(--sh-text-secondary)]',
      'text-[var(--sh-text-muted)]',
      'border-[#8A6A3E]',
      'text-[#ECC48B]',
    ]) {
      expect(moveTreeSrc).toContain(cls);
    }
    expect(indexCss).toContain('html[data-theme="light"] [data-eval-bar="true"]');
    expect(lightCss).toContain('html[data-theme="light"] .nag-glyph[data-nag-code="1"]');

    // Migrated panels retain zero raw legacy neutral surface/text hex classes
    for (const panelFile of [
      'PlaySparPanel.tsx',
      'LichessBotPanel.tsx',
      'PreparationPanel.tsx',
      'MoveTreePanel.tsx',
      'PlayerRatingModal.tsx',
    ]) {
      const src = fs.readFileSync(path.join(rootDir, 'components', panelFile), 'utf8');
      expect(src).toContain('var(--sh-bg-');
      expect(src).not.toMatch(
        /\bbg-\[#(?:131211|141312|151413|161514|171614|171615|181715|191816|1A1917|1B1A18|1C1B19|1D1C1A|1E1D1B|1F1D1B|1F1E1C|24211E|24221F)\]/
      );
      expect(src).not.toMatch(/\btext-\[#(?:ECE7DF|F4EFE6|CFC8BC|9A938A|8E877E)\]/);
    }

    // LichessBotPanel.tsx Reset-to-English button uses semantic neutral text tokens
    const lichessBotSrc = fs.readFileSync(
      path.join(rootDir, 'components', 'LichessBotPanel.tsx'),
      'utf8'
    );
    const resetBtnBlock = lichessBotSrc.match(
      /data-testid="lichess-chat-reset-english"[\s\S]{0,600}/
    )?.[0];
    expect(resetBtnBlock).toBeDefined();
    expect(resetBtnBlock).toContain('text-[var(--sh-text-secondary)]');
    expect(resetBtnBlock).toContain('hover:text-[var(--sh-text-primary)]');

    // LiveBroadcastsModal.tsx tournament list button uses semantic hover tokens across Light & Dark themes
    const broadcastsSrc = fs.readFileSync(
      path.join(rootDir, 'components', 'LiveBroadcastsModal.tsx'),
      'utf8'
    );
    const tourBtnLine = broadcastsSrc
      .split('\n')
      .find((line) => line.includes('hover:text-[var(--sh-text-primary)]') && line.includes('border-transparent'));
    expect(tourBtnLine).toBeDefined();
    expect(tourBtnLine).toContain('hover:bg-[var(--sh-bg-elevated)]');
  });
});
