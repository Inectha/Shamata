import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { expect, test } from '@playwright/test';
import { UI_THEMES, type UiThemeMeta } from '../../../src/core/themePresets';
import { launchShamata, type ShamataTestSession } from '../fixtures/electronApp';

async function switchThemeViaTopBar(
  page: ShamataTestSession['page'],
  meta: UiThemeMeta,
  lang: 'en' | 'nl' = 'en'
) {
  const boardMenuBtn = page.locator('header nav > div').nth(1).locator('button').first();
  await boardMenuBtn.click();
  const themeLabel = lang === 'nl' ? meta.nameNl : meta.name;
  await page
    .locator('header nav > div')
    .nth(1)
    .getByRole('button', { name: themeLabel, exact: true })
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
  await page.waitForTimeout(200);
}

test.describe('13 — Shamata v2.1 FSRS-6, Opt-in "First Your Plan" & 360 Decision Drill', () => {
  test('verifies SM-2 backup, spoiler-free First Your Plan, 360 Decision Drill & FSRS-6 Retention across Dark & Light (1280x720 & 1400x900)', async () => {
    const outDir = path.resolve(__dirname, '../../../test-results/v21-audit');
    fs.mkdirSync(outDir, { recursive: true });

    // Pre-seed a legacy SM-2 repertoire-state.json in an isolated userDataDir to verify one-time SM-2 backup creation
    const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-v21-fsrs-e2e-'));
    const legacyState = {
      repertoire: [
        {
          id: 'ch_legacy_ruy',
          title: 'Ruy Lopez Mainline',
          side: 'w',
          eco: 'C65',
          pgn: '1. e4 e5 2. Nf3 Nc6 3. Bb5 Nf6 *',
          notes: 'Legacy SM-2 seed chapter',
          createdAt: 1700000000000,
        },
      ],
      srsStore: {
        'tx::w::rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': {
          ease: 2.5,
          intervalDays: 6,
          reps: 2,
          lapses: 0,
          dueAt: 1900000000000,
          lastReviewedAt: 1899481600000,
        },
      },
    };
    fs.writeFileSync(
      path.join(userDataDir, 'repertoire-state.json'),
      JSON.stringify(legacyState, null, 2),
      'utf-8'
    );

    const session = await launchShamata({
      hudLabel: 'v2.1 FSRS-6 + First Your Plan + 360 Drill',
      userDataDir,
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // 1. Verify one-time SM-2 backup file was created cleanly before FSRS-6 migration
      const backupPath = path.join(userDataDir, 'repertoire_srs_sm2_backup_v1.json');
      await expect.poll(() => fs.existsSync(backupPath), { timeout: 10_000 }).toBe(true);
      const backupJson = JSON.parse(fs.readFileSync(backupPath, 'utf-8'));
      expect(backupJson.backupVersion).toBe(1);
      expect(
        backupJson.srsStore['tx::w::rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'].dueAt
      ).toBe(1900000000000);

      // 2. Load an annotated game with a clear turning point (1. e4 e5 2. f3?? vs 2. Nf3) -> ZERO auto-popup!
      const moveTree = page.getByTestId('move-tree-panel');
      const pasteBtn = moveTree.locator('button[title*="Paste"], button[title*="Plak"]').first();
      const turningPointPgn = [
        '[Event "Shamata v2.1 Plan Drill"]',
        '[White "Club Player"]',
        '[Black "Master"]',
        '[WhiteElo "1850"]',
        '[BlackElo "2320"]',
        '[Result "*"]',
        '',
        '1. e4 { [%eval 0.25] } 1... e5 { [%eval 0.25] } 2. f3 $4 { [%eval -1.45] } (2. Nf3 { [%eval 0.28] } 2... Nc6) 2... Nf6 { [%eval -1.40] } *',
      ].join('\n');

      await pasteBtn.click();
      await moveTree.locator('textarea').fill(turningPointPgn);
      await moveTree.getByRole('button', { name: /^(Load|Laden|Inladen)$/i }).click();

      // Opt-in guarantee: First Your Plan bar MUST NOT appear unprompted
      await expect(page.getByTestId('first-your-plan-bar')).toHaveCount(0);
      const startPlanBtn = page.getByTestId('eval-start-first-plan-btn');
      await expect(startPlanBtn).toBeVisible();

      const darkMeta = UI_THEMES.find((m) => m.id === 'dark')!;
      const lightMeta = UI_THEMES.find((m) => m.id === 'light')!;
      await switchThemeViaTopBar(page, darkMeta, 'en');

      // 3. Opt-in click -> Spoiler-locked eval bar + 40px inline First Your Plan bar + 0px layout overflow
      await startPlanBtn.click();
      const planBar = page.getByTestId('first-your-plan-bar');
      await expect(planBar).toBeVisible();
      const barBox = await planBar.boundingBox();
      expect(barBox?.height).toBe(40);
      await expect(planBar).toContainText('2. f3?');

      const evalBar = page.locator('[data-eval-bar="true"]').first();
      await expect(evalBar).toHaveAttribute('data-spoiler-locked', 'true');
      await expect(evalBar).toHaveAttribute('aria-hidden', 'true');

      // DOM hygiene check: ZERO numerical centipawn/score leak inside [data-eval-bar="true"] while locked
      const evalBarText = (await evalBar.innerText()).trim();
      expect(evalBarText).not.toMatch(/[+-]?\d+\.\d+/);

      // Select 1-click thinking tag (zero typing)
      const missedThreatTag = page.getByTestId('first-plan-tag-missed_threat');
      await missedThreatTag.click();
      await expect(missedThreatTag).toHaveAttribute('aria-pressed', 'true');

      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({
        path: path.join(outDir, 'v21-first-plan-locked-dark-1280x720.png'),
      });

      // Switch to Light theme (Warm Parchment) while locked and verify 0px overflow + clean screenshot
      await switchThemeViaTopBar(page, lightMeta, 'en');
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({
        path: path.join(outDir, 'v21-first-plan-locked-light-1280x720.png'),
      });

      // 4. Play user's candidate improvement on the board (g1 -> f3) -> unlocks 3-column comparison in UnifiedInsightPanel
      await page.locator('[data-square="g1"]').first().click();
      await page.locator('[data-square="f3"]').first().click();

      await expect(evalBar).not.toHaveAttribute('data-spoiler-locked', 'true');
      const comparisonCard = page.getByTestId('first-plan-comparison-card');
      await expect(comparisonCard).toBeVisible();
      await expect(comparisonCard).toContainText('f3?');
      await expect(comparisonCard).toContainText('Nf3');

      // Add turning point to 360 Decision Drill queue
      await page.getByTestId('first-plan-add-360-btn').click();
      await expect(page.getByTestId('studio-toast')).toBeVisible();
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({
        path: path.join(outDir, 'v21-first-plan-revealed-light-1280x720.png'),
      });

      // Close First Your Plan session
      await page.getByTestId('first-plan-close-btn').click();
      await expect(page.getByTestId('first-your-plan-bar')).toHaveCount(0);

      // 5. Switch back to Dark theme (Warm Studio), open Prep -> Repertoire -> verify FSRS-6 Target Retention & 360 Decision Drill
      await switchThemeViaTopBar(page, darkMeta, 'en');

      await page.getByTestId('pillar-btn-prep').click();
      await page.getByRole('button', { name: /^Repertoire$/i }).first().click();

      // Open docked Repertoire Studio tab and verify FSRS-6 Target Retention selector (0.85 / 0.9 / 0.94)
      await page.getByRole('button', { name: /^Studio$/i }).first().click();
      const retentionSelect = page.getByTestId('chapter-target-retention-select');
      await expect(retentionSelect).toBeVisible();
      await expect(retentionSelect).toHaveValue('0.9');
      await retentionSelect.selectOption('0.94');
      await expect(retentionSelect).toHaveValue('0.94');

      // Return to DB & Repertoire Dockview tab to launch 360 Decision Drill
      await page.locator('.dv-tab').filter({ hasText: /DB & Repertoire/i }).first().click();

      const start360Btn = page.getByTestId('prep-start-360-drill-btn');
      await expect(start360Btn).toBeVisible();
      await start360Btn.click();

      const drillCard = page.getByTestId('drill-360-card');
      await expect(drillCard).toBeVisible();
      const headerText = await page.getByTestId('drill-360-header').innerText();
      // Uniform neutral header: must NEVER leak "Tactics" or "Quiet"
      expect(headerText).toMatch(/360 Decision Drill/i);
      expect(headerText).not.toMatch(/Tactic|Quiet|Blunder/i);

      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({
        path: path.join(outDir, 'v21-drill360-dark-1280x720.png'),
      });

      // Submit an answer on the first 360 card (either 2-choice card A or quiet pass button)
      const choiceA = page.getByTestId('drill-360-choice-a');
      if ((await choiceA.count()) > 0) {
        await choiceA.click();
      } else {
        await page.getByTestId('drill-360-quiet-pass-btn').click();
      }
      await expect(page.getByTestId('drill-360-feedback')).toBeVisible();

      // 6. Resize to 1400x900 in Light theme and verify 0px overflow on 360 Drill feedback card
      await page.setViewportSize({ width: 1400, height: 900 });
      await switchThemeViaTopBar(page, lightMeta, 'en');
      await page.waitForTimeout(150);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({
        path: path.join(outDir, 'v21-drill360-feedback-light-1400x900.png'),
      });

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
