import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';
import { startLocalMockServer } from '../mocks/localMockServer';

test.describe('04 — Lichess Bot Studio (Offline NDJSON Mock)', () => {
  test('connects to mocked Lichess NDJSON stream and keeps unrelated PGN board unlocked', async () => {
    const mock = await startLocalMockServer({
      botUsername: 'ShamataTestBot',
      activeGameId: 'MOCKGAME01',
    });

    const session = await launchShamata({
      lichessBaseUrl: mock.lichessBaseUrl,
      viewport: { width: 1400, height: 900 },
    });

    try {
      const { page } = session;
      await session.dismissWelcomeModal();

      // Connect Lichess Bot service via IPC against local loopback mock
      const connectResult = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        await api.lichessBotSaveToken('lip_e2e_mock_token');
        const res = await api.lichessBotConnect();
        const snap = await api.lichessBotGetSnapshot();
        return { res, snap };
      });

      expect(connectResult.res.ok).toBe(true);
      expect(connectResult.snap.account?.username).toBe('ShamataTestBot');
      expect(mock.requests.some((r) => r.url === '/api/account')).toBe(true);

      // Disconnect cleanly
      await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (window as any).shamata.lichessBotDisconnect();
      });
      const disconnectedSnap = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.lichessBotGetSnapshot();
      });
      expect(disconnectedSnap.connectionStatus).toBe('disconnected');

      // Board remains interactive for normal analysis
      await page.locator('[data-square="e2"]').dispatchEvent('pointerdown', { button: 0 });
      await page.locator('[data-square="e4"]').dispatchEvent('pointerdown', { button: 0 });
      await expect(page.locator('text=e4').first()).toBeVisible();

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      await mock.close();
    }
  });
});
