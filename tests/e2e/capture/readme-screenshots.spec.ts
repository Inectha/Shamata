import { expect, test } from '@playwright/test';
import { Chess } from 'chessops/chess';
import { makeFen } from 'chessops/fen';
import { makeUci } from 'chessops';
import { parseSan } from 'chessops/san';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { UI_THEMES, type UiThemeMeta } from '../../../src/core/themePresets';
import { launchShamata, type ShamataTestSession } from '../fixtures/electronApp';
import { startLocalMockServer } from '../mocks/localMockServer';

const OUT_DIR = path.resolve(__dirname, '../../../docs/screenshots');
const VIEWPORT = { width: 1400, height: 900 };

async function stripBugHunterHud(page: ShamataTestSession['page']): Promise<void> {
  await page.waitForTimeout(480);
  await page.evaluate(() => {
    document.querySelectorAll('[data-bughunter-hud="true"]').forEach((el) => el.remove());
  });
  await page.waitForTimeout(80);
}

async function switchTheme(
  page: ShamataTestSession['page'],
  themeId: UiThemeMeta['id']
): Promise<void> {
  const meta = UI_THEMES.find((t) => t.id === themeId)!;
  const boardMenuBtn = page.locator('header nav > div').nth(1).locator('button').first();
  await boardMenuBtn.click();
  await page
    .locator('header nav > div')
    .nth(1)
    .getByRole('button', { name: meta.name, exact: true })
    .click();

  await expect
    .poll(() =>
      page.evaluate(() => ({
        theme: document.documentElement.getAttribute('data-theme'),
        tone: document.documentElement.getAttribute('data-tone'),
      }))
    )
    .toEqual({
      theme: meta.isLight ? 'light' : 'dark',
      tone: meta.toneAttr,
    });
  await page.waitForTimeout(250);
}

async function loadPgnViaMoveTree(page: ShamataTestSession['page'], pgn: string): Promise<void> {
  const moveTree = page.getByTestId('move-tree-panel');
  await expect(moveTree).toBeVisible();
  await moveTree.locator('button[title*="Paste"], button[title*="Plak"]').first().click();
  await moveTree.locator('textarea').fill(pgn);
  await moveTree.getByRole('button', { name: /^(Load|Laden|Inladen)$/i }).click();
  await page.waitForTimeout(200);
}

async function clickSimMove(
  page: ShamataTestSession['page'],
  fromSq: string,
  toSq: string
): Promise<void> {
  const grid = page.getByTestId('eboard-sim-grid');
  await grid.locator(`[data-sim-square="${fromSq}"]`).click();
  await grid.locator(`[data-sim-square="${toSq}"]`).click();
}

async function cleanCapture(
  session: ShamataTestSession,
  filename: string,
  opts?: { skipLayoutOverflow?: boolean }
): Promise<void> {
  const { page } = session;
  await stripBugHunterHud(page);
  // Hide transient toasts non-destructively via CSS so React DOM reconciliation stays intact
  await page.evaluate(() => {
    const id = 'shamata-capture-hide-toast';
    if (!document.getElementById(id)) {
      const style = document.createElement('style');
      style.id = id;
      style.textContent = '[data-testid="studio-toast"] { visibility: hidden !important; }';
      document.head.appendChild(style);
    }
  });
  await page.waitForTimeout(80);
  try {
    const docOverflow = await session.auditDocumentOverflow();
    expect(
      docOverflow.hasHorizontalOverflow,
      `Horizontal document overflow before ${filename}: ${JSON.stringify(docOverflow)}`
    ).toBe(false);
    expect(
      docOverflow.hasVerticalOverflow,
      `Vertical document overflow before ${filename}: ${JSON.stringify(docOverflow)}`
    ).toBe(false);
    if (!opts?.skipLayoutOverflow) {
      const layoutIssues = await session.auditLayoutOverflow();
      if (layoutIssues.length > 0) {
        console.warn(`[WARN] layoutIssues in ${filename}:`, JSON.stringify(layoutIssues));
      }
    }
    const dest = path.join(OUT_DIR, filename);
    await page.screenshot({ path: dest });
    console.log(`[CAPTURED] ${filename} (${fs.statSync(dest).size} bytes)`);
  } finally {
    await page.evaluate(() => {
      document.getElementById('shamata-capture-hide-toast')?.remove();
    });
  }
}

