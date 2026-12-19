import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';

test.describe('02 — Workspace Presets, Command Palette & Layout Audit', () => {
  test('switches workspaces via Command Palette without locking board or causing overflow', async () => {
    const session = await launchShamata({ viewport: { width: 1280, height: 720 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Open Command Palette (Ctrl+K) and verify input is visible
      await page.keyboard.press('Control+k');
      const paletteInput = page.locator('input[placeholder*="commando" i], input[placeholder*="command" i]').first();
      await expect(paletteInput).toBeVisible();
      await paletteInput.fill('Studio');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);

      // Audit layout overflow at compact 1280x720 laptop viewport
      const overflowIssues = await session.auditLayoutOverflow();
      expect(overflowIssues).toEqual([]);

      // Board remains interactive: play 1. e4 and verify piece moved onto e4
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
