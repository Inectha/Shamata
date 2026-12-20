import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';

test.describe('02 — Workspace Presets, Command Palette & Layout Audit', () => {
  test('switches Drill -> Studio -> Sparring -> Analysis via Command Palette without page reload', async () => {
    const session = await launchShamata({ viewport: { width: 1280, height: 720 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Track full page reloads — Command Palette mode switches must NEVER reload the page
      await page.evaluate(() => {
        (window as unknown as { __shamataNoReloadSentinel?: string }).__shamataNoReloadSentinel = 'alive';
      });

      // 1. Start Repertoire Drill mode
      await page.locator('header').getByRole('button', { name: 'Preparation' }).click();
      const repTabBtn = page.getByRole('button', { name: /Repertoire/i }).first();
      await expect(repTabBtn).toBeVisible();
      await repTabBtn.click();

      const srsDrillBtn = page.getByRole('button', { name: /SRS Drill/i }).first();
      await expect(srsDrillBtn).toBeVisible();
      await srsDrillBtn.click();

      const drillBanner = page.getByText(/Drill Active|Oefening Actief/i).first();
      await expect(drillBanner).toBeVisible();

      // 2. Command Palette: Drill -> Shamata Studio
      await page.keyboard.press('Control+k');
      const paletteInput = page
        .locator('input[placeholder*="commando" i], input[placeholder*="command" i]')
        .first();
      await expect(paletteInput).toBeVisible();
      await paletteInput.fill('Shamata Studio');
      const studioOption = page.getByRole('option', { name: /Broadcast Studio|Shamata Studio/i }).first();
      await expect(studioOption).toBeVisible();
      await expect(studioOption).toHaveAttribute('aria-selected', 'true');
      await paletteInput.press('Enter');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toHaveCount(0);

      // Drill must cleanly terminate and Studio tab must become active
      await expect(drillBanner).toHaveCount(0);
      await expect(page.locator('.dv-tab', { hasText: /Shamata Studio/i }).first()).toBeVisible();

      // Board remains interactive: play 1. e4
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();

      // 3. Command Palette: Studio -> Sparring (start an active sparring session)
      await page.keyboard.press('Control+k');
      await expect(paletteInput).toBeVisible();
      await paletteInput.fill('Adaptive Sparring');
      const sparOption = page.getByRole('option', { name: /Adaptive Sparring/i }).first();
      await expect(sparOption).toBeVisible();
      await expect(sparOption).toHaveAttribute('aria-selected', 'true');
      await paletteInput.press('Enter');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toHaveCount(0);

      const startSparBtn = page
        .locator(
          'button:has-text("Start Rated Sparring"), button:has-text("Start Game / Sparring Session"), button:has-text("Start Partij / Spar-sessie")'
        )
        .first();
      await expect(startSparBtn).toBeVisible();
      await startSparBtn.click();
      await expect(page.locator('button:has-text("Resign"), button:has-text("Geef op")').first()).toBeVisible({
        timeout: 5000,
      });

      // 4. Command Palette: Sparring -> Deep Analysis (confirms mode transition and unlocks board)
      await page.keyboard.press('Control+k');
      await expect(paletteInput).toBeVisible();
      await paletteInput.fill('Deep Analysis');
      const deepOption = page.getByRole('option', { name: /Deep Analysis/i }).first();
      await expect(deepOption).toBeVisible();
      await expect(deepOption).toHaveAttribute('aria-selected', 'true');
      await paletteInput.press('Enter');

      const modeConfirmHeading = page
        .locator('h3:has-text("Leave active Sparring game?"), h3:has-text("Actieve Sparringpartij verlaten?")')
        .first();
      await expect(modeConfirmHeading).toBeVisible({ timeout: 5000 });
      await page
        .locator('button:has-text("Stop session & continue"), button:has-text("Stop sessie & ga door")')
        .first()
        .click();
      await expect(modeConfirmHeading).toBeHidden();

      await expect(page.locator('.dv-tab', { hasText: /^Engines$/i }).first()).toBeVisible();

      // Verify sentinel survived (zero reloads) and board accepts new moves
      const sentinel = await page.evaluate(
        () => (window as unknown as { __shamataNoReloadSentinel?: string }).__shamataNoReloadSentinel
      );
      expect(sentinel).toBe('alive');

      const newGameBtn = page.getByRole('button', { name: /^New$/i }).first();
      await newGameBtn.click();
      await page.locator('[data-square="d2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="d4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('[data-square="d4"] svg').first()).toBeVisible();

      const overflowIssues = await session.auditLayoutOverflow();
      expect(overflowIssues).toEqual([]);
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('audits 1280x720 overflow, tab clipping, and 1-click switch cost across all 6 workspace presets', async () => {
    const session = await launchShamata({ viewport: { width: 1280, height: 720 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      const presets: Array<{ id: string; buttonName: RegExp }> = [
        { id: 'studio', buttonName: /^Shamata Studio$/i },
        { id: 'analysis', buttonName: /^Analysis$/i },
        { id: 'preparation', buttonName: /^Preparation$/i },
        { id: 'play', buttonName: /^Play & Coach$/i },
        { id: 'lichess-bot', buttonName: /^Lichess Bot$/i },
        { id: 'focus', buttonName: /^Focus$/i },
      ];

      for (const preset of presets) {
        const btn = page
          .locator('header button[aria-pressed]')
          .filter({ hasText: preset.buttonName })
          .first();
        await expect(btn, `Preset button missing: ${preset.id}`).toBeVisible();

        // Click-count = 1 click per workspace switch
        await btn.click();
        await expect(btn).toHaveAttribute('aria-pressed', 'true');
        await page.waitForTimeout(220);

        await expect(page.locator('[data-square="e4"]').first()).toBeVisible();

        const layoutIssues = await session.auditLayoutOverflow();
        expect(layoutIssues, `Layout overflow in preset ${preset.id}`).toEqual([]);

        const docOverflow = await session.auditDocumentOverflow();
        expect(docOverflow.hasHorizontalOverflow, `Doc horizontal overflow in ${preset.id}`).toBe(
          false
        );
        expect(docOverflow.hasVerticalOverflow, `Doc vertical overflow in ${preset.id}`).toBe(false);

        const tabClips = await session.auditDockviewTabClipping();
        expect(tabClips, `Dockview tab clipping in preset ${preset.id}`).toEqual([]);
      }

      // Switch back to studio and verify board remains interactive
      await page.locator('header').getByRole('button', { name: /^Shamata Studio$/i }).first().click();
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
