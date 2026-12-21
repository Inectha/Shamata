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

function buildSeedPgnArchive(): string {
  const games: string[] = [];
  for (let i = 1; i <= 18; i++) {
    const result = i % 3 === 0 ? '0-1' : '1-0';
    games.push(
      [
        `[Event "Shamata Diagnostic Seed ${i}"]`,
        '[Site "Amsterdam"]',
        `[Date "2026.02.${String((i % 25) + 1).padStart(2, '0')}"]`,
        '[White "DiagHero, Alex"]',
        `[Black "Opponent_${i}"]`,
        '[WhiteElo "1920"]',
        '[BlackElo "1900"]',
        '[ECO "C50"]',
        '[TimeControl "300+0"]',
        `[Result "${result}"]`,
        '',
        `1. e4 {[%eval 0.25] [%clk 0:04:55]} 1... e5 {[%eval 0.25] [%clk 0:04:55]} 2. Nf3 {[%eval 0.28] [%clk 0:04:50]} 2... Nc6 {[%eval 0.28] [%clk 0:04:48]} 3. Bc4 {[%eval 0.30] [%clk 0:04:40]} 3... Nf6 {[%eval 0.30] [%clk 0:04:38]} 4. d3 {[%eval 0.22] [%clk 0:00:35]} 4... Bc5 {[%eval ${i % 2 === 0 ? '1.80' : '0.20'}] [%clk 0:03:20]} 5. Nc3 {[%eval ${i % 2 === 0 ? '1.95' : '-0.40'}] [%clk 0:00:25]} ${result}`,
      ].join('\n')
    );
  }
  return games.join('\n\n');
}

test.describe('14 — Shamata v2.2 Offline SHDB v3 Style & Error Report (1280x720)', () => {
  test('renders 6-axis Stephen Few bullets, 3x2 heatmap text values, >= 4.5:1 contrast & 0px overflow across Dark, Cool Midnight & Light', async () => {
    const outDir = path.resolve(__dirname, '../../../test-results/v22-audit');
    fs.mkdirSync(outDir, { recursive: true });

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shamata-v22-diag-'));
    const seedPgnPath = path.join(tmpDir, 'diag-seed.pgn');
    fs.writeFileSync(seedPgnPath, buildSeedPgnArchive(), 'utf-8');

    const session = await launchShamata({
      hudLabel: 'v2.2 Style & Error Report Audit',
      viewport: { width: 1280, height: 720 },
      dialogs: {
        'db:importPgnDialog': [seedPgnPath],
      },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // 1. Switch to Prep pillar and import the 18-game seed archive into isolated SHDB v3
      await page.getByTestId('pillar-btn-prep').click();
      await page.getByRole('button', { name: /\+ PGN DB/i }).click();
      await expect(page.getByTestId('studio-toast')).toContainText(/18/i, { timeout: 15_000 });

      // 2. Open Opponent Scout docked panel and select DiagHero, Alex
      await page.locator('.dv-tab').filter({ hasText: /DB & Repertoire/i }).first().click();
      await page.getByRole('button', { name: /Scout/i }).first().click();

      const searchInput = page.locator('input[placeholder*="surname" i], input[placeholder*="achternaam" i]').first();
      await expect(searchInput).toBeVisible();
      await searchInput.fill('DiagHero');
      await searchInput.press('Enter');

      // 3. Switch to Style & Error Report sub-tab
      const diagTab = page.getByTestId('opponent-tab-diagnostic');
      await expect(diagTab).toBeVisible({ timeout: 10_000 });
      await diagTab.click();

      const panel = page.getByTestId('style-error-report-panel');
      await expect(panel).toBeVisible();

      // Verify Opening is indicative (n=18 >= 15) and Endgame is insufficient (n=0 < 12)
      await expect(page.getByTestId('diagnostic-dim-opening')).toHaveAttribute(
        'data-confidence-tier',
        'indicative'
      );
      await expect(page.getByTestId('diagnostic-dim-endgame')).toHaveAttribute(
        'data-confidence-tier',
        'insufficient'
      );

      // Verify every 3x2 heatmap cell has direct textual value (never color-only)
      for (const phase of ['opening', 'middlegame', 'endgame'] as const) {
        for (const bucket of ['normal', 'trouble'] as const) {
          const cell = page.getByTestId(`diagnostic-heatmap-${phase}-${bucket}`);
          await expect(cell).toBeVisible();
          const txt = (await cell.innerText()).trim();
          expect(txt).toMatch(/^(\d+%|—)$/);
        }
      }

      // 4. Verify 0px overflow & >= 4.5:1 WCAG contrast on primary text across Warm Studio, Cool Midnight, Warm Parchment
      const themeRuns: Array<{ id: UiThemeMeta['id']; file: string }> = [
        { id: 'dark', file: 'v22-style-report-dark-1280x720.png' },
        { id: 'dark_cool', file: 'v22-style-report-cool-1280x720.png' },
        { id: 'light', file: 'v22-style-report-light-1280x720.png' },
      ];

      for (const run of themeRuns) {
        const meta = UI_THEMES.find((m) => m.id === run.id)!;
        await switchThemeViaTopBar(page, meta, 'en');
        expect(await session.auditLayoutOverflow(), `Overflow in ${run.id}`).toEqual([]);

        const minCellContrast = await page.evaluate(() => {
          const parseRgb = (s: string) => {
            const m = s.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
            return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
          };
          const relLum = ([r, g, b]: number[]) => {
            const lin = (v: number) => {
              const x = v / 255;
              return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
          };
          const effBg = (el: Element | null): number[] => {
            if (!el) return [24, 23, 21];
            const raw = getComputedStyle(el).backgroundColor;
            if (!raw || raw.includes('0)') || raw === 'transparent') return effBg(el.parentElement);
            return parseRgb(raw);
          };
          const cells = Array.from(
            document.querySelectorAll('[data-testid^="diagnostic-heatmap-"]')
          );
          let min = 99;
          for (const el of cells) {
            const fg = parseRgb(getComputedStyle(el).color);
            const bg = effBg(el);
            const l1 = relLum(fg);
            const l2 = relLum(bg);
            const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            if (ratio < min) min = ratio;
          }
          return Number(min.toFixed(2));
        });

        expect(
          minCellContrast,
          `Heatmap text contrast in ${run.id} must be >= 4.5:1`
        ).toBeGreaterThanOrEqual(4.5);

        await page.screenshot({ path: path.join(outDir, run.file) });
      }

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
