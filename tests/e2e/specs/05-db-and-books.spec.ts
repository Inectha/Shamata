import { expect, test } from '@playwright/test';
import { launchShamata } from '../fixtures/electronApp';

test.describe('05 — Database & Opening Books', () => {
  test('queries database sources, runs novelty scan filters, and lists Polyglot books', async () => {
    const session = await launchShamata();
    try {
      const { page } = session;

      const dbRes = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const api = (window as any).shamata;
        const sources = await api.dbListSources();
        const books = await api.bookList();
        const scan = await api.dbScanRepertoireNovelties({
          positions: [
            {
              nodeId: 'n1',
              fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
              pathSan: '1.e4',
              repertoireChildSans: ['e5'],
              isOpponentTurn: true,
            },
          ],
          minGames: 1,
          minElo: 2000,
          minYear: 2015,
        });
        return { sources, books, scan };
      });

      expect(Array.isArray(dbRes.sources)).toBe(true);
      expect(Array.isArray(dbRes.books)).toBe(true);
      expect(dbRes.scan).toBeTruthy();
      expect(typeof dbRes.scan.scannedPositions).toBe('number');
      session.assertNoRuntimeErrors();
    } finally {
      await session.close();
    }
  });
});
