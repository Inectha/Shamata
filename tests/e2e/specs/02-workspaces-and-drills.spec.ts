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
      await page.getByTestId('pillar-btn-prep').click();
      const repTabBtn = page.getByRole('button', { name: /Repertoire/i }).first();
      await expect(repTabBtn).toBeVisible();
      await repTabBtn.click();

      const srsDrillBtn = page.getByRole('button', { name: /SRS Drill/i }).first();
      await expect(srsDrillBtn).toBeVisible();
      await srsDrillBtn.click();

      const drillBanner = page.getByText(/Drill Active|Oefening Actief/i).first();
      await expect(drillBanner).toBeVisible();

      // 2. Command Palette: Drill -> Analysis (UnifiedInsightPanel)
      await page.keyboard.press('Control+k');
      const paletteInput = page
        .locator('input[placeholder*="commando" i], input[placeholder*="command" i]')
        .first();
      await expect(paletteInput).toBeVisible();
      await paletteInput.fill('Workspace: Analysis');
      const studioOption = page.getByRole('option', { name: /Workspace: Analysis/i }).first();
      await expect(studioOption).toBeVisible();
      await expect(studioOption).toHaveAttribute('aria-selected', 'true');
      await paletteInput.press('Enter');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toHaveCount(0);

      // Drill must cleanly terminate and UnifiedInsightPanel must become active
      await expect(drillBanner).toHaveCount(0);
      await expect(page.getByTestId('unified-insight-panel').first()).toBeVisible();

      // Board remains interactive: play 1. e4
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();

      // 3. Command Palette: Analysis -> Arena (start an active sparring session)
      await page.keyboard.press('Control+k');
      await expect(paletteInput).toBeVisible();
      await paletteInput.fill('Workspace: Arena');
      const sparOption = page.getByRole('option', { name: /Workspace: Arena/i }).first();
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

      // 4. Command Palette: Arena -> Analysis (confirms mode transition and unlocks board)
      await page.keyboard.press('Control+k');
      await expect(paletteInput).toBeVisible();
      await paletteInput.fill('Workspace: Analysis');
      const deepOption = page.getByRole('option', { name: /Workspace: Analysis/i }).first();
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

  test('audits 1280x720 overflow, tab clipping, and 1-click switch cost across all 4 pillars + orthogonal Focus', async () => {
    const session = await launchShamata({ viewport: { width: 1280, height: 720 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      const pillars: Array<{ id: string; testId: string }> = [
        { id: 'analysis', testId: 'pillar-btn-analysis' },
        { id: 'prep', testId: 'pillar-btn-prep' },
        { id: 'arena', testId: 'pillar-btn-arena' },
        { id: 'live', testId: 'pillar-btn-live' },
      ];

      for (const pillar of pillars) {
        const btn = page.getByTestId(pillar.testId);
        await expect(btn, `Pillar button missing: ${pillar.id}`).toBeVisible();

        // Click-count = 1 click per pillar switch
        await btn.click();
        await expect(btn).toHaveAttribute('aria-pressed', 'true');
        await page.waitForTimeout(220);

        await expect(page.locator('[data-square="e4"]').first()).toBeVisible();

        const layoutIssues = await session.auditLayoutOverflow();
        expect(layoutIssues, `Layout overflow in pillar ${pillar.id}`).toEqual([]);

        const docOverflow = await session.auditDocumentOverflow();
        expect(docOverflow.hasHorizontalOverflow, `Doc horizontal overflow in ${pillar.id}`).toBe(
          false
        );
        expect(docOverflow.hasVerticalOverflow, `Doc vertical overflow in ${pillar.id}`).toBe(false);

        const tabClips = await session.auditDockviewTabClipping();
        expect(tabClips, `Dockview tab clipping in pillar ${pillar.id}`).toEqual([]);
      }

      // Verify orthogonal Focus (F11 / button / Esc) does NOT mutate active pillar
      await page.getByTestId('pillar-btn-analysis').click();
      const focusBtn = page.getByTestId('topbar-focus-btn');
      await focusBtn.click();
      await expect(focusBtn).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('pillar-btn-analysis')).toHaveAttribute('aria-pressed', 'true');
      expect(await session.auditLayoutOverflow()).toEqual([]);

      await page.keyboard.press('Escape');
      await expect(focusBtn).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByTestId('pillar-btn-analysis')).toHaveAttribute('aria-pressed', 'true');

      // Switch back to analysis and verify board remains interactive
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('[data-square="e4"] svg').first()).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('manually added Dockview tabs show close (×) button and can be removed without resetting the preset', async () => {
    const session = await launchShamata({ viewport: { width: 1280, height: 720 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Open Workspace menu and manually add Database Browser in Analysis pillar
      const wsMenuBtn = page.locator('header nav > div').nth(3).locator('button').first();
      await wsMenuBtn.click();
      await page
        .locator('header nav > div')
        .nth(3)
        .getByRole('button', { name: /^Database Browser$/i })
        .click();

      const dbTab = page.locator('.dv-tab', { hasText: /Database Browser/i }).first();
      await expect(dbTab).toBeVisible();

      // Close button (×) inside the Dockview tab must be visible and clickable
      const closeBtn = dbTab.locator('.dv-default-tab-action').first();
      await expect(closeBtn).toBeVisible();
      await closeBtn.click();

      // Added tab is removed cleanly without resetting the active Analysis pillar or sibling panels
      await expect(page.locator('.dv-tab', { hasText: /Database Browser/i })).toHaveCount(0);
      await expect(page.getByTestId('pillar-btn-analysis')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('move-tree-panel')).toBeVisible();

      // Switch to Prep, manually add Unified Insight / Engines tab, and close it cleanly
      await page.getByTestId('pillar-btn-prep').click();
      await wsMenuBtn.click();
      await page
        .locator('header nav > div')
        .nth(3)
        .getByRole('button', { name: /Multi-Engine UCI/i })
        .click();

      const enginesTab = page.locator('.dv-tab', { hasText: /^Engines$/i }).first();
      await expect(enginesTab).toBeVisible();
      const enginesCloseBtn = enginesTab.locator('.dv-default-tab-action').first();
      await expect(enginesCloseBtn).toBeVisible();
      await enginesCloseBtn.click();

      await expect(page.locator('.dv-tab', { hasText: /^Engines$/i })).toHaveCount(0);
      await expect(page.getByTestId('pillar-btn-prep')).toHaveAttribute('aria-pressed', 'true');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('named custom workspace presets can be created, applied, renamed, updated, and deleted cleanly', async () => {
    const session = await launchShamata({ viewport: { width: 1280, height: 720 } });
    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      const wsMenuContainer = page.locator('header nav > div').nth(3);
      const wsMenuBtn = wsMenuContainer.locator('button').first();

      // 1. Add Database Browser in Analysis, then save as named custom preset "Study Desk"
      await wsMenuBtn.click();
      await wsMenuContainer.getByRole('button', { name: /^Database Browser$/i }).click();
      await expect(page.locator('.dv-tab', { hasText: /Database Browser/i }).first()).toBeVisible();

      await wsMenuBtn.click();
      const presetInput = page.getByTestId('named-preset-input');
      await expect(presetInput).toBeVisible();
      await presetInput.fill('Study Desk');
      await page.getByTestId('named-preset-save-btn').click();

      const presetRow = wsMenuContainer.locator('[data-testid^="named-preset-row-"]').first();
      await expect(presetRow).toBeVisible();
      await expect(presetRow).toContainText('Study Desk');

      // 2. Switch to Arena pillar, then re-apply "Study Desk" and verify layout + pillar restore
      await page.keyboard.press('Escape');
      await page.getByTestId('pillar-btn-arena').click();
      await expect(page.getByTestId('pillar-btn-arena')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.dv-tab', { hasText: /Database Browser/i })).toHaveCount(0);

      await wsMenuBtn.click();
      await presetRow.getByRole('button', { name: /Study Desk/i }).click();
      await expect(page.getByTestId('pillar-btn-analysis')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.dv-tab', { hasText: /Database Browser/i }).first()).toBeVisible();

      // 3. Rename "Study Desk" -> "GM Prep Desk"
      await wsMenuBtn.click();
      await presetRow.locator('button[title*="Rename"], button[title*="Hernoemen"]').first().click();
      const renameInput = presetRow.locator('input[type="text"]').first();
      await renameInput.fill('GM Prep Desk');
      await renameInput.press('Enter');
      await expect(presetRow).toContainText('GM Prep Desk');

      // 4. Update/overwrite preset with current layout
      await presetRow.locator('button[title*="Update"], button[title*="Bijwerken"]').first().click();
      await expect(page.getByTestId('studio-toast')).toBeVisible();

      // 5. Delete preset cleanly
      await presetRow.locator('button[title*="Delete"], button[title*="Verwijderen"]').first().click();
      await expect(wsMenuContainer.locator('[data-testid^="named-preset-row-"]')).toHaveCount(0);

      await page.keyboard.press('Escape');
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
