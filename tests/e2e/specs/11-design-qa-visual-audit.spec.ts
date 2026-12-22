import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { importPgnToTree } from '../../../src/core/gameTree';
import { buildGameAnalysisPdfHtml, buildHorizonDossierPdfHtml } from '../../../src/core/pdfExport';
import { UI_THEMES, type UiThemeMeta } from '../../../src/core/themePresets';
import { launchShamata, type ShamataTestSession } from '../fixtures/electronApp';
import { startLocalMockServer } from '../mocks/localMockServer';

const OUT_DIR = path.resolve(__dirname, '../../../test-results/visual-designer/v2.0.0');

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
}

async function applyCustomAccent(
  page: ShamataTestSession['page'],
  themeId: UiThemeMeta['id'],
  accentHex: string
): Promise<void> {
  await switchTheme(page, themeId);
  await page.locator('header nav > div').nth(1).locator('button').first().click();
  await page.getByText(/Custom Theme & Color Studio/i).first().click();
  const dialog = page.getByRole('dialog', { name: /Theme & Style Studio/i });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: /^App Theme$/i }).click();
  const colorInput = dialog
    .locator('label')
    .filter({ hasText: /Pick accent color/i })
    .locator('input[type="color"]');
  await colorInput.fill(accentHex.toLowerCase());
  await expect
    .poll(() =>
      page.evaluate(() => ({
        attr: document.documentElement.getAttribute('data-custom-accent'),
        cssVar: getComputedStyle(document.documentElement)
          .getPropertyValue('--shamata-accent')
          .trim()
          .toUpperCase(),
      }))
    )
    .toEqual({ attr: 'true', cssVar: accentHex.toUpperCase() });
  await dialog.getByRole('button', { name: /^Done$/i }).click();
  await expect(dialog).toBeHidden();
}

