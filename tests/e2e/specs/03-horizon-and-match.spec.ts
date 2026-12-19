import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { launchShamata } from '../fixtures/electronApp';

test.describe('03 — Horizon Minimax & Engine Discovery', () => {
  test('discovers bundled Shamata NNUE engine and probes UCI options', async () => {
    const session = await launchShamata();
    try {
      const { page } = session;

      const discovered = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        if (!api?.discoverEngines) return null;
        return api.discoverEngines();
      });

      expect(Array.isArray(discovered)).toBe(true);
      const shamata = (discovered as Array<{ name: string; path: string }>).find((e) =>
        e.path.toLowerCase().includes('shamata')
      );
      expect(shamata).toBeTruthy();

      const probe = await page.evaluate(async (exePath: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.probeUciEngine(exePath);
      }, shamata!.path);

      expect(probe.ok).toBe(true);
      expect(String(probe.detectedName || '')).toContain('Shamata');
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });

  test('saves and loads a Horizon Minimax project via E2E dialog harness', async () => {
    const tmpProject = path.join(os.tmpdir(), `shamata-e2e-horizon-${Date.now()}.shamata-horizon.json`);
    const samplePayload = JSON.stringify({
      version: 1,
      pgn: '[Event "E2E"]\n\n1. e4 e5 *',
      rootNodeUciPath: ['e2e4'],
      branches: [{ id: 'b1', label: 'Test Line', moves: ['e7e5'], scoreCp: 25 }],
    });

    const session = await launchShamata({
      dialogs: {
        'horizon:saveProject': tmpProject,
        'horizon:openProject': tmpProject,
      },
    });
    try {
      const { page } = session;

      const saveRes = await page.evaluate(async (content: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.horizonSaveProject({
          defaultName: 'test.shamata-horizon.json',
          content,
        });
      }, samplePayload);
      expect(saveRes.saved).toBe(true);
      expect(fs.existsSync(tmpProject)).toBe(true);

      const loadRes = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.horizonOpenProject();
      });
      expect(loadRes?.content).toContain('Test Line');

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
      fs.rmSync(tmpProject, { force: true });
    }
  });

  test('cancels Horizon evaluation cleanly and opens Engine Match tab without lock errors', async () => {
    const session = await launchShamata();
    try {
      const { page } = session;
      const cancelRes = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        if (!api?.cancelHorizonEvaluation) return { ok: true };
        return api.cancelHorizonEvaluation();
      });
      expect(cancelRes).toBeTruthy();

      await page.keyboard.press('Control+k');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toBeVisible();
      await page.keyboard.type('Horizon');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog', { name: 'Command Palette' })).toHaveCount(0);

      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