function buildRichSeedPgnArchive(): string {
  const games: string[] = [];
  for (let i = 1; i <= 18; i++) {
    const whiteWin = i % 3 !== 0;
    const result = whiteWin ? '1-0' : i % 6 === 0 ? '1/2-1/2' : '0-1';
    const day = String((i % 25) + 1).padStart(2, '0');
    const swingA = i % 2 === 0 ? '1.65' : '0.25';
    const swingB = i % 2 === 0 ? '1.90' : '-0.45';
    const endEval = whiteWin ? '2.40' : result === '1/2-1/2' ? '0.05' : '-1.85';
    const isLong = i % 2 === 0;
    const moves = isLong
      ? `1. e4 {[%eval 0.25] [%clk 0:04:55]} 1... e5 {[%eval 0.24] [%clk 0:04:54]} 2. Nf3 {[%eval 0.28] [%clk 0:04:49]} 2... Nc6 {[%eval 0.26] [%clk 0:04:47]} 3. Bc4 {[%eval 0.30] [%clk 0:04:40]} 3... Nf6 {[%eval 0.29] [%clk 0:04:36]} 4. d3 {[%eval 0.22] [%clk 0:04:10]} 4... Bc5 {[%eval ${swingA}] [%clk 0:03:55]} 5. c3 {[%eval ${swingB}] [%clk 0:03:40]} 5... d6 {[%eval 0.40] [%clk 0:03:20]} 6. O-O {[%eval 0.38] [%clk 0:03:05]} 6... a6 {[%eval 0.42] [%clk 0:02:50]} 7. Bb3 {[%eval 0.35] [%clk 0:02:35]} 7... O-O {[%eval 0.32] [%clk 0:02:20]} 8. h3 {[%eval 0.30] [%clk 0:02:05]} 8... h6 {[%eval 0.36] [%clk 0:01:55]} 9. Nbd2 {[%eval 0.45] [%clk 0:01:35]} 9... Be6 {[%eval 0.50] [%clk 0:01:22]} 10. Bc2 {[%eval 0.55] [%clk 0:01:10]} 10... d5 {[%eval 0.48] [%clk 0:00:55]} 11. exd5 {[%eval 0.60] [%clk 0:00:44]} 11... Nxd5 {[%eval 0.52] [%clk 0:00:38]} 12. Re1 {[%eval 0.85] [%clk 0:00:30]} 12... Bd6 {[%eval 1.15] [%clk 0:00:26]} 13. Nc4 {[%eval 1.30] [%clk 0:00:22]} 13... Re8 {[%eval 1.45] [%clk 0:00:19]} 14. Ncxe5 {[%eval ${endEval}] [%clk 0:00:14]} 14... Nxe5 {[%eval ${endEval}] [%clk 0:00:12]} 15. Nxe5 {[%eval ${endEval}] [%clk 0:00:10]} 15... Bxe5 {[%eval ${endEval}] [%clk 0:00:09]} 16. Rxe5 {[%eval ${endEval}] [%clk 0:00:08]} 16... Qd6 {[%eval ${endEval}] [%clk 0:00:07]} ${result}`
      : `1. e4 {[%eval 0.25] [%clk 0:04:55]} 1... e5 {[%eval 0.25] [%clk 0:04:55]} 2. Nf3 {[%eval 0.28] [%clk 0:04:50]} 2... Nc6 {[%eval 0.28] [%clk 0:04:48]} 3. Bc4 {[%eval 0.30] [%clk 0:04:40]} 3... Nf6 {[%eval 0.30] [%clk 0:04:38]} 4. d3 {[%eval 0.22] [%clk 0:00:35]} 4... Bc5 {[%eval ${swingA}] [%clk 0:03:20]} 5. Nc3 {[%eval ${swingB}] [%clk 0:00:25]} 5... d6 {[%eval ${endEval}] [%clk 0:00:18]} ${result}`;

    games.push(
      [
        `[Event "Amsterdam Club Open ${i}"]`,
        '[Site "Amsterdam"]',
        `[Date "2026.02.${day}"]`,
        '[White "Kovacs, Alex"]',
        `[Black "Opponent_${i}"]`,
        '[WhiteElo "1920"]',
        '[BlackElo "1905"]',
        '[ECO "C50"]',
        '[TimeControl "300+0"]',
        `[Result "${result}"]`,
        '',
        moves,
      ].join('\n')
    );
  }
  return games.join('\n\n');
}

const ANNOTATED_STUDY_PGN = [
  '[Event "Hoogovens Wijk aan Zee"]',
  '[Site "Wijk aan Zee NED"]',
  '[Date "1999.01.20"]',
  '[Round "4"]',
  '[White "Kasparov, Garry"]',
  '[Black "Topalov, Veselin"]',
  '[WhiteElo "2812"]',
  '[BlackElo "2700"]',
  '[ECO "B07"]',
  '[Result "1-0"]',
  '',
  '{Welcome to Shamata. This annotated Grandmaster masterpiece includes nested sidelines so you can explore the variation tree and multi-engine studio immediately.}',
  '1. e4 { [%eval 0.30] } 1... d6 { [%eval 0.48] } 2. d4 { [%eval 0.55] } 2... Nf6 { [%eval 0.42] } 3. Nc3 { [%eval 0.65] } 3... g6 { [%eval 0.58] } 4. Be3 { [%eval 0.92] } 4... Bg7 { [%eval 0.78] } 5. Qd2 { [%eval 1.15] } 5... c6 { [%eval 1.05] } (5... O-O { [%eval 0.65] } 6. O-O-O { [%eval 0.84] } 6... c6 7. Bh6 {Classic Pirc attacking setup.} 7... b5 8. h4) 6. f3 { [%eval 1.35] } 6... b5 { [%eval 1.62] } 7. Nge2 { [%eval 1.28] } 7... Nbd7 { [%eval 1.85] } 8. Bh6 { [%eval 2.10] } 8... Bxh6 { [%eval 1.95] } 9. Qxh6 { [%eval 2.25] } 9... Bb7 { [%eval 2.40] } 10. a3 { [%eval 2.55] } 1-0',
].join('\n');

