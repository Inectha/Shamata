import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';

test.describe('06 — Windows PGN, Session Restore & PDF', () => {
  test('recovers gracefully from corrupt CUSTOM_LAYOUT and opens Command Palette with ARIA listbox', async () => {
    const session = await launchShamata();
    try {
      const { page } = session;

      await page.evaluate(() => {
        localStorage.setItem('shamata.customLayout.v1', '{"version":2,"layout":{"broken":true}}');
      });
      await page.reload();
      await page.waitForSelector('[data-square="e2"]', { timeout: 15000 });

      await page.keyboard.press('Control+k');
      const listbox = page.getByRole('listbox', { name: 'Commands' });
      await expect(listbox).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(listbox).toHaveCount(0);

      const syzStatus = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata?.hubGetSyzygyStatus?.();
      });
      expect(syzStatus).toBeTruthy();
      expect(typeof syzStatus.freeBytes).toBe('number');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
