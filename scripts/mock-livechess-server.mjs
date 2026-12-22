#!/usr/bin/env node
import * as crypto from 'node:crypto';
import * as http from 'node:http';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function parsePortArg(argv) {
  let port = 1982;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--port=')) {
      const val = Number(arg.slice('--port='.length));
      if (Number.isInteger(val) && val >= 1 && val <= 65535) port = val;
    } else if (arg === '--port' && i + 1 < argv.length) {
      const val = Number(argv[i + 1]);
      if (Number.isInteger(val) && val >= 1 && val <= 65535) port = val;
    }
  }
  return port;
}

function encodeServerFrame(opcode, payload) {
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

function sendWsJson(socket, payload) {
  if (socket.destroyed || !socket.writable) return;
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  socket.write(encodeServerFrame(0x1, buf));
}

const port = parsePortArg(process.argv.slice(2));
const tables = [
  {
    serialnr: 'DGT-MOCK-1982',
    name: 'Board 1 (Mock DGT LiveChess)',
    white: 'Carlsen, M',
    black: 'Nakamura, H',
    fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    whiteClockMs: 300_000,
    blackClockMs: 300_000,
    activeSide: 'w',
    flagFallen: null,
  },
  {
    serialnr: 'DGT-MOCK-1983',
    name: 'Board 2 (Broadcast Demo)',
    white: 'Gukesh, D',
    black: 'Praggnanandhaa, R',
    fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    whiteClockMs: 540_000,
    blackClockMs: 540_000,
    activeSide: 'b',
    flagFallen: null,
  },
];

const clients = new Set();
let feedSeq = 1;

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

server.on('upgrade', (req, socket, head) => {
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
  console.log(`[mock-livechess] WS client connected (total=${clients.size})`);

  let rxBuffer = head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);
  let fragmentOpcode = null;
  let fragmentChunks = [];

  const handleText = (text) => {
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== 'object') return;
    console.log('[mock-livechess] rx:', text);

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
      const requestedSerial = parsed.param?.param?.serialnr ?? parsed.param?.serialnr ?? null;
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
        if (socket.writable) socket.write(encodeServerFrame(0x8, Buffer.alloc(0)));
        socket.destroy();
        return;
      }
      if (opcode === 0x9) {
        if (socket.writable) socket.write(encodeServerFrame(0x0a, payload));
        continue;
      }
      if (opcode === 0x0a) continue;

      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          handleText(payload.toString('utf8'));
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
          handleText(full.toString('utf8'));
        }
      }
    }
  };

  if (rxBuffer.length > 0) drain();

  socket.on('data', (chunk) => {
    rxBuffer = Buffer.concat([rxBuffer, chunk]);
    drain();
  });

  socket.on('close', () => {
    clients.delete(socket);
    console.log(`[mock-livechess] WS client disconnected (total=${clients.size})`);
  });

  socket.on('error', () => {
    clients.delete(socket);
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`[mock-livechess] Listening on ws://127.0.0.1:${port}/api/v1.0`);
  console.log(`[mock-livechess] REST probe on http://127.0.0.1:${port}/api/v1.0/eboards`);
});

const shutdown = () => {
  for (const sock of clients) {
    try {
      sock.destroy();
    } catch {
      // ignore
    }
  }
  clients.clear();
  server.close(() => process.exit(0));
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
