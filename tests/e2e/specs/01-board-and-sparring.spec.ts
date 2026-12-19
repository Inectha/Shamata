import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';

test.describe('01 — Board Interaction & Post-Sparring Variation Flow', () => {
  test('completes WelcomeModal onboarding and persists shamata.userProfile.v1', async () => {
    const session = await launchShamata({
      skipOnboardingSeed: true,
      viewport: { width: 1400, height: 900 },
    });
    try {
      const { page } = session;
      const modal = page.locator('div.fixed.inset-0.z-50').first();
      await expect(modal).toBeVisible();

      const nameInput = modal.locator('input').first();
      await nameInput.fill('Magnus Tester');
      const eloInput = modal.locator('input[inputmode="numeric"]').first();
      await eloInput.fill('2150');

      const saveBtn = modal.locator('button:has-text("Opslaan & Starten"), button:has-text("Save & Start Studio")').first();
      await saveBtn.click();
      await expect(modal).toBeHidden();

      const savedProfile = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('shamata.userProfile.v1') || '{}')
      );
      expect(savedProfile.completedOnboarding).toBe(true);
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('launches cleanly, plays e2-e4 + e7-e5, navigates and checks layout', async () => {
    const session = await launchShamata({ viewport: { width: 1400, height: 900 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Play 1. e4 e5 on the board via real pointer clicks
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });

      await page.locator('[data-square="e7"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e5"]').dispatchEvent('pointerdown', { button: 0 });

      // Verify move notation appears in the move tree
      await expect(page.locator('text=e4').first()).toBeVisible();
      await expect(page.locator('text=e5').first()).toBeVisible();

      // Navigate back with ArrowLeft and play an alternative 1...c5 variation
      await page.keyboard.press('ArrowLeft');
      await page.locator('[data-square="c7"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="c5"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('text=c5').first()).toBeVisible();

      // UX overflow check at 1400x900
      const overflowIssues = await session.auditLayoutOverflow();
      expect(overflowIssues).toEqual([]);

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('can spar from current position, resign/stop, and immediately explore variations (v1.2.4)', async () => {
    const session = await launchShamata({ viewport: { width: 1400, height: 900 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Open Spar from current position button beneath board
      const sparBtn = page.locator('button[title*="Spar"], button:has-text("Spar")').first();
      await expect(sparBtn).toBeVisible();
      await sparBtn.click();

      // Play 1. e4 in sparring
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });

      // Stop/Resign sparring if active
      const stopBtn = page.locator('button:has-text("Stop"), button:has-text("Opgeven"), button:has-text("Resign")').first();
      if (await stopBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
        await stopBtn.click();
        // Confirm 2-step if modal/confirm appears
        const confirmBtn = page.locator('button:has-text("Bevestig"), button:has-text("Confirm"), button:has-text("Ja"), button:has-text("Yes")').first();
        if (await confirmBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
          await confirmBtn.click();
        }
      }

      // Post-sparring: step back and play a variation immediately — board must NOT be locked
      await page.keyboard.press('Home');
      await page.locator('[data-square="d2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="d4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('text=d4').first()).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