test.describe('11 — Design QA Visual Audit (L0/L1/L2 -> L3 PNG Inspection)', () => {
  test.beforeAll(() => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  });

  test('07-sparring-match-and-bot-panels: PlaySpar (clocks + Blunder Coach), EngineMatch (dElo + LOS), LichessBot, Preparation, and PlayerRatingModal across Dark/Light/Custom Accent at 1280x720 & 1400x900', async () => {
    const mock = await startLocalMockServer({ botUsername: 'ShamataVisualBot', activeGameId: 'VISGAME01' });
    const session = await launchShamata({
      hudLabel: 'Design QA 07 Panels',
      lichessBaseUrl: mock.lichessBaseUrl,
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Seed Player Rating Ledger with realistic multi-game history for SVG chart inspection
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

      // 1. PlayerRatingModal SVG chart in Dark + Light at 1280x720
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Rating Dossier');
      await page.keyboard.press('Enter');
      await expect(page.getByText(/Player Elo & Rating Dossier/i)).toBeVisible();
      await page.waitForTimeout(150);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '07-rating-modal-dark-1280x720.png') });
      await page.keyboard.press('Escape');

      await switchTheme(page, 'light');
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Rating Dossier');
      await page.keyboard.press('Enter');
      await expect(page.getByText(/Player Elo & Rating Dossier/i)).toBeVisible();
      await page.waitForTimeout(150);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '07-rating-modal-light-1280x720.png') });
      await page.keyboard.press('Escape');

      // 2. PlaySparPanel with active clocks + Blunder Coach banner
      await switchTheme(page, 'dark');
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Board Setup');
      await page.keyboard.press('Enter');
      await page.locator('input[type="text"]').last().fill('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2');
      await page.locator('button:has-text("Open in Analysis")').first().click();

      await page.getByTestId('pillar-btn-arena').click();
      // Select Training + Coach (unrated) + Mistakes (>=1.2) + 5+3 Blitz clock + From Current Position
      const trainingBtn = page.getByRole('button', { name: /Training \+ Coach/i });
      if (await trainingBtn.isEnabled()) {
        await trainingBtn.click();
      }
      await page.getByRole('button', { name: /Mistakes/i }).click();
      await page.locator('select').filter({ hasText: /10 \+ 5 Rapid/i }).first().selectOption('5+3');
      const fromCurCheckbox = page
        .locator('label')
        .filter({ hasText: /current board position|huidige bordstelling|Current Position/i })
        .locator('input[type="checkbox"]')
        .first();
      if (!(await fromCurCheckbox.isChecked())) {
        await fromCurCheckbox.check();
      }
      await page.getByRole('button', { name: /Start Game \/ Sparring Session/i }).click();
      await expect(page.getByRole('button', { name: /Resign/i })).toBeVisible({ timeout: 5000 });

      // Play 2. g4?? allowing Qh4# (massive mate-in-1 eval drop -> instant Blunder Coach intercept banner)
      await page.locator('[data-square="g2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="g4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.getByText(/Blunder Coach/i).first()).toBeVisible({ timeout: 10_000 });

      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '07-playspar-coach-dark-1280x720.png') });

      await applyCustomAccent(page, 'light', '#3D7AB5');
      await page.waitForTimeout(150);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '07-playspar-coach-light-accent-1280x720.png') });

      // Take back move and abort sparring cleanly
      await page.getByRole('button', { name: /Take Back Move/i }).click();
      await page.getByRole('button', { name: /Resign/i }).click();

      // 3. EngineMatchPanel with live ΔElo + LOS meter at 1400x900 (Light + Dark)
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Board Setup');
      await page.keyboard.press('Enter');
      const fenInput = page.locator('input[type="text"]').last();
      await fenInput.fill('7k/8/5K2/8/8/8/4Q3/8 w - - 0 1');
      await page.locator('button:has-text("Open in Analysis")').first().click();

      await page.locator('header nav > div').nth(2).locator('button').first().click();
      await page.getByRole('button', { name: /Engine Match Arena/i }).first().click();
      const matchGroup = page
        .locator('.dv-groupview')
        .filter({ has: page.locator('.dv-tab', { hasText: /Engine Match/i }) })
        .first();
      await matchGroup.locator('select').filter({ hasText: /2 games/i }).first().selectOption('2');
      await matchGroup.locator('select').filter({ hasText: /Fixed time/i }).first().selectOption('movetime');
      await matchGroup.locator('select').filter({ hasText: /0\.25 sec/i }).first().selectOption('250');
      await matchGroup.locator('select').filter({ hasText: /Current Board Position/i }).first().selectOption('current');
      await matchGroup.getByTestId('match-sprt-toggle').check();
      await matchGroup.locator('button:has-text("Start Engine Match")').first().click();

      await expect(matchGroup.getByText(/Match Completed \(2 games\)/i)).toBeVisible({ timeout: 45_000 });
      await expect(matchGroup.getByText(/LOS \d+%/i).first()).toBeVisible();
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '07-engine-match-light-accent-1400x900.png') });

      await switchTheme(page, 'dark');
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT_DIR, '07-engine-match-dark-1400x900.png') });

      // 4. LichessBotPanel (online via localMockServer) at 1280x720 (Dark & Light)
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.getByTestId('pillar-btn-live').click();
      await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        await api.lichessBotSaveToken('lip_visual_audit_token');
        await api.lichessBotConnect();
      });
      await expect(page.getByText(/ONLINE · LIVE STREAM/i).first()).toBeVisible({ timeout: 8000 });
      await page.waitForTimeout(250);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '07-lichess-bot-dark-1280x720.png') });

      await switchTheme(page, 'light');
      await page.waitForTimeout(150);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '07-lichess-bot-light-1280x720.png') });

      await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (window as any).shamata.lichessBotDisconnect();
      });

      // 5. PreparationPanel (Repertoire + Book) at 1400x900
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.getByTestId('pillar-btn-prep').click();
      await page.getByRole('button', { name: /Repertoire/i }).first().click();
      await page.waitForTimeout(200);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '07-preparation-light-1400x900.png') });

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      await mock.close();
    }
  });

  test('08-pdf-export-and-print: renders Game Analysis & Horizon Dossier HTML/PDF previews and verifies pagination CSS & SVG contrast', async () => {
    const deepPgn = [
      '[Event "Tata Steel Chess 2026"]',
      '[Site "Wijk aan Zee"]',
      '[Date "2026.01.22"]',
      '[Round "7"]',
      '[White "Giri, Anish"]',
      '[Black "Carlsen, Magnus"]',
      '[Result "1/2-1/2"]',
      '[WhiteElo "2745"]',
      '[BlackElo "2831"]',
      '[ECO "C84"]',
      '',
      '{ [%eval 0.15] Deep theoretical duel in the Closed Ruy Lopez. }',
      '1. e4 { [%eval 0.28] [%clk 1:39:50] Classic central advance. } 1... e5 (1... c5 $5 { [%eval 0.22] Najdorf complex } 2. Nf3 d6 (2... Nc6 3. Bb5 { Rossolimo sub-variation } 3... g6) 3. d4 cxd4 4. Nxd4 Nf6) 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 $1 { [%eval 0.18] [%clk 1:38:40] Solid classical development. } 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Na5 10. Bc2 c5 11. d4 Qc7 12. Nbd2 cxd4 $6 { [%eval 0.65] [%clk 1:24:10] Premature tension release allowing White central control. } 13. cxd4 Nc6 14. Nb3 a5 15. Be3 a4 16. Nbd2 Bd7 $1 { [%eval 0.20] [%clk 1:19:05] Carlsen regroups smoothly. } 1/2-1/2',
    ].join('\n');

    const tree = importPgnToTree(deepPgn)!;
    expect(tree).toBeTruthy();

    const gameHtml = buildGameAnalysisPdfHtml(tree, tree.nodes[tree.rootId].fen, 'en', {
      logoDataUri: '',
    }).replace(/__SHAMATA_APP_VERSION__/g, '1.5.3');
    const horizonHtml = buildHorizonDossierPdfHtml({
      rootFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      config: {
        engineIds: ['e1', 'e2'],
        topCandidates: 3,
        repliesPerCandidate: 2,
        treeDepth: 3,
        movetimeMs: 250,
        autoInsertToTree: true,
        consensusMode: 'conservative',
      },
      engineNames: ['Shamata NNUE 0.2.0', 'Shamata Tactical'],
      branches: [
        {
          candidateSan: 'c5',
          candidateUci: 'c7c5',
          directCp: 22,
          directMate: null,
          minimaxCp: 18,
          minimaxMate: null,
          swingCp: -4,
          bestReplySan: 'Nf3',
          principalLineSan: ['c5', 'Nf3', 'd6'],
          principalLineUci: ['c7c5', 'g1f3', 'd7d6'],
          endFen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2',
          tag: 'forced',
          note: 'Best asymmetrical counterplay against 1.e4.',
          engineScores: [
            { engineId: 'e1', engineName: 'Shamata NNUE', color: '#C99A5B', scoreCp: 18, scoreMate: null },
            { engineId: 'e2', engineName: 'Shamata Tactical', color: '#6BA884', scoreCp: 24, scoreMate: null },
          ],
        },
        {
          candidateSan: 'e5',
          candidateUci: 'e7e5',
          directCp: 25,
          directMate: null,
          minimaxCp: 26,
          minimaxMate: null,
          swingCp: 1,
          bestReplySan: 'Nf3',
          principalLineSan: ['e5', 'Nf3', 'Nc6'],
          principalLineUci: ['e7e5', 'g1f3', 'b8c6'],
          endFen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
          tag: 'interesting',
          note: 'Classical open game mainline.',
          engineScores: [
            { engineId: 'e1', engineName: 'Shamata NNUE', color: '#C99A5B', scoreCp: 26, scoreMate: null },
            { engineId: 'e2', engineName: 'Shamata Tactical', color: '#6BA884', scoreCp: 28, scoreMate: null },
          ],
        },
      ],
      lang: 'en',
      ctx: { logoDataUri: '' },
    }).replace(/__SHAMATA_APP_VERSION__/g, '1.5.3');

    const session = await launchShamata({
      hudLabel: 'Design QA 08 PDF Preview',
      viewport: { width: 820, height: 1120 },
    });

    try {
      const renderAndAuditPdfHtml = async (html: string, outPngName: string) => {
        const res = await session.app.evaluate(async ({ BrowserWindow }, payload: { html: string }) => {
          const win = new BrowserWindow({
            width: 794,
            height: 1123,
            show: false,
            backgroundColor: '#FFFFFF',
          });
          try {
            await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(payload.html)}`);
            await new Promise((r) => setTimeout(r, 150));
            const audit = await win.webContents.executeJavaScript(`(() => {
              const docEl = document.documentElement;
              const notes = document.querySelectorAll('.move-note').length;
              const sideVars = document.querySelectorAll('.side-var').length;
              const svgs = document.querySelectorAll('svg').length;
              const cards = document.querySelectorAll('.diagram-card').length;
              const styleText = Array.from(document.querySelectorAll('style'))
                .map((s) => s.textContent || '')
                .join('\\n');
              return {
                overflowX: docEl.scrollWidth - docEl.clientWidth,
                notes,
                sideVars,
                svgs,
                cards,
                hasBreakInsideAvoid: styleText.includes('break-inside: avoid'),
                hasBreakAfterAvoid: styleText.includes('break-after: avoid'),
              };
            })()`);
            const img = await win.webContents.capturePage();
            return { audit, pngBase64: img.toPNG().toString('base64') };
          } finally {
            if (!win.isDestroyed()) win.destroy();
          }
        }, { html });

        fs.writeFileSync(path.join(OUT_DIR, outPngName), Buffer.from(res.pngBase64, 'base64'));
        return res.audit as {
          overflowX: number;
          notes: number;
          sideVars: number;
          svgs: number;
          cards: number;
          hasBreakInsideAvoid: boolean;
          hasBreakAfterAvoid: boolean;
        };
      };

      // 1. Inspect Game Analysis HTML/PDF preview
      const gameAudit = await renderAndAuditPdfHtml(gameHtml, '08-pdf-game-preview-a4.png');
      expect(gameAudit.overflowX).toBeLessThanOrEqual(2);
      expect(gameAudit.notes).toBeGreaterThanOrEqual(3);
      expect(gameAudit.sideVars).toBeGreaterThanOrEqual(2);
      expect(gameAudit.svgs).toBeGreaterThanOrEqual(2);
      expect(gameAudit.hasBreakInsideAvoid).toBe(true);
      expect(gameAudit.hasBreakAfterAvoid).toBe(true);

      // 2. Inspect Horizon Dossier HTML/PDF preview
      const horizonAudit = await renderAndAuditPdfHtml(horizonHtml, '08-pdf-horizon-preview-a4.png');
      expect(horizonAudit.overflowX).toBeLessThanOrEqual(2);
      expect(horizonAudit.svgs).toBeGreaterThanOrEqual(3);
      expect(horizonAudit.cards).toBeGreaterThanOrEqual(2);

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('01/05/06: board materials & promotion, ShamataStudio/MultiEngine in Light themes, LiveBroadcasts & BroadcastAnalysis modals', async () => {
    const session = await launchShamata({
      hudLabel: 'Design QA 01/05/06 Audit',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // 1. 01-board-materials-and-pieces: test obsidian + marble texture + obsidian_gold + gold frame + promotion dialog
      await page.evaluate(() => {
        localStorage.setItem('shamata.boardTheme.v1', 'obsidian');
        localStorage.setItem('shamata.pieceSet.v1', 'obsidian_gold');
        localStorage.setItem(
          'shamata.customTheme.v1',
          JSON.stringify({ texture: 'marble', textureIntensity: 75, frameStyle: 'gold', pieceScale: 90 })
        );
      });
      await page.reload();
      await page.waitForSelector('[data-square="e4"]', { timeout: 15_000 });
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT_DIR, '01-board-marble-obsidian-gold-1280x720.png') });

      // Trigger promotion dialog on board (e7-e8) via Board Setup
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Board Setup');
      await page.keyboard.press('Enter');
      await page.locator('input[type="text"]').last().fill('7k/4P3/8/8/8/8/8/4K3 w - - 0 1');
      await page.locator('button:has-text("Open in Analysis")').first().click();
      await page.locator('[data-square="e7"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e8"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.getByRole('dialog', { name: /promotion|promotiestuk/i })).toBeVisible({ timeout: 5000 });
      await page.screenshot({ path: path.join(OUT_DIR, '01-board-promotion-dialog-1280x720.png') });
      await page.keyboard.press('Escape');

      // 2. 05-studio-analysis-panels: active live UnifiedInsightPanel (Insight & Multi-Engine PV) in light_cool & light_sage
      await page.getByTestId('pillar-btn-analysis').click();
      const startAnalysisBtn = page.getByTestId('unified-toggle-analysis-btn').filter({ hasText: /^Start$/i }).first();
      const liveIndicator = page.getByTestId('unified-toggle-analysis-btn').filter({ hasText: /^Pause|Pauze$/i }).first();
      await startAnalysisBtn.or(liveIndicator).first().waitFor({ state: 'visible', timeout: 10_000 });
      if (await startAnalysisBtn.isVisible().catch(() => false)) {
        await startAnalysisBtn.click();
      }
      await expect(liveIndicator.first()).toBeVisible({ timeout: 15_000 });
      await switchTheme(page, 'light_cool');
      await page.waitForTimeout(250);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '05-studio-panel-light-cool-1280x720.png') });

      await switchTheme(page, 'light_sage');
      const unifiedEnginesTab = page.getByTestId('unified-tab-engines').first();
      if (await unifiedEnginesTab.isVisible().catch(() => false)) {
        await unifiedEnginesTab.click();
      } else {
        await page.locator('.dv-tab', { hasText: /^Engines$/i }).first().click();
      }
      await page.waitForTimeout(250);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '05-multiengine-panel-light-sage-1280x720.png') });
      await page.getByRole('button', { name: /Pause|Pauze/i }).first().click();

      // 3. 06-modals-and-dialogs: LiveBroadcastsModal + BroadcastAnalysisModal in Light Warm & Dark Burgundy
      const rounds12 = Array.from({ length: 12 }, (_, idx) => ({
        id: `tata-r${idx + 1}`,
        name: `Round ${idx + 1}`,
        finished: idx < 11,
        ongoing: idx === 11,
      }));
      const round12Pgn = [
        '[Event "Tata Steel Masters 2026"]',
        '[Site "https://lichess.org/broadcast/tata-r12/g1"]',
        '[White "Gukesh, Dommaraju"]',
        '[Black "Abdusattorov, Nodirbek"]',
        '[WhiteElo "2783"]',
        '[BlackElo "2768"]',
        '[ECO "C84"]',
        '[Opening "Ruy Lopez: Closed Defense"]',
        '[Result "*"]',
        '',
        '1. e4 e5 2. Nf3 Nc6 *',
        '',
        '[Event "Tata Steel Masters 2026"]',
        '[Site "https://lichess.org/broadcast/tata-r12/g2"]',
        '[White "Carlsen, Magnus"]',
        '[Black "Caruana, Fabiano"]',
        '[WhiteElo "2831"]',
        '[BlackElo "2805"]',
        '[ECO "B90"]',
        '[Opening "Sicilian Najdorf"]',
        '[Result "1-0"]',
        '',
        '1. e4 c5 2. Nf3 d6 1-0',
      ].join('\n');

      await page.route('https://lichess.org/api/stream/broadcast/**', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/x-chess-pgn',
          body: round12Pgn,
        });
      });

      await page.route('https://lichess.org/api/broadcast**', async (route) => {
        const url = route.request().url();
        if (url.includes('/api/broadcast/top')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ active: [], upcoming: [], past: { currentPageResults: [] } }),
          });
          return;
        }
        if (url.includes('/api/broadcast/round/')) {
          await route.fulfill({ status: 200, contentType: 'application/x-chess-pgn', body: round12Pgn });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/x-ndjson',
          body: JSON.stringify({ tour: { id: 'tata-2026', name: 'Tata Steel Masters 2026' }, rounds: rounds12 }),
        });
      });

      await switchTheme(page, 'light');
      await page.locator('header nav > div').first().locator('button').first().click();
      await page.getByText(/Live Tournaments \(Broadcasts\)/i).first().click();
      const lbDialog = page.getByRole('dialog', { name: /Live Tournaments \(Broadcasts\)/i });
      await expect(lbDialog).toBeVisible();
      await expect(lbDialog.getByText('Carlsen, Magnus')).toBeVisible();
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '06-live-broadcasts-light-1280x720.png') });

      await page.keyboard.press('Escape');
      await expect(lbDialog).toBeHidden();

      await switchTheme(page, 'dark_burgundy');
      await page.locator('header nav > div').first().locator('button').first().click();
      await page.getByText(/Live Tournaments \(Broadcasts\)/i).first().click();
      await expect(lbDialog).toBeVisible();
      await expect(lbDialog.getByText('Carlsen, Magnus')).toBeVisible();
      await page.waitForTimeout(150);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '06-live-broadcasts-dark-burgundy-1280x720.png') });
      await page.keyboard.press('Escape');
      await expect(lbDialog).toBeHidden();

      // Open Broadcast Analysis modal
      await page.keyboard.press('Control+k');
      await page.keyboard.type('Broadcast Analysis');
      await page.keyboard.press('Enter');
      const baDialog = page.getByRole('dialog', { name: /Shamata Broadcast Analysis/i });
      await expect(baDialog).toBeVisible();
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(OUT_DIR, '06-broadcast-analysis-dark-burgundy-1280x720.png') });
      await page.keyboard.press('Escape');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
