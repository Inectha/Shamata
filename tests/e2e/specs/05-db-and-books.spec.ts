import { expect, test } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { computePolyglotZobrist, encodePolyglotKeyMove } from '../../../electron/polyglotBook';
import { launchShamata } from '../fixtures/electronApp';

function writeMinimalPolyglotBin(
  filePath: string,
  entries: Array<{ fen: string; uci: string; weight: number; learn?: number }>
): void {
  const encoded = entries
    .map((e) => ({
      key: computePolyglotZobrist(e.fen),
      rawMove: encodePolyglotKeyMove(e.uci),
      weight: e.weight,
      learn: e.learn ?? 0,
    }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : b.weight - a.weight));

  const buf = Buffer.alloc(encoded.length * 16);
  for (let i = 0; i < encoded.length; i++) {
    const off = i * 16;
    buf.writeBigUInt64BE(encoded[i].key, off);
    buf.writeUInt16BE(encoded[i].rawMove, off + 8);
    buf.writeUInt16BE(encoded[i].weight, off + 10);
    buf.writeUInt32BE(encoded[i].learn, off + 12);
  }
  fs.writeFileSync(filePath, buf);
}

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

  test('cancels 50k+ game PGN Stage 2 worker mid-indexing cleanly without corrupting manifest', async () => {
    const tmpPgn = path.join(os.tmpdir(), `shamata-e2e-50k-${Date.now()}.pgn`);
    const sampleGame =
      '[Event "Synthetic 50k"]\n[Site "Local"]\n[Date "2026.12.20"]\n[White "Alpha"]\n[Black "Beta"]\n[Result "1/2-1/2"]\n[WhiteElo "2500"]\n[BlackElo "2500"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 1/2-1/2\n\n';
    const gameCount = 50_100;
    const chunk = sampleGame.repeat(500);
    const fd = fs.openSync(tmpPgn, 'w');
    try {
      for (let i = 0; i < gameCount; i += 500) {
        const count = Math.min(500, gameCount - i);
        fs.writeSync(fd, count === 500 ? chunk : sampleGame.repeat(count));
      }
    } finally {
      fs.closeSync(fd);
    }

    const session = await launchShamata({
      dialogs: {
        'db:importPgnDialog': [tmpPgn],
      },
    });

    let importedSourceId: string | null = null;
    try {
      const { page } = session;

      // Track Stage 2 worker progress events inside renderer
      await page.evaluate(() => {
        const g = globalThis as unknown as {
          __dbIndexingEvents: Array<{ phase: string; gamesParsed: number; percent: number }>;
        };
        g.__dbIndexingEvents = [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).shamata.onDbImportProgress(
          (prog: { phase: string; gamesParsed: number; percent: number }) => {
            g.__dbIndexingEvents.push({
              phase: prog.phase,
              gamesParsed: prog.gamesParsed,
              percent: prog.percent,
            });
          }
        );
      });

      const importRes = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.dbImportPgnDialog();
      });

      expect(importRes).toMatchObject({ ok: true });
      expect(importRes.source?.gameCount).toBe(gameCount);
      importedSourceId = importRes.source?.id ?? null;
      expect(importedSourceId).toBeTruthy();

      // Wait until Stage 2 worker emits at least one 'indexing' progress tick
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const g = globalThis as unknown as {
                __dbIndexingEvents?: Array<{ phase: string; gamesParsed: number }>;
              };
              return (g.__dbIndexingEvents || []).some((e) => e.phase === 'indexing');
            }),
          { timeout: 15_000 }
        )
        .toBe(true);

      // Cancel Stage 2 worker mid-indexing
      await page.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).shamata.dbCancelImport();
      });
      await page.waitForTimeout(450);

      // Verify manifest remains valid and Stage 1 source survived cancellation
      const sourcesAfterCancel = (await page.evaluate(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.dbListSources();
      })) as Array<{ id: string; gameCount: number; needsPositionIndex?: boolean }>;

      const found = sourcesAfterCancel.find((s) => s.id === importedSourceId);
      expect(found).toBeTruthy();
      expect(found?.gameCount).toBe(gameCount);

      session.assertNoRuntimeErrors();
    } finally {
      if (importedSourceId) {
        await session.page
          .evaluate(async (id: string) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (window as any).shamata.dbRemoveSource(id);
          }, importedSourceId)
          .catch(() => {});
      }
      await session.close();
      fs.rmSync(tmpPgn, { force: true });
    }
  });

  test('queries Polyglot .bin opening books with en-passant & castling FENs', async () => {
    const tmpBookPath = path.join(os.tmpdir(), `shamata-e2e-ep-castle-${Date.now()}.bin`);
    const epCapturableFen = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
    const epNotCapturableFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    const castlingKingsideFen =
      'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 5';
    const castlingQueensideFen =
      'r3kbnr/pppqpppp/2n5/3p1b2/3P1B2/2N5/PPPQPPPP/R3KBNR w KQkq - 4 5';

    writeMinimalPolyglotBin(tmpBookPath, [
      { fen: epCapturableFen, uci: 'e5d6', weight: 120 },
      { fen: epNotCapturableFen, uci: 'e7e5', weight: 100 },
      { fen: castlingKingsideFen, uci: 'e1g1', weight: 200 },
      { fen: castlingQueensideFen, uci: 'e1c1', weight: 180 },
    ]);

    const session = await launchShamata({
      dialogs: {
        'book:addBinDialog': tmpBookPath,
      },
    });

    let addedBookId: string | null = null;
    try {
      const { page } = session;

      const addRes = await page.evaluate(async () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.bookAddBinDialog();
      });
      expect(addRes).toMatchObject({ ok: true });
      addedBookId = addRes?.book?.id ?? null;
      expect(addedBookId).toBeTruthy();

      // 1. En-passant FEN with adjacent capturing pawn (e5xd6)
      const epHits = (await page.evaluate(async (fen: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.bookQueryPosition(fen);
      }, epCapturableFen)) as Array<{ uci: string; san: string; weight: number }>;
      expect(epHits.some((m) => m.uci === 'e5d6' && m.san === 'exd6')).toBe(true);

      // 2. Non-capturable ep FEN (Polyglot omits ep key when no enemy pawn can capture)
      const noEpHits = (await page.evaluate(async (fen: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.bookQueryPosition(fen);
      }, epNotCapturableFen)) as Array<{ uci: string; san: string }>;
      expect(noEpHits.some((m) => m.uci === 'e7e5' && m.san === 'e5')).toBe(true);

      // 3. Kingside & Queenside castling FENs (Polyglot e1h1 -> e1g1 / O-O and e1a1 -> e1c1 / O-O-O)
      const ooHits = (await page.evaluate(async (fen: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.bookQueryPosition(fen);
      }, castlingKingsideFen)) as Array<{ uci: string; san: string }>;
      expect(ooHits.some((m) => m.uci === 'e1g1' && m.san === 'O-O')).toBe(true);

      const oooHits = (await page.evaluate(async (fen: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.bookQueryPosition(fen);
      }, castlingQueensideFen)) as Array<{ uci: string; san: string }>;
      expect(oooHits.some((m) => m.uci === 'e1c1' && m.san === 'O-O-O')).toBe(true);

      // 4. Also query bundled gm2001.bin (if auto-registered) on Ruy Lopez castling FEN
      const ruyCastlingFen = 'r1bqkb1r/1ppp1ppp/p1n2n2/4p3/B3P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 5';
      const gmHits = (await page.evaluate(async (fen: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (window as any).shamata.bookQueryPosition(fen);
      }, ruyCastlingFen)) as Array<{ uci: string; san: string; bookName: string }>;
      if (gmHits.length > 0) {
        expect(gmHits.some((m) => m.san === 'O-O')).toBe(true);
      }

      session.assertNoRuntimeErrors();
    } finally {
      if (addedBookId) {
        await session.page
          .evaluate(async (id: string) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            await (window as any).shamata.bookRemove(id);
          }, addedBookId)
          .catch(() => {});
      }
      await session.close();
      fs.rmSync(tmpBookPath, { force: true });
    }
  });
});
