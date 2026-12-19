import * as http from 'http';
import type { AddressInfo } from 'net';

export interface LocalMockServer {
  baseUrl: string;
  lichessBaseUrl: string;
  updaterApiUrl: string;
  requests: Array<{ method: string; url: string }>;
  close: () => Promise<void>;
}

/**
 * Lightweight loopback HTTP/NDJSON mock server for offline deterministic E2E testing
 * of Lichess Bot streams and GitHub Release auto-updater checks.
 */
export async function startLocalMockServer(options?: {
  latestVersion?: string;
  botUsername?: string;
  activeGameId?: string;
}): Promise<LocalMockServer> {
  const latestVersion = options?.latestVersion || '9.9.9';
  const botUsername = options?.botUsername || 'ShamataTestBot';
  const activeGameId = options?.activeGameId || 'MOCKGAME01';
  const requests: Array<{ method: string; url: string }> = [];
  const openStreams = new Set<http.ServerResponse>();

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
