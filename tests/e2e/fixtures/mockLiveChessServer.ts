import * as crypto from 'node:crypto';
import * as http from 'node:http';
import type * as net from 'node:net';
import type { EBoardLiveChessTableInfo } from '../../../src/core/eboard/types';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export interface MockLiveChessServerClockInput {
  whiteClockMs?: number;
  blackClockMs?: number;
  activeSide?: 'w' | 'b' | null;
  flagFallen?: 'w' | 'b' | null;
  flipped?: boolean;
}

export interface MockLiveChessServerHandle {
  port: number;
  url: string;
  httpUrl: string;
  emitSnapshot: (
    tableSerial: string,
    fen: string,
    clocks?: MockLiveChessServerClockInput
  ) => void;
  emitClock: (
    tableSerial: string,
    clocks: {
      whiteClockMs: number;
      blackClockMs: number;
      activeSide?: 'w' | 'b' | null;
      flagFallen?: 'w' | 'b' | null;
    }
  ) => void;
  emitGlitchFrame: (tableSerial: string) => void;
  setTables: (tables: EBoardLiveChessTableInfo[]) => void;
  getSentCommands: () => Array<Record<string, unknown>>;
  close: () => Promise<void>;
}

function encodeServerFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let headerLen = 2;
  if (len >= 126 && len <= 65535) headerLen = 4;
  else if (len > 65535) headerLen = 10;

  const frame = Buffer.allocUnsafe(headerLen + len);
  frame[0] = 0x80 | (opcode & 0x0f);
  if (len < 126) {
    frame[1] = len;
  } else if (len <= 65535) {
    frame[1] = 126;
    frame.writeUInt16BE(len, 2);
  } else {
    frame[1] = 127;
    frame.writeUInt32BE(Math.floor(len / 0x100000000), 2);
    frame.writeUInt32BE(len >>> 0, 6);
  }
  payload.copy(frame, headerLen);
  return frame;
}

function sendWsJson(socket: net.Socket, payload: unknown): void {
  if (socket.destroyed || !socket.writable) return;
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  socket.write(encodeServerFrame(0x1, buf));
}

