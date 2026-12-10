import { parentPort, workerData } from 'worker_threads';
import { writeShdbV3File } from './binaryDbCodec';
import { indexPgnFileStreaming } from './pgnFastIndexer';

interface WorkerPayload {
  filePath: string;
  sourceId: string;
  sourceName: string;
  outputCachePath: string;
}

let canceled = false;

parentPort?.on('message', (msg: { type?: string }) => {
  if (msg?.type === 'cancel') {
    canceled = true;
  }
});

async function run(): Promise<void> {
  const payload = workerData as WorkerPayload;
  try {
    const res = await indexPgnFileStreaming({
      filePath: payload.filePath,
      sourceId: payload.sourceId,
      sourceName: payload.sourceName,
      isCanceled: () => canceled,
      onProgress: (prog) => {
        parentPort?.postMessage({
          type: 'progress',
          phase: 'indexing',
          sourceId: payload.sourceId,
          sourceName: payload.sourceName,
          gamesParsed: prog.gamesParsed,
          percent: Math.round(prog.percent * 0.9),
          gamesPerSec: prog.gamesPerSec,
        });
      },
    });

    if (res.canceled || canceled) {
      parentPort?.postMessage({ type: 'canceled' });
      return;
    }

    parentPort?.postMessage({
      type: 'progress',
      phase: 'saving',
      sourceId: payload.sourceId,
      sourceName: payload.sourceName,
      gamesParsed: res.games.length,
      percent: 94,
      gamesPerSec: 0,
    });

    writeShdbV3File(payload.outputCachePath, res.games);

    parentPort?.postMessage({
      type: 'done',
      sourceId: payload.sourceId,
      sourceName: payload.sourceName,
      gamesCount: res.games.length,
      durationMs: res.durationMs,
      outputCachePath: payload.outputCachePath,
    });
  } catch (err) {
    parentPort?.postMessage({
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

void run();
