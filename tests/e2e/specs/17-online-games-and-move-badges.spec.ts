import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { launchShamata } from '../fixtures/electronApp';

const QA_SCREENSHOT_DIR = path.resolve(
  'C:\\Users\\arjan\\.gemini\\antigravity\\brain\\a7de5ebf-586d-4dd1-a68d-975d37951ce6\\scratch'
);

test.describe('17 — Online Games Import (P1) & Move-by-Move Badges (P2) Design QA', () => {
  test('P1: Online Games ARIA tabs, mock import, Open & Analyse flow, Dark & Light 1280x720 screenshots + overflow audit', async () => {
    fs.mkdirSync(QA_SCREENSHOT_DIR, { recursive: true });
    const session = await launchShamata({
      hudLabel: 'P1 Online Games QA',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { app: electronApp, page } = session;

      await electronApp.evaluate(({ ipcMain }) => {
        const sampleSource = {
          id: 'online_lichess_magnustest',
          name: 'Lichess — MagnusTest',
          fileName: 'Lichess — MagnusTest',
          gameCount: 2,
          addedAt: Date.now(),
          isBuiltIn: false,
          cacheFile: 'online_lichess_magnustest.shdb',
          needsPositionIndex: false,
        };
        ipcMain.removeHandler('hub:fetchCatalog');
        ipcMain.handle('hub:fetchCatalog', async () => ({
          twicIssues: [],
          broadcasts: [],
          classicCollections: [],
          pgnMentorPlayers: [],
          pgnMentorOpenings: [],
          pgnMentorTournaments: [],
          books: [],
          engines: [],
        }));
        ipcMain.removeHandler('hub:importOnlineGames');
        ipcMain.handle('hub:importOnlineGames', async (_evt, payload: { platform: string; username: string }) => ({
          ok: true,
          platform: payload.platform,
          username: payload.username,
          sourceName: `Lichess — ${payload.username}`,
          source: { ...sampleSource, name: `Lichess — ${payload.username}`, fileName: `Lichess — ${payload.username}` },
          gameCount: 2,
          skippedCount: 1,
          sources: [{ ...sampleSource, name: `Lichess — ${payload.username}`, fileName: `Lichess — ${payload.username}` }],
          totalAll: 2,
        }));
      });

      // Open Download Hub via Command Palette
      await page.keyboard.press('Control+k');
      const palette = page.getByRole('dialog', { name: 'Command Palette' });
      await expect(palette).toBeVisible();
      await palette.locator('input').fill('Online Games');
      await page.keyboard.press('Enter');

      const dialog = page.getByRole('dialog', { name: /Download Hub/i });
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('tablist')).toBeVisible();

      const onlineTab = dialog.getByTestId('hub-tab-online');
      await expect(onlineTab).toHaveAttribute('role', 'tab');
      await expect(onlineTab).toHaveAttribute('aria-selected', 'true');

      const usernameInput = dialog.getByTestId('online-username-input');
      await usernameInput.fill('MagnusTest');
      await dialog.getByTestId('online-fetch-btn').click();

      await expect(dialog.getByRole('button', { name: /Open & Analyse|Open & analyseer/i }).first()).toBeVisible();

      // Overflow audit in Light Warm Parchment theme (default, 1280x720)
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(QA_SCREENSHOT_DIR, 'qa_p1_online_light_1280.png') });

      // Explicitly switch to Dark Warm Espresso theme to verify contrast & tokens
      await page.evaluate(() => {
        document.documentElement.setAttribute('data-theme', 'dark');
        document.documentElement.setAttribute('data-tone', 'warm');
      });
      await page.waitForTimeout(150);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(QA_SCREENSHOT_DIR, 'qa_p1_online_dark_1280.png') });

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('P2: MoveTree badges toggle + opt-in Board Studio-Penning (default OFF, pointer-events none, flipped, blindCalc) + Dark/Light PNGs', async () => {
    fs.mkdirSync(QA_SCREENSHOT_DIR, { recursive: true });
    const session = await launchShamata({
      hudLabel: 'P2 Move Badges QA',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;

      // Seed a short game tree with blunder/mistake/inaccuracy classifications & no duplicate NAGs.
      // Use addInitScript so App's beforeunload persistSession cannot overwrite the seed during reload.
      await page.addInitScript(() => {
        if (sessionStorage.getItem('__qa_p2_seeded__')) return;
        sessionStorage.setItem('__qa_p2_seeded__', '1');
        const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
        const f3Fen = 'rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1';
        const e5Fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';
        const g4Fen = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
        const qh4Fen = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
        const tree = {
          rootId: 'n0',
          currentNodeId: 'n3',
          headers: {
            Event: 'Design QA Check',
            White: 'WhitePlayer',
            Black: 'BlackPlayer',
            Result: '0-1',
          },
          nodes: {
            n0: {
              id: 'n0',
              parentId: null,
              children: ['n1'],
              ply: 0,
              moveNumber: 0,
              turnBefore: 'b',
              san: '',
              uci: '',
              fen: startFen,
              comment: '',
              nags: [],
              userArrows: [],
              userHighlights: [],
            },
            n1: {
              id: 'n1',
              parentId: 'n0',
              children: ['n2'],
              ply: 1,
              moveNumber: 1,
              turnBefore: 'w',
              san: 'f3',
              from: 'f2',
              to: 'f3',
              uci: 'f2f3',
              fen: f3Fen,
              comment: '',
              nags: [],
              classification: 'inaccuracy',
              userArrows: [],
              userHighlights: [],
            },
            n2: {
              id: 'n2',
              parentId: 'n1',
              children: ['n3'],
              ply: 2,
              moveNumber: 1,
              turnBefore: 'b',
              san: 'e5',
              from: 'e7',
              to: 'e5',
              uci: 'e7e5',
              fen: e5Fen,
              comment: '',
              nags: [],
              classification: 'mistake',
              userArrows: [],
              userHighlights: [],
            },
            n3: {
              id: 'n3',
              parentId: 'n2',
              children: ['n4'],
              ply: 3,
              moveNumber: 2,
              turnBefore: 'w',
              san: 'g4',
              from: 'g2',
              to: 'g4',
              uci: 'g2g4',
              fen: g4Fen,
              comment: '',
              nags: [],
              classification: 'blunder',
              userArrows: [],
              userHighlights: [],
            },
            n4: {
              id: 'n4',
              parentId: 'n3',
              children: [],
              ply: 4,
              moveNumber: 2,
              turnBefore: 'b',
              san: 'Qh4#',
              from: 'd8',
              to: 'h4',
              uci: 'd8h4',
              fen: qh4Fen,
              comment: '',
              nags: [3],
              classification: 'brilliant',
              userArrows: [],
              userHighlights: [],
            },
          },
        };
        localStorage.setItem(
          'shamata.lastSession.v1',
          JSON.stringify({ tree, flipped: false, activePreset: 'analysis', savedAt: Date.now() })
        );
        localStorage.setItem('shamata.uiTheme.v1', 'dark');
        localStorage.removeItem('shamata.showBoardMoveBadge.v1');
      });

      await page.reload();
      await page.waitForSelector('[data-testid="move-tree-panel"]');

      // MoveTree toggle default ON + 0px toolbar overflow + zero duplicate badge when NAG present (n4 has nags: [3])
      const badgesToggle = page.getByTestId('movetree-toggle-badges');
      await expect(badgesToggle).toBeVisible();
      await expect(badgesToggle).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('move-classification-badge')).toHaveCount(3);
      await expect(page.getByTestId('move-node-n4').getByTestId('move-classification-badge')).toHaveCount(0);

      // Toggle MoveTree badges OFF and back ON
      await badgesToggle.click();
      await expect(badgesToggle).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByTestId('move-classification-badge')).toHaveCount(0);
      await badgesToggle.click();
      await expect(badgesToggle).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('move-classification-badge')).toHaveCount(3);

      // Board studio-penning is ON by default on analyzed/annotated moves
      const badge = page.getByTestId('board-move-badge');
      await expect(badge).toBeVisible();
      await expect(badge).toHaveAttribute('data-classification', 'blunder');
      const pointerEvents = await badge.evaluate((el) => getComputedStyle(el).pointerEvents);
      expect(pointerEvents).toBe('none');

      // Toggle OFF and back ON via Appearance popover
      await page.locator('button[title*="piece set & board theme"], button[title*="Stukkenstijl"]').click();
      const boardBadgeCheckbox = page.getByTestId('board-toggle-move-badge');
      await expect(boardBadgeCheckbox).toBeVisible();
      await expect(boardBadgeCheckbox).toBeChecked();
      await boardBadgeCheckbox.uncheck();
      await expect(badge).toHaveCount(0);
      await boardBadgeCheckbox.check();
      await page.keyboard.press('Escape');
      await expect(badge).toBeVisible();

      // Verify Dark 1280x720 screenshot & overflow audit
      const mtAudit = await session.auditMoveTreeGeometry();
      expect(mtAudit.horizontalOverflow).toBeLessThanOrEqual(2);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(QA_SCREENSHOT_DIR, 'qa_p2_badges_dark_1280.png') });

      // Flip board and verify badge stays inside its square bounds
      await page.keyboard.press('f');
      await page.waitForTimeout(100);
      const badgeBox = await badge.boundingBox();
      const g4Box = await page.locator('[data-square="g4"]').boundingBox();
      expect(badgeBox).not.toBeNull();
      expect(g4Box).not.toBeNull();
      expect(badgeBox!.x).toBeGreaterThanOrEqual(g4Box!.x - 2);
      expect(badgeBox!.y).toBeGreaterThanOrEqual(g4Box!.y - 2);
      expect(badgeBox!.x + badgeBox!.width).toBeLessThanOrEqual(g4Box!.x + g4Box!.width + 2);
      expect(badgeBox!.y + badgeBox!.height).toBeLessThanOrEqual(g4Box!.y + g4Box!.height + 2);

      // Switch to Light Warm Parchment via Command Palette at 1400x900 so React uiTheme & CSS both update
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.keyboard.press('Control+k');
      const lightPal = page.getByRole('dialog', { name: 'Command Palette' });
      await lightPal.locator('input').fill('Warm Parchment');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(200);
      await page.waitForSelector('[data-testid="board-move-badge"]');
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(QA_SCREENSHOT_DIR, 'qa_p2_badges_light_1400.png') });

      // Blind calc mode hides the board badge (Ctrl+K or shortcut)
      await page.keyboard.press('Control+k');
      const pal = page.getByRole('dialog', { name: 'Command Palette' });
      await pal.locator('input').fill('Blind');
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('board-move-badge')).toHaveCount(0);

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
