import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { launchShamata } from '../fixtures/electronApp';

test.describe('06 — Structural Workspace, Overlap & Concept Audit (hunt-only)', () => {
  test('measures all 6 workspaces across 1400x900 and 1280x720 and captures telemetry + screenshots', async () => {
    const outDir = path.resolve(__dirname, '../../../test-results/workspace-audit');
    fs.mkdirSync(outDir, { recursive: true });

    const session = await launchShamata({
      hudLabel: 'Workspace & Concept Structure Audit',
      viewport: { width: 1400, height: 900 },
    });

    try {
      const { page } = session;

      // Capture default startup preset before any user clicks
      const defaultCenterPill = (await page.locator('header button').nth(5).innerText().catch(() => '')).trim();

      const presets = [
        { id: 'analysis', index: 0 },
        { id: 'studio', index: 1 },
        { id: 'focus', index: 2 },
        { id: 'preparation', index: 3 },
        { id: 'play', index: 4 },
        { id: 'lichess-bot', index: 5 },
      ];

      const viewports = [
        { label: '1400x900', width: 1400, height: 900 },
        { label: '1280x720', width: 1280, height: 720 },
      ];

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const results: Record<string, any> = {
        measuredAt: new Date().toISOString(),
        defaultStartupPill: defaultCenterPill,
        workspaces: {},
      };

      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.waitForTimeout(250);

        for (const preset of presets) {
          // Open "Workspace" / "Werkruimte" topbar menu (4th menu button in nav)
          const wsMenuBtn = page.locator('header nav > div').nth(3).locator('button').first();
          await wsMenuBtn.click();
          await page.waitForTimeout(150);

          // Click preset item in open dropdown
          const dropdownItems = page.locator('header nav > div').nth(3).locator('div.absolute button');
          await dropdownItems.nth(preset.index).click();
          await page.waitForTimeout(350);

          const overflowIssues = await session.auditLayoutOverflow();

          const domMetrics = await page.evaluate(() => {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const groups = Array.from(document.querySelectorAll('.dv-groupview')).map((g) => {
              const rect = g.getBoundingClientRect();
              const tabs = Array.from(g.querySelectorAll('.dv-tab')).map((t) => ({
                title: (t as HTMLElement).innerText.trim(),
                active:
                  t.classList.contains('dv-active-tab') ||
                  t.getAttribute('aria-selected') === 'true',
              }));
              return {
                width: Math.round(rect.width),
                height: Math.round(rect.height),
                areaPct: Number(((rect.width * rect.height) / (vw * vh) * 100).toFixed(1)),
                tabs,
              };
            });

            const boardSq = document.querySelector('[data-square="e4"]');
            const boardContainer = boardSq?.closest('.dv-groupview');
            const bRect = boardContainer?.getBoundingClientRect();

            return {
              viewport: `${vw}x${vh}`,
              groupCount: groups.length,
              totalTabCount: groups.reduce((acc, g) => acc + g.tabs.length, 0),
              hiddenBackgroundTabs: groups
                .flatMap((g) => g.tabs)
                .filter((t) => !t.active)
                .map((t) => t.title),
              activeVisibleTabs: groups
                .flatMap((g) => g.tabs)
                .filter((t) => t.active)
                .map((t) => t.title),
              boardGroupWidthPct: bRect ? Number(((bRect.width / vw) * 100).toFixed(1)) : null,
              groups,
            };
          });

          if (!results.workspaces[preset.id]) {
            results.workspaces[preset.id] = {};
          }
          results.workspaces[preset.id][vp.label] = {
            ...domMetrics,
            overflowCount: overflowIssues.length,
            overflowIssues,
          };

          if (vp.label === '1400x900') {
            await page.screenshot({
              path: path.join(outDir, `ws-${preset.id}-1400x900.png`),
            });
          }
        }
      }

      fs.writeFileSync(
        path.join(outDir, 'telemetry.json'),
        JSON.stringify(results, null, 2),
        'utf-8'
      );

      expect(Object.keys(results.workspaces).length).toBe(6);
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
