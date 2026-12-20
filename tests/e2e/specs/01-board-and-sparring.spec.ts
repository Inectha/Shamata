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

  test('shows 4-piece promotion chooser during active sparring, dismisses cleanly, and unlocks board on mid-game abort', async () => {
    const session = await launchShamata({ viewport: { width: 1400, height: 900 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Open Board -> Position Editor (Board Setup)...
      const boardMenuBtn = page.locator('header nav > div').nth(1).locator('button').first();
      await boardMenuBtn.click();
      await page
        .getByText(/Position Editor \(Board Setup\)|Stelling-editor \(Board Setup\)/i)
        .first()
        .click();

      const setupDialog = page.getByRole('dialog', { name: 'Board Setup' });
      await expect(setupDialog).toBeVisible();

      // Load legal promotion FEN and start sparring directly from setup
      const fenInput = setupDialog.locator('input[type="text"]').first();
      await fenInput.fill('k7/4P3/8/8/8/8/8/4K3 w - - 0 1');
      await expect(
        setupDialog.getByText(/Valid chess position|Geldige schaakstelling/i)
      ).toBeVisible();

      await setupDialog
        .getByRole('button', { name: /Play from this Position|Speel vanaf deze stelling/i })
        .click();
      await expect(setupDialog).toBeHidden();

      // Wait for active sparring session and pawn on e7
      const resignBtn = page.getByRole('button', { name: /^(Resign|Geef op)$/i }).first();
      await expect(resignBtn).toBeVisible();
      await expect(page.locator('[data-square="e7"] svg').first()).toBeVisible();

      // Move e7 -> e8 to trigger the 4-piece promotion chooser overlay
      await page.locator('[data-square="e7"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e8"]').dispatchEvent('pointerdown', { button: 0 });

      const promoOverlay = page.locator('div.absolute.inset-0.z-30').first();
      await expect(promoOverlay).toBeVisible();
      const promoButtons = promoOverlay.locator('button');
      await expect(promoButtons).toHaveCount(4);
      for (let i = 0; i < 4; i++) {
        await expect(promoButtons.nth(i)).toBeVisible();
      }

      // Dismiss promotion chooser overlay via backdrop click, then immediately abort sparring
      await promoOverlay.click({ position: { x: 5, y: 5 } });
      await expect(promoOverlay).toBeHidden();

      await resignBtn.click();
      const confirmBtn = page
        .locator('button:has-text("Bevestig"), button:has-text("Confirm"), button:has-text("Ja"), button:has-text("Yes")')
        .first();
      if (await confirmBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
        await confirmBtn.click();
      }

      // Board must unlock cleanly so post-abort moves work immediately
      await expect(page.getByTestId('board-lock-pill')).toHaveCount(0);
      await page.locator('[data-square="e1"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="d1"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('[data-square="d1"] svg').first()).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('opens inline ArrowRight Variation Picker with 4 sibling sidelines and activates selected sideline via keyboard', async () => {
    const session = await launchShamata({ viewport: { width: 1400, height: 900 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      const moveTree = page.getByTestId('move-tree-panel');
      await moveTree.getByRole('button', { name: /^(New|Nieuw)$/i }).click();

      // Play 1. e4 e5, then create 3 additional sibling replies (c5, e6, c6)
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e7"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e5"]').dispatchEvent('pointerdown', { button: 0 });

      for (const [from, to] of [
        ['c7', 'c5'],
        ['e7', 'e6'],
        ['c7', 'c6'],
      ] as const) {
        await page.keyboard.press('ArrowLeft');
        await page.locator(`[data-square="${from}"]`).dispatchEvent('pointerdown', { button: 0 });
        await page.locator(`[data-square="${to}"]`).dispatchEvent('pointerdown', { button: 0 });
      }

      // Step back to 1. e4 and trigger the inline Variation Picker via ArrowRight
      await page.keyboard.press('ArrowLeft');
      await expect(page.locator('[data-square="c6"] svg')).toHaveCount(0);
      await page.keyboard.press('ArrowRight');

      const pickerPrompt = moveTree.getByText(/Choose continuation|Kies voortzetting/i);
      await expect(pickerPrompt).toBeVisible();

      const pickerContainer = pickerPrompt.locator('xpath=ancestor::div[contains(@class,"border-b")][1]');
      for (const moveLabel of ['1...e5', '1...c5', '1...e6', '1...c6']) {
        await expect(pickerContainer.getByText(moveLabel)).toBeVisible();
      }

      // Select 3rd sibling (1...e6) with ArrowDown x2 + Enter
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');

      await expect(pickerPrompt).toBeHidden();
      await expect(page.locator('[data-square="e6"] svg').first()).toBeVisible();
      await expect(page.locator('[data-square="e7"] svg')).toHaveCount(0);

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
