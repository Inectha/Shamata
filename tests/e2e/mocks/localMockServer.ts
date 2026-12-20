import * as http from 'http';
import type { AddressInfo } from 'net';

export interface LocalMockServer {
  baseUrl: string;
  lichessBaseUrl: string;
  updaterApiUrl: string;
  requests: Array<{ method: string; url: string }>;
  close: () => Promise<void>;
}

function crc32Buf(data: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZip(fileName: string, content: Buffer): Buffer {
  const nameBuf = Buffer.from(fileName, 'utf8');
  const crc = crc32Buf(content);
  const size = content.length;

  const lfh = Buffer.alloc(30 + nameBuf.length);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(20, 4);
  lfh.writeUInt16LE(0, 6);
  lfh.writeUInt16LE(0, 8);
  lfh.writeUInt16LE(0, 10);
  lfh.writeUInt16LE(0, 12);
  lfh.writeUInt32LE(crc, 14);
  lfh.writeUInt32LE(size, 18);
  lfh.writeUInt32LE(size, 22);
  lfh.writeUInt16LE(nameBuf.length, 26);
  lfh.writeUInt16LE(0, 28);
  nameBuf.copy(lfh, 30);

  const cdOffset = lfh.length + size;
  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(0, 8);
  cd.writeUInt16LE(0, 10);
  cd.writeUInt16LE(0, 12);
  cd.writeUInt16LE(0, 14);
  cd.writeUInt32LE(crc, 16);
  cd.writeUInt32LE(size, 20);
  cd.writeUInt32LE(size, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt16LE(0, 30);
  cd.writeUInt16LE(0, 32);
  cd.writeUInt16LE(0, 34);
  cd.writeUInt16LE(0, 36);
  cd.writeUInt32LE(0, 38);
  cd.writeUInt32LE(0, 42);
  nameBuf.copy(cd, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([lfh, content, cd, eocd]);
}

/**
 * Lightweight loopback HTTP/NDJSON mock server for offline deterministic E2E testing
 * of Lichess Bot streams, GitHub Release auto-updater checks, and TWIC Hub batches.
 */
export async function startLocalMockServer(options?: {
  latestVersion?: string;
  botUsername?: string;
  activeGameId?: string;
  slowTwicIssue?: number;
  slowTwicDelayMs?: number;
}): Promise<LocalMockServer> {
  const latestVersion = options?.latestVersion || '9.9.9';
  const botUsername = options?.botUsername || 'ShamataTestBot';
  const activeGameId = options?.activeGameId || 'MOCKGAME01';
  const slowTwicIssue = options?.slowTwicIssue;
  const slowTwicDelayMs = options?.slowTwicDelayMs ?? 12_000;
  const requests: Array<{ method: string; url: string }> = [];
  const openStreams = new Set<http.ServerResponse>();
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>();

  let baseUrl = '';

  const server = http.createServer((req, res) => {
    const method = req.method || 'GET';
    const url = req.url || '/';
    requests.push({ method, url });

    // GitHub Updater mock
    if (url.startsWith('/github/releases/latest')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          tag_name: `v${latestVersion}`,
          name: `Shamata v${latestVersion}`,
          html_url: `${baseUrl}/github/releases/tag/v${latestVersion}`,
          body: 'Mock release notes for E2E verification.',
          assets: [
            {
              name: `Shamata-Setup-${latestVersion}-win-x64.exe`,
              browser_download_url: `${baseUrl}/github/assets/Shamata-Setup-${latestVersion}-win-x64.exe`,
              size: 1024,
            },
            {
              name: `Shamata-${latestVersion}-win-x64.zip`,
              browser_download_url: `${baseUrl}/github/assets/Shamata-${latestVersion}-win-x64.zip`,
              size: 1024,
            },
          ],
        })
      );
      return;
    }

    // Lichess Account
    if (url === '/api/account') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: botUsername.toLowerCase(),
          username: botUsername,
          title: 'BOT',
          perfs: { blitz: { rating: 2100 }, rapid: { rating: 2150 } },
        })
      );
      return;
    }

    // Lichess Event Stream (NDJSON)
    if (url === '/api/stream/event') {
      res.writeHead(200, {
        'Content-Type': 'application/x-ndjson',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      openStreams.add(res);
      res.write(
        JSON.stringify({
          type: 'gameStart',
          game: {
            gameId: activeGameId,
            fullId: `${activeGameId}xxxx`,
            color: 'white',
            fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
            hasMoved: false,
            isMyTurn: true,
            opponent: { id: 'opponent', username: 'OpponentBot', rating: 2050 },
            speed: 'blitz',
            perf: 'blitz',
            rated: false,
          },
        }) + '\n'
      );
      req.on('close', () => openStreams.delete(res));
      return;
    }

    // Lichess Game Stream (NDJSON)
    if (url.startsWith(`/api/bot/game/stream/${activeGameId}`)) {
      res.writeHead(200, {
        'Content-Type': 'application/x-ndjson',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      openStreams.add(res);
      res.write(
        JSON.stringify({
          type: 'gameFull',
          id: activeGameId,
          rated: false,
          variant: { key: 'standard', name: 'Standard' },
          clock: { initial: 180000, increment: 2000 },
          speed: 'blitz',
          white: { id: botUsername.toLowerCase(), name: botUsername, title: 'BOT', rating: 2100 },
          black: { id: 'opponent', name: 'OpponentBot', title: 'BOT', rating: 2050 },
          initialFen: 'startpos',
          state: {
            type: 'gameState',
            moves: '',
            wtime: 180000,
            btime: 180000,
            winc: 2000,
            binc: 2000,
            status: 'started',
          },
        }) + '\n'
      );
      req.on('close', () => openStreams.delete(res));
      return;
    }

    // Lichess move / resign / chat ack
    if (url.startsWith('/api/bot/game/') || url.startsWith('/api/challenge/')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (url.startsWith('/api/bot/online')) {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      res.end('');
      return;
    }

    // TWIC ZIP PGN mock endpoints for Download Hub batch / cancel testing
    const twicMatch = url.match(/^\/twic\/twic(\d+)g\.zip$/i);
    if (twicMatch) {
      const issueNum = Number(twicMatch[1]);
      const pgnText = `[Event "TWIC ${issueNum}"]\n[Site "Mock"]\n[Date "2026.12.20"]\n[White "Player A"]\n[Black "Player B"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0\n`;
      const zipBuf = buildStoredZip(`twic${issueNum}.pgn`, Buffer.from(pgnText, 'utf8'));

      const sendZip = () => {
        if (res.writableEnded || res.destroyed) return;
        res.writeHead(200, {
          'Content-Type': 'application/zip',
          'Content-Length': String(zipBuf.length),
        });
        res.end(zipBuf);
      };

      if (slowTwicIssue === issueNum) {
        const timer = setTimeout(() => {
          pendingTimers.delete(timer);
          sendZip();
        }, slowTwicDelayMs);
        pendingTimers.add(timer);
        req.on('close', () => {
          clearTimeout(timer);
          pendingTimers.delete(timer);
        });
      } else {
        sendZip();
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: `Unmocked endpoint: ${url}` }));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  return {
    baseUrl,
    lichessBaseUrl: baseUrl,
    updaterApiUrl: `${baseUrl}/github/releases/latest`,
    requests,
    async close() {
      for (const timer of pendingTimers) {
        clearTimeout(timer);
      }
      pendingTimers.clear();
      for (const stream of openStreams) {
        try {
          stream.end();
        } catch {
          // ignore
        }
      }
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