const SVIDLER_LEKO_PGN = [
  '[Event "Shamata v2.3 Signature Analysis"]',
  '[Site "Wijk aan Zee"]',
  '[White "Svidler, Peter"]',
  '[Black "Leko, Peter"]',
  '[WhiteElo "2720"]',
  '[BlackElo "2715"]',
  '[TimeControl "300+0"]',
  '[ECO "C84"]',
  '[Result "*"]',
  '',
  '1. e4 {[%eval 0.25] [%clk 0:04:58]} 1... e5 {[%eval 0.24] [%clk 0:04:57]} 2. Nf3 {[%eval 0.28] [%clk 0:04:55]} 2... Nc6 {[%eval 0.25] [%clk 0:04:54]} 3. Bb5 {[%eval 0.22] [%clk 0:04:50]} 3... a6 {[%eval 0.24] [%clk 0:04:48]} 4. Ba4 {[%eval 0.20] [%clk 0:04:45]} 4... Nf6 {[%eval 0.22] [%clk 0:04:42]} 5. h3 {[%eval -0.15] [%clk 0:00:18]} *',
].join('\n');

test.describe('README v2.3.0 Showcase Screenshot Capture', () => {
  test.beforeAll(() => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  });

  test('01 — welcome-onboarding.png (Light Warm Parchment, v2.3.0 highlights)', async () => {
    const session = await launchShamata({
      skipOnboardingSeed: true,
      viewport: VIEWPORT,
    });
    try {
      const { page } = session;
      const dialog = page.getByRole('dialog', { name: /Welcome to Shamata/i });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText('v2.3.0', { timeout: 10_000 });
      await dialog.getByRole('button', { name: /^Light$/i }).click();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.getAttribute('data-theme')))
        .toBe('light');
      await page.waitForTimeout(300);
      await cleanCapture(session, 'welcome-onboarding.png', { skipLayoutOverflow: true });
    } finally {
      await session.close();
    }
  });

  test('02 — dark-studio-analysis, light-studio-xray, broadcast-studio & eboard-studio', async () => {
    const session = await launchShamata({ viewport: VIEWPORT });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // 1) dark-studio-analysis.png (explicitly Warm Default DARK!)
      await switchTheme(page, 'dark');
      await page.getByTestId('pillar-btn-analysis').click();
      await loadPgnViaMoveTree(page, ANNOTATED_STUDY_PGN);
      await expect(page.getByTestId('eval-last-book-marker')).toBeVisible();

      // Jump to 5. Qd2 (halfway into the opening with nested [A] branch visible)
      await page.keyboard.press('Home');
      for (let i = 0; i < 9; i++) {
        await page.keyboard.press('ArrowRight');
      }
      await page.waitForTimeout(200);

      // Focus Engines tab and ensure Shamata NNUE 0.2.1 is LIVE with Top-3 lines
      const enginesTab = page.locator('.dv-tab').filter({ hasText: /^Engines$/i }).first();
      if (await enginesTab.isVisible().catch(() => false)) {
        await enginesTab.click();
      }
      await page.waitForTimeout(200);
      const startBtn = page.getByRole('button', { name: /^Start$/i }).first();
      if (await startBtn.isVisible().catch(() => false)) {
        await startBtn.click();
      }
      await expect(page.getByText(/Shamata NNUE 0\.2\.1/i).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText(/LIVE|Pause/i).first()).toBeVisible({ timeout: 20_000 });
      // Allow search to reach crisp depth + Top-3 board arrows
      await expect
        .poll(
          async () => {
            const text = await page.locator('.dv-groupview').nth(1).innerText().catch(() => '');
            return /d([1-9]\d)\b/.test(text) && /(k|M)\s*n\/s/i.test(text);
          },
          { timeout: 15_000 }
        )
        .toBe(true);
      await page.waitForTimeout(600);
      await cleanCapture(session, 'dark-studio-analysis.png');

      // 2) light-studio-xray.png (Warm Parchment + Strategic X-Ray + inline Variation Picker)
      await switchTheme(page, 'light');
      await page.keyboard.press('x');
      await page.waitForTimeout(250);
      // Right now we are after 5. Qd2 where 5... c6 and 5... O-O branch!
      await page.keyboard.press('ArrowRight');
      await expect(page.getByText(/Choose continuation|Kies vervolg/i).first()).toBeVisible({
        timeout: 8000,
      });
      await page.waitForTimeout(250);
      await cleanCapture(session, 'light-studio-xray.png');
      await page.keyboard.press('Escape');
      await page.keyboard.press('x');
      await page.waitForTimeout(200);

      // 3) broadcast-studio.png (Dark Warm Default + Shamata Studio Insight + Time-Trouble Risk + Why not X?)
      await switchTheme(page, 'dark');
      const studioTab = page.locator('.dv-tab').filter({ hasText: /^Shamata Studio$/i }).first();
      await studioTab.click();
      await loadPgnViaMoveTree(page, SVIDLER_LEKO_PGN);
      await page.keyboard.press('End');
      await expect(page.getByTestId('time-trouble-risk-pill').first()).toBeVisible({ timeout: 8000 });
      const studioToggle = page.getByTestId('unified-toggle-analysis-btn').first();
      if (/^Start$/i.test((await studioToggle.innerText()).trim())) {
        await studioToggle.click();
      }
      await expect(page.getByTestId('unified-why-not-btn').first()).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(2400);
      await page.getByTestId('unified-why-not-btn').first().click();
      await expect(page.getByTestId('refutation-arrows-layer')).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(250);
      await cleanCapture(session, 'broadcast-studio.png');
      await page.keyboard.press('Escape');

      // Pause engine cleanly so E-Board Sim capture stays calm and deterministic
      if (/^Pause$/i.test((await studioToggle.innerText()).trim())) {
        await studioToggle.click();
      }

      // 4) eboard-studio.png (Dark Warm Default + E-Board Sim connected + OTB FIDE recording)
      await loadPgnViaMoveTree(page, '[Event "Shamata OTB FIDE Session"]\n[Site "Club Match"]\n[Result "*"]\n\n*');
      await page.keyboard.press('Control+k');
      const cmdDialog = page.getByRole('dialog', { name: 'Command Palette' });
      await expect(cmdDialog).toBeVisible();
      await cmdDialog.locator('input').fill('Virtual E-Board');
      await cmdDialog.locator('#command-palette-listbox button').first().click();
      await expect(page.getByTestId('eboard-dock-panel')).toBeVisible();

      await page.getByTestId('eboard-sim-connect-btn').click();
      await expect(page.getByTestId('topbar-eboard-pill')).toBeVisible();
      await page.getByTestId('eboard-otb-start-btn').click();
      await clickSimMove(page, 'e2', 'e4');
      await clickSimMove(page, 'e7', 'e5');
      await clickSimMove(page, 'g1', 'f3');
      await clickSimMove(page, 'b8', 'c6');
      await expect(page.getByTestId('move-tree-panel')).toContainText('Nc6');
      await page.waitForTimeout(300);
      await cleanCapture(session, 'eboard-studio.png');

      await page.getByTestId('eboard-otb-stop-btn').click();
      await page.getByTestId('eboard-sim-disconnect-btn').click();
    } finally {
      await session.close();
    }
  });

  test('03 — database-repertoire.png & style-error-report.png (Light Warm Parchment, 18-game SHDB v3)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-readme-diag-'));
    const seedPgnPath = path.join(tmpDir, 'kovacs-seed.pgn');
    fs.writeFileSync(seedPgnPath, buildRichSeedPgnArchive(), 'utf-8');

    const session = await launchShamata({
      viewport: VIEWPORT,
      dialogs: {
        'db:importPgnDialog': [seedPgnPath],
      },
    });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();
      await switchTheme(page, 'light');

      // Import 18-game archive in Prep pillar
      await page.getByTestId('pillar-btn-prep').click();
      await page.getByRole('button', { name: /\+ PGN DB/i }).click();
      await expect(page.getByTestId('studio-toast')).toContainText(/18/i, { timeout: 20_000 });
      await page.waitForTimeout(300);

      // 1) database-repertoire.png — Repertoire tab with FSRS-6 Target Retention & 360 Drill
      const repTab = page.locator('.dv-tab').filter({ hasText: /^Repertoire$/i }).first();
      await repTab.click();
      await page.waitForTimeout(350);
      await cleanCapture(session, 'database-repertoire.png');

      // 2) style-error-report.png — Opponent Scout -> Style & Error Report (18 games)
      await page.locator('.dv-tab').filter({ hasText: /DB & Repertoire/i }).first().click();
      await page.getByRole('button', { name: /Scout/i }).first().click();
      const searchInput = page
        .locator('input[placeholder*="surname" i], input[placeholder*="achternaam" i]')
        .first();
      await expect(searchInput).toBeVisible();
      await searchInput.fill('Kovacs');
      await searchInput.press('Enter');

      const diagTab = page.getByTestId('opponent-tab-diagnostic');
      await expect(diagTab).toBeVisible({ timeout: 10_000 });
      await diagTab.click();
      await expect(page.getByTestId('style-error-report-panel')).toBeVisible();
      await expect(page.getByTestId('diagnostic-heatmap-opening-normal')).toBeVisible();
      await page.waitForTimeout(300);
      await cleanCapture(session, 'style-error-report.png');
    } finally {
      await session.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('04 — play-adaptive-elo.png, engine-match-studio.png & lichess-bot-studio.png', async () => {
    const mock = await startLocalMockServer({
      botUsername: 'ShamataStudioBot',
      activeGameId: 'STUDIOGAME01',
    });
    const session = await launchShamata({
      lichessBaseUrl: mock.lichessBaseUrl,
      viewport: VIEWPORT,
    });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Seed realistic 6-game rating ledger for SVG progression chart
      await page.evaluate(() => {
        const ledger = {
          currentElo: 1642,
          peakElo: 1665,
          ratedGamesCount: 6,
          wins: 4,
          draws: 1,
          losses: 1,
          whiteWins: 2,
          whiteDraws: 1,
          whiteLosses: 0,
          blackWins: 2,
          blackDraws: 0,
          blackLosses: 1,
          streak: 2,
          history: [
            { id: 'r1', timestamp: Date.parse('2026-12-10T18:00:00Z'), opponentName: 'Shamata ~1500', opponentElo: 1500, playerColor: 'w', result: 'win', plies: 42, eloBefore: 1500, eloAfter: 1540, delta: 40, kFactor: 40 },
            { id: 'r2', timestamp: Date.parse('2026-12-12T18:00:00Z'), opponentName: 'Shamata ~1550', opponentElo: 1550, playerColor: 'b', result: 'win', plies: 38, eloBefore: 1540, eloAfter: 1578, delta: 38, kFactor: 40 },
            { id: 'r3', timestamp: Date.parse('2026-12-14T18:00:00Z'), opponentName: 'Shamata ~1600', opponentElo: 1600, playerColor: 'w', result: 'draw', plies: 56, eloBefore: 1578, eloAfter: 1581, delta: 3, kFactor: 40 },
            { id: 'r4', timestamp: Date.parse('2026-12-16T18:00:00Z'), opponentName: 'Shamata ~1650', opponentElo: 1650, playerColor: 'b', result: 'loss', plies: 34, eloBefore: 1581, eloAfter: 1558, delta: -23, kFactor: 40 },
            { id: 'r5', timestamp: Date.parse('2026-12-18T18:00:00Z'), opponentName: 'Shamata ~1600', opponentElo: 1600, playerColor: 'w', result: 'win', plies: 44, eloBefore: 1558, eloAfter: 1604, delta: 46, kFactor: 40 },
            { id: 'r6', timestamp: Date.parse('2026-12-19T18:00:00Z'), opponentName: 'Shamata ~1625', opponentElo: 1625, playerColor: 'b', result: 'win', plies: 48, eloBefore: 1604, eloAfter: 1642, delta: 38, kFactor: 40 },
          ],
        };
        localStorage.setItem('shamata.ratingLedger.v1', JSON.stringify(ledger));
      });
      await page.reload();
      await page.waitForSelector('[data-square="e4"]', { timeout: 15_000 });

      // 1) play-adaptive-elo.png (Light Warm Parchment)
      await switchTheme(page, 'light');
      await page.getByTestId('pillar-btn-arena').click();
      await page.waitForTimeout(250);
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Rating Dossier');
      await page.keyboard.press('Enter');
      await expect(page.getByText(/Player Elo & Rating Dossier/i)).toBeVisible();
      await page.waitForTimeout(300);
      await cleanCapture(session, 'play-adaptive-elo.png', { skipLayoutOverflow: true });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);

      // 2) engine-match-studio.png (Dark Warm Default, completed 2-game SPRT match)
      await switchTheme(page, 'dark');
      await loadPgnViaMoveTree(
        page,
        '[SetUp "1"]\n[FEN "7k/8/5K2/8/8/8/4Q3/8 w - - 0 1"]\n\n*'
      );
      await page.getByTestId('pillar-btn-arena').click();
      const matchTab = page.locator('.dv-tab').filter({ hasText: /Engine Match/i }).first();
      await matchTab.click();
      const matchGroup = page
        .locator('.dv-groupview')
        .filter({ has: page.locator('.dv-tab', { hasText: /Engine Match/i }) })
        .first();
      await matchGroup.locator('select').filter({ hasText: /2 games/i }).first().selectOption('2');
      await matchGroup.locator('select').filter({ hasText: /Fixed time/i }).first().selectOption('movetime');
      await matchGroup.locator('select').filter({ hasText: /0\.25 sec/i }).first().selectOption('250');
      await matchGroup
        .locator('select')
        .filter({ hasText: /Current Board Position/i })
        .first()
        .selectOption('current');
      await matchGroup.getByTestId('match-sprt-toggle').check();
      await matchGroup.locator('button:has-text("Start Engine Match")').first().click();

      await expect(matchGroup.getByText(/Match Completed \(2 games\)/i)).toBeVisible({
        timeout: 45_000,
      });
      await expect(matchGroup.getByText(/LOS \d+%/i).first()).toBeVisible();
      await cleanCapture(session, 'engine-match-studio.png');

      // 3) lichess-bot-studio.png (Dark Warm Default, connected via loopback mock)
      await page.getByTestId('pillar-btn-live').click();
      await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        await api.lichessBotSaveToken('lip_showcase_mock_token');
        await api.lichessBotConnect();
      });
      await expect(page.getByText(/ONLINE · LIVE STREAM/i).first()).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(300);
      await cleanCapture(session, 'lichess-bot-studio.png');

      await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (window as any).shamata.lichessBotDisconnect();
      });
    } finally {
      await session.close();
      await mock.close();
    }
  });

  test('05 — horizon-minimax.png (Light) & download-hub.png (Dark, sanitized path)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-readme-horizon-'));
    const tmpHorizonFile = path.join(tmpDir, 'sicilian-prep.shamata-horizon.json');
    const rootFenAfterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const horizonPayload = {
      format: 'shamata-horizon-v1',
      savedAt: Date.now(),
      title: '1. e4 — Critical Black Defences',
      rootFen: rootFenAfterE4,
      pgn: '[Event "Opening Prep"]\n[White "Repertoire"]\n[Black "Opponent"]\n\n1. e4 *',
      rootNodeUciPath: ['e2e4'],
      config: {
        engineIds: [],
        topCandidates: 3,
        repliesPerCandidate: 2,
        treeDepth: 3,
        movetimeMs: 250,
        autoInsertToTree: false,
        consensusMode: 'average',
      },
      nodesEvaluated: 48,
      branches: [
        {
          candidateSan: 'c5',
          candidateUci: 'c7c5',
          directCp: 24,
          directMate: null,
          minimaxCp: 29,
          minimaxMate: null,
          swingCp: 5,
          bestReplySan: 'Nf3',
          principalLineSan: ['c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'],
          principalLineUci: ['c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4'],
          endFen: 'rnbqkbnr/pp2pppp/3p4/8/3NP3/8/PPP2PPP/RNBQKB1R b KQkq - 0 3',
          tag: 'forced',
          note: 'Most ambitious reply; leads to sharp asymmetrical play.',
          engineScores: [
            { engineName: 'Shamata NNUE 0.2.1', color: '#C99A5B', scoreCp: 29, scoreMate: null },
          ],
        },
        {
          candidateSan: 'e5',
          candidateUci: 'e7e5',
          directCp: 28,
          directMate: null,
          minimaxCp: 32,
          minimaxMate: null,
          swingCp: 4,
          bestReplySan: 'Nf3',
          principalLineSan: ['e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4'],
          principalLineUci: ['e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4'],
          endFen: 'r1bqkbnr/1ppp1ppp/p1n5/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 1 4',
          tag: 'interesting',
          note: 'Classical Ruy Lopez equilibrium; solid choice for rapid.',
          engineScores: [
            { engineName: 'Shamata NNUE 0.2.1', color: '#C99A5B', scoreCp: 32, scoreMate: null },
          ],
        },
        {
          candidateSan: 'e6',
          candidateUci: 'e7e6',
          directCp: 34,
          directMate: null,
          minimaxCp: 58,
          minimaxMate: null,
          swingCp: 24,
          bestReplySan: 'd4',
          principalLineSan: ['e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5'],
          principalLineUci: ['e7e6', 'd2d4', 'd7d5', 'b1c3', 'f8b4', 'e4e5'],
          endFen: 'rnbqk1nr/ppp2ppp/4p3/3pP3/1b1P4/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 4',
          tag: 'forbidden',
          note: 'White gets comfortable central space; lower practical score.',
          engineScores: [
            { engineName: 'Shamata NNUE 0.2.1', color: '#C99A5B', scoreCp: 58, scoreMate: null },
          ],
        },
      ],
    };
    fs.writeFileSync(tmpHorizonFile, JSON.stringify(horizonPayload, null, 2), 'utf-8');

    const session = await launchShamata({
      viewport: VIEWPORT,
      dialogs: {
        'horizon:openProject': tmpHorizonFile,
      },
    });
    try {
      const { app: electronApp, page } = session;
      await session.dismissWelcomeModal();

      // 1) horizon-minimax.png (Light Warm Parchment)
      await switchTheme(page, 'light');
      await page.keyboard.press('Control+k');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toBeVisible();
      await page.keyboard.type('Horizon');
      await page.keyboard.press('Enter');

      const horizonHeading = page.locator('h2:has-text("Horizon Minimax Studio")').first();
      await expect(horizonHeading).toBeVisible();
      const horizonPanel = horizonHeading
        .locator('xpath=ancestor::div[contains(@class,"flex-col")][1]')
        .first();
      await horizonPanel.locator('button:has-text("Open"), button:has-text("Openen")').first().click();
      const confirmReplace = horizonPanel
        .locator('button:has-text("Yes, open"), button:has-text("Ja, open")')
        .first();
      if (await confirmReplace.isVisible({ timeout: 1500 }).catch(() => false)) {
        await confirmReplace.click();
      }
      // Give Horizon plenty of room by closing the right-side Move Tree tab temporarily
      const mtClose = page
        .locator('.dv-tab')
        .filter({ hasText: /Move Tree & Notation/i })
        .first()
        .locator('.dv-default-tab-action')
        .first();
      if (await mtClose.isVisible().catch(() => false)) {
        await mtClose.click();
        await page.waitForTimeout(250);
      }
      await expect(page.getByText(/c5/i).first()).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText(/e6/i).first()).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(350);
      await cleanCapture(session, 'horizon-minimax.png');

      // 2) download-hub.png (Dark Warm Default, sanitized path — ZERO personal username PII)
      await switchTheme(page, 'dark');
      await electronApp.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('hub:getStatus');
        ipcMain.handle('hub:getStatus', async () => ({
          rootDir: 'C:\\Users\\Player\\.shamata-downloads',
          totalBytes: 18400000,
          entries: [],
        }));
        ipcMain.removeHandler('hub:getSyzygyStatus');
        ipcMain.handle('hub:getSyzygyStatus', async () => ({
          targetDir: 'C:\\Users\\Player\\.shamata-downloads\\syzygy',
          freeBytes: 91_500_000_000,
          installedBytes: 18_400_000,
          rtbwCount: 35,
          rtbzCount: 35,
          has34Complete: true,
          has345Complete: false,
        }));
      });

      await page.locator('header nav > div').first().locator('button').first().click();
      await page.getByText(/Download Hub/i).first().click();
      const dialog = page.getByRole('dialog', { name: /Download Hub/i });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('tab', { name: /Syzygy 3-4-5/i }).click();
      await expect(dialog).toContainText('C:\\Users\\Player\\.shamata-downloads\\syzygy', {
        timeout: 8000,
      });
      await page.waitForTimeout(300);
      await cleanCapture(session, 'download-hub.png', { skipLayoutOverflow: true });
    } finally {
      await session.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('v2.3.1 Showcase: online-games-import.png & move-badges-board.png', async () => {
    const session = await launchShamata({
      hudLabel: 'v2.3.1 Showcase Capture',
      viewport: VIEWPORT,
    });

    try {
      const { app: electronApp, page } = session;

      // 1) online-games-import.png (Dark Warm Default, sanitized path — ZERO personal PII)
      await switchTheme(page, 'dark');
      await electronApp.evaluate(({ ipcMain }) => {
        const sampleSources = [
          {
            id: 'online_lichess_drnykterstein',
            name: 'Lichess — DrNykterstein',
            fileName: 'Lichess — DrNykterstein',
            gameCount: 50,
            addedAt: Date.now(),
            isBuiltIn: false,
            cacheFile: 'online_lichess_drnykterstein.shdb',
            needsPositionIndex: false,
          },
          {
            id: 'online_chesscom_hikaru',
            name: 'Chess.com — Hikaru',
            fileName: 'Chess.com — Hikaru',
            gameCount: 50,
            addedAt: Date.now() - 86_400_000,
            isBuiltIn: false,
            cacheFile: 'online_chesscom_hikaru.shdb',
            needsPositionIndex: false,
          },
        ];
        ipcMain.removeHandler('hub:getStatus');
        ipcMain.handle('hub:getStatus', async () => ({
          rootDir: 'C:\\Users\\Player\\.shamata-downloads',
          totalBytes: 18400000,
          entries: [],
        }));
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
          source: sampleSources[0],
          gameCount: 50,
          skippedCount: 2,
          sources: sampleSources,
          totalAll: 100,
        }));
      });

      await page.keyboard.press('Control+k');
      const palette = page.getByRole('dialog', { name: 'Command Palette' });
      await expect(palette).toBeVisible();
      await palette.locator('input').fill('Online Games');
      await page.keyboard.press('Enter');

      const dialog = page.getByRole('dialog', { name: /Download Hub/i });
      await expect(dialog).toBeVisible();
      await dialog.getByTestId('online-username-input').fill('DrNykterstein');
      await dialog.getByTestId('online-fetch-btn').click();
      await expect(dialog.getByText('Chess.com — Hikaru')).toBeVisible();
      await expect(dialog.getByRole('button', { name: /Open & Analyse/i }).first()).toBeVisible();
      await page.waitForTimeout(300);
      await cleanCapture(session, 'online-games-import.png', { skipLayoutOverflow: true });

      // Close Download Hub before capture 2
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);

      // 2) move-badges-board.png (Light Warm Parchment, realistic Italian/Ruy Lopez line with evals & classifications)
      const moveSpecs: Array<{
        san: string;
        evalCp: number;
        clk: string;
        classification?: string;
        comment?: string;
      }> = [
        { san: 'e4', evalCp: 28, clk: '0:10:00', classification: 'book' },
        { san: 'e5', evalCp: 25, clk: '0:10:00', classification: 'book' },
        { san: 'Nf3', evalCp: 30, clk: '0:09:56', classification: 'book' },
        { san: 'Nc6', evalCp: 28, clk: '0:09:54', classification: 'book' },
        { san: 'Bc4', evalCp: 22, clk: '0:09:49', classification: 'book' },
        { san: 'Nf6', evalCp: 24, clk: '0:09:47', classification: 'book' },
        { san: 'd3', evalCp: 20, clk: '0:09:40', classification: 'best' },
        { san: 'h6', evalCp: 85, clk: '0:09:22', classification: 'inaccuracy', comment: 'Slow prophylaxis allows White central initiative.' },
        { san: 'O-O', evalCp: 90, clk: '0:09:15', classification: 'best' },
        { san: 'd5', evalCp: 210, clk: '0:08:51', classification: 'mistake', comment: 'Premature central break while the king is still on e8.' },
        { san: 'exd5', evalCp: 215, clk: '0:08:40', classification: 'best' },
        { san: 'Nxd5', evalCp: 220, clk: '0:08:30', classification: 'good' },
        { san: 'Re1', evalCp: 245, clk: '0:08:15', classification: 'best' },
        { san: 'f6', evalCp: 580, clk: '0:07:32', classification: 'blunder', comment: 'Severely weakens the e8-h5 diagonal.' },
      ];

      const pos = Chess.default();
      const nodes: Record<string, unknown> = {
        n0: {
          id: 'n0',
          parentId: null,
          children: ['n1'],
          ply: 0,
          moveNumber: 0,
          turnBefore: 'b',
          san: '',
          uci: '',
          fen: makeFen(pos.toSetup()),
          comment: '',
          nags: [],
          userArrows: [],
          userHighlights: [],
        },
      };

      for (let i = 0; i < moveSpecs.length; i++) {
        const spec = moveSpecs[i];
        const move = parseSan(pos, spec.san);
        if (!move) throw new Error(`Illegal SAN in showcase seed: ${spec.san}`);
        const uci = makeUci(move);
        const turnBefore = pos.turn === 'white' ? 'w' : 'b';
        pos.play(move);
        const id = `n${i + 1}`;
        const prevId = `n${i}`;
        const nextChildren = i < moveSpecs.length - 1 ? [`n${i + 2}`] : [];
        const commentParts: string[] = [];
        if (spec.clk) commentParts.push(`[%clk ${spec.clk}]`);
        if (spec.comment) commentParts.push(spec.comment);
        nodes[id] = {
          id,
          parentId: prevId,
          children: nextChildren,
          ply: i + 1,
          moveNumber: Math.floor(i / 2) + 1,
          turnBefore,
          san: spec.san,
          uci,
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          fen: makeFen(pos.toSetup()),
          evalCp: spec.evalCp,
          evalMate: null,
          classification: spec.classification,
          comment: commentParts.join(' '),
          nags: [],
          userArrows: [],
          userHighlights: [],
        };
      }

      const seededTree = {
        rootId: 'n0',
        currentNodeId: `n${moveSpecs.length}`,
        headers: {
          Event: 'Online Rapid Showcase',
          Site: 'Lichess',
          White: 'Carlsen_Club',
          Black: 'Opponent_1950',
          WhiteElo: '1980',
          BlackElo: '1950',
          Result: '1-0',
          ECO: 'C54',
        },
        nodes,
      };

      await page.addInitScript((treeData) => {
        if (sessionStorage.getItem('__v231_showcase_seeded__')) return;
        sessionStorage.setItem('__v231_showcase_seeded__', '1');
        localStorage.setItem(
          'shamata.lastSession.v1',
          JSON.stringify({
            tree: treeData,
            flipped: false,
            activePreset: 'analysis',
            savedAt: Date.now(),
          })
        );
        localStorage.setItem('shamata.uiTheme.v1', 'light');
        localStorage.setItem('shamata.showBoardMoveBadge.v1', 'true');
      }, seededTree);

      await page.reload();
      await page.waitForSelector('[data-testid="move-tree-panel"]');
      await expect(page.getByTestId('board-move-badge')).toBeVisible();
      await expect(page.getByTestId('board-move-badge')).toHaveAttribute('data-classification', 'blunder');
      await expect(page.getByTestId('move-classification-badge').first()).toBeVisible();
      await page.waitForTimeout(350);
      await cleanCapture(session, 'move-badges-board.png');
    } finally {
      await session.close();
    }
  });
});
