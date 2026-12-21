import * as fs from 'node:fs';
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
  await page.waitForTimeout(180);
}

test.describe('14 — Technical & Visual In-App User Guide (HelpManualModal)', () => {
  test('audits 3-column reader, SVG diagrams, audience filter, search, and EN/NL switch across Dark, Cool Midnight & Light (1280x720)', async () => {
    const outDir = path.resolve(__dirname, '../../../test-results/help-manual-audit');
    fs.mkdirSync(outDir, { recursive: true });

    const session = await launchShamata({
      hudLabel: 'HelpManualModal Visual Audit',
      viewport: { width: 1280, height: 720 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // 1. Dark (Warm Studio): open HelpManualModal via F1
      await page.keyboard.press('F1');
      const modal = page.getByTestId('help-manual-modal');
      await expect(modal).toBeVisible();

      // Jump to Chapter 2 (workbench-topology & topbar-annotated SVG diagrams)
      await modal.getByRole('button', { name: /2\. 4-Pillar Workbench/i }).click();
      const svgBox = await modal.locator('figure svg').first().boundingBox();
      expect(svgBox?.width ?? 0).toBeGreaterThan(300);
      expect(svgBox?.height ?? 0).toBeGreaterThan(100);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(outDir, 'help-workbench-dark-1280x720.png') });

      // 2. Test Technical audience filter & FSRS-6 diagram in Chapter 8
      await modal.getByRole('button', { name: /8\. Repertoire Studio/i }).click();
      const fsrsSvg = await modal.locator('figure svg').first().boundingBox();
      expect(fsrsSvg?.width ?? 0).toBeGreaterThan(300);
      await page.screenshot({ path: path.join(outDir, 'help-fsrs6-dark-1280x720.png') });

      await modal.getByTestId('help-audience-technical').click();
      await expect(modal.getByTestId('help-audience-technical')).toHaveAttribute('aria-selected', 'true');
      await modal.getByTestId('help-audience-all').click();

      // 3. Test live search & EN/NL toggle
      const search = modal.getByTestId('help-search-input');
      await search.fill('SHAMATA_JSON');
      await expect(modal.getByRole('button', { name: /5\. Multi-Engine Studio/i })).toBeVisible();
      await modal.getByRole('button', { name: /5\. Multi-Engine Studio/i }).click();
      await page.screenshot({ path: path.join(outDir, 'help-shamata-json-dark-1280x720.png') });
      await search.fill('');

      await modal.getByTestId('help-lang-nl').click();
      await expect(modal.getByText(/14 hoofdstukken/i)).toBeVisible();

      // Close modal via Escape, switch to Cool Midnight, reopen F1
      await page.keyboard.press('Escape');
      await expect(modal).toHaveCount(0);

      const coolMeta = UI_THEMES.find((m) => m.id === 'dark_cool')!;
      await switchThemeViaTopBar(page, coolMeta, 'nl');
      await page.keyboard.press('F1');
      await expect(modal).toBeVisible();
      await modal.getByRole('button', { name: /6\. Broadcast Analyse/i }).click();
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(outDir, 'help-cool-midnight-nl-1280x720.png') });
      await page.keyboard.press('Escape');

      // Switch to Light (Warm Parchment), reopen F1 on Chapter 11 (broadcast-drama-triage)
      const lightMeta = UI_THEMES.find((m) => m.id === 'light')!;
      await switchThemeViaTopBar(page, lightMeta, 'nl');
      await page.keyboard.press('F1');
      await expect(modal).toBeVisible();
      await modal.getByRole('button', { name: /11\. Live Broadcasts/i }).click();
      await page.waitForTimeout(220);
      expect(await session.auditLayoutOverflow()).toEqual([]);
      await page.screenshot({ path: path.join(outDir, 'help-light-drama-nl-1280x720.png') });

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