export async function startMockLiveChessServer(options?: {
  port?: number;
  initialTables?: EBoardLiveChessTableInfo[];
}): Promise<MockLiveChessServerHandle> {
  let tables: EBoardLiveChessTableInfo[] = options?.initialTables
    ? options.initialTables.map((t) => ({ ...t }))
    : [
        {
          serialnr: 'DGT-MOCK-001',
          name: 'Board 1 (Mock DGT Smart Board)',
          white: 'Player White',
          black: 'Player Black',
          fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          whiteClockMs: 300_000,
          blackClockMs: 300_000,
          activeSide: 'w',
          flagFallen: null,
        },
      ];

  const sentCommands: Array<Record<string, unknown>> = [];
  const clients = new Set<net.Socket>();
  let feedSeq = 1;

  const broadcast = (payload: unknown) => {
    for (const sock of clients) {
      sendWsJson(sock, payload);
    }
  };

  const server = http.createServer((req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && (reqUrl === '/api/v1.0/eboards' || reqUrl === '/eboards')) {
      const body = JSON.stringify(tables);
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
      });
      res.end(body);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });

  server.on('upgrade', (req, socket: net.Socket, head: Buffer) => {
    const rawKey = req.headers['sec-websocket-key'];
    const wsKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    if (!wsKey) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(`${wsKey}${WS_GUID}`)
      .digest('base64');

    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '',
        '',
      ].join('\r\n')
    );

    clients.add(socket);
    let rxBuffer = head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);
    let fragmentOpcode: number | null = null;
    let fragmentChunks: Buffer[] = [];

    const handleTextMessage = (text: string) => {
      let parsed: Record<string, unknown> | null = null;
      try {
        const val = JSON.parse(text);
        if (val && typeof val === 'object') {
          parsed = val as Record<string, unknown>;
        }
      } catch {
        parsed = { raw: text };
      }
      if (parsed) {
        sentCommands.push(parsed);
      }

      if (!parsed) return;
      const callName = typeof parsed.call === 'string' ? parsed.call : '';
      const callId = parsed.id ?? 1;

      if (callName === 'eboards') {
        sendWsJson(socket, {
          response: 'call',
          id: callId,
          param: tables,
          time: Date.now(),
        });
      } else if (callName === 'subscribe') {
        sendWsJson(socket, {
          response: 'call',
          id: callId,
          param: { subscribed: true },
          time: Date.now(),
        });
        const paramObj =
          parsed.param && typeof parsed.param === 'object'
            ? (parsed.param as Record<string, unknown>)
            : null;
        const innerParam =
          paramObj?.param && typeof paramObj.param === 'object'
            ? (paramObj.param as Record<string, unknown>)
            : null;
        const requestedSerial =
          typeof innerParam?.serialnr === 'string'
            ? innerParam.serialnr
            : typeof paramObj?.serialnr === 'string'
            ? paramObj.serialnr
            : null;
        const matched = requestedSerial
          ? tables.find((t) => t.serialnr === requestedSerial)
          : tables[0];
        if (matched && matched.fen) {
          sendWsJson(socket, {
            response: 'feed',
            id: ++feedSeq,
            param: {
              serialnr: matched.serialnr,
              board: matched.fen,
              fen: matched.fen,
              whiteClockMs: matched.whiteClockMs,
              blackClockMs: matched.blackClockMs,
              activeSide: matched.activeSide ?? null,
              flagFallen: matched.flagFallen ?? null,
            },
            time: Date.now(),
          });
        }
      }
    };

    const drain = () => {
      while (rxBuffer.length >= 2) {
        const b0 = rxBuffer[0];
        const b1 = rxBuffer[1];
        const fin = (b0 & 0x80) !== 0;
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (rxBuffer.length < 4) return;
          payloadLen = rxBuffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (rxBuffer.length < 10) return;
          const hi = rxBuffer.readUInt32BE(2);
          const lo = rxBuffer.readUInt32BE(6);
          payloadLen = hi * 0x100000000 + lo;
          offset = 10;
        }

        const maskLen = masked ? 4 : 0;
        if (rxBuffer.length < offset + maskLen + payloadLen) return;

        let payload = rxBuffer.slice(offset + maskLen, offset + maskLen + payloadLen);
        if (masked) {
          const maskKey = rxBuffer.slice(offset, offset + 4);
          const unmasked = Buffer.allocUnsafe(payloadLen);
          for (let i = 0; i < payloadLen; i++) {
            unmasked[i] = payload[i] ^ maskKey[i & 3];
          }
          payload = unmasked;
        }

        rxBuffer = rxBuffer.slice(offset + maskLen + payloadLen);

        if (opcode === 0x8) {
          if (socket.writable) {
            socket.write(encodeServerFrame(0x8, Buffer.alloc(0)));
          }
          socket.destroy();
          return;
        }
        if (opcode === 0x9) {
          if (socket.writable) {
            socket.write(encodeServerFrame(0x0a, payload));
          }
          continue;
        }
        if (opcode === 0x0a) continue;

        if (opcode === 0x1 || opcode === 0x2) {
          if (fin) {
            handleTextMessage(payload.toString('utf8'));
          } else {
            fragmentOpcode = opcode;
            fragmentChunks = [payload];
          }
        } else if (opcode === 0x0 && fragmentOpcode !== null) {
          fragmentChunks.push(payload);
          if (fin) {
            const full = Buffer.concat(fragmentChunks);
            fragmentOpcode = null;
            fragmentChunks = [];
            handleTextMessage(full.toString('utf8'));
          }
        }
      }
    };

    if (rxBuffer.length > 0) drain();

    socket.on('data', (chunk: Buffer) => {
      rxBuffer = Buffer.concat([rxBuffer, chunk]);
      drain();
    });

    socket.on('close', () => {
      clients.delete(socket);
    });

    socket.on('error', () => {
      clients.delete(socket);
    });
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(options?.port ?? 0, '127.0.0.1');
  });

  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to resolve mock LiveChess server port');
  }
  const port = addr.port;
  const url = `ws://127.0.0.1:${port}/api/v1.0`;
  const httpUrl = `http://127.0.0.1:${port}`;

  return {
    port,
    url,
    httpUrl,
    emitSnapshot(tableSerial, fen, clocks) {
      const idx = tables.findIndex((t) => t.serialnr === tableSerial);
      if (idx >= 0) {
        tables[idx] = {
          ...tables[idx],
          fen,
          whiteClockMs: clocks?.whiteClockMs ?? tables[idx].whiteClockMs,
          blackClockMs: clocks?.blackClockMs ?? tables[idx].blackClockMs,
          activeSide:
            clocks?.activeSide !== undefined ? clocks.activeSide : tables[idx].activeSide,
          flagFallen:
            clocks?.flagFallen !== undefined ? clocks.flagFallen : tables[idx].flagFallen,
        };
      } else {
        tables.push({
          serialnr: tableSerial,
          fen,
          whiteClockMs: clocks?.whiteClockMs,
          blackClockMs: clocks?.blackClockMs,
          activeSide: clocks?.activeSide ?? null,
          flagFallen: clocks?.flagFallen ?? null,
        });
      }

      broadcast({
        response: 'feed',
        id: ++feedSeq,
        param: {
          serialnr: tableSerial,
          board: fen,
          fen,
          whiteClockMs: clocks?.whiteClockMs,
          blackClockMs: clocks?.blackClockMs,
          activeSide: clocks?.activeSide ?? null,
          flagFallen: clocks?.flagFallen ?? null,
          flipped: Boolean(clocks?.flipped),
        },
        time: Date.now(),
      });
    },
    emitClock(tableSerial, clocks) {
      const idx = tables.findIndex((t) => t.serialnr === tableSerial);
      if (idx >= 0) {
        tables[idx] = {
          ...tables[idx],
          whiteClockMs: clocks.whiteClockMs,
          blackClockMs: clocks.blackClockMs,
          activeSide: clocks.activeSide ?? null,
          flagFallen: clocks.flagFallen ?? null,
        };
      }
      broadcast({
        kind: 'clock',
        serialnr: tableSerial,
        tableSerial,
        whiteClockMs: clocks.whiteClockMs,
        blackClockMs: clocks.blackClockMs,
        activeSide: clocks.activeSide ?? null,
        flagFallen: clocks.flagFallen ?? null,
      });
    },
    emitGlitchFrame(tableSerial) {
      broadcast({
        response: 'feed',
        id: ++feedSeq,
        param: {
          serialnr: tableSerial,
          board: '8/8/8/8/8/8/8/8',
          fen: '8/8/8/8/8/8/8/8 w - - 0 1',
          glitch: true,
        },
        time: Date.now(),
      });
    },
    setTables(nextTables) {
      tables = nextTables.map((t) => ({ ...t }));
      broadcast({
        kind: 'tables',
        tables,
      });
    },
    getSentCommands() {
      return sentCommands.slice();
    },
    async close() {
      for (const sock of Array.from(clients)) {
        try {
          sock.destroy();
        } catch {
          // ignore
        }
      }
      clients.clear();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}
