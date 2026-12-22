import {
  createInitialFsmContext,
  stepEBoardFsm,
  type EBoardFsmContext,
  type EBoardFsmStepResult,
} from './stateMachine';
import type {
  EBoardAdapterId,
  EBoardDebugLogEntry,
  EBoardFsmState,
  EBoardSnapshot,
} from './types';

export const DEFAULT_DEBUG_RECORDER_CAPACITY = 2000;

const SERIAL_FIELD_PATTERN = /(?:serial|serialnr|serialnumber|tableserial|deviceid)/i;
const WINDOWS_PATH_PATTERN = /[A-Za-z]:\\(?:[^\\/:*?"<>|\r\n]+\\)*[^\\/:*?"<>|\r\n]*/g;
const POSIX_HOME_PATH_PATTERN = /\/(?:Users|home)\/[^\s"'`,;]+/g;
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const SERIAL_INLINE_PATTERN =
  /\b(serial(?:nr|number)?|tableSerial|deviceId)\s*[:=]\s*["']?([A-Za-z0-9_-]{4,})["']?/gi;
const LIVECHESS_TABLE_PATTERN =
  /\b(LiveChess\s+table)\s+([A-Za-z0-9._-]{3,})\b/gi;

export function sanitizeTraceString(input: string): string {
  return input
    .replace(WINDOWS_PATH_PATTERN, '[REDACTED_PATH]')
    .replace(POSIX_HOME_PATH_PATTERN, '[REDACTED_PATH]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(SERIAL_INLINE_PATTERN, '$1=REDACTED_SERIAL')
    .replace(LIVECHESS_TABLE_PATTERN, '$1 REDACTED_SERIAL');
}

function sanitizeTraceValue(key: string, value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (SERIAL_FIELD_PATTERN.test(key)) {
    return 'REDACTED_SERIAL';
  }
  if (typeof value === 'string') {
    return sanitizeTraceString(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeTraceValue(key, item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = sanitizeTraceValue(k, v);
    }
    return out;
  }
  return value;
}

export function sanitizeDebugEntry(entry: EBoardDebugLogEntry): EBoardDebugLogEntry {
  return {
    ...entry,
    message: sanitizeTraceString(entry.message),
    data: entry.data
      ? (sanitizeTraceValue('data', entry.data) as Record<string, unknown>)
      : undefined,
  };
}

export interface TraceReplayStepOutput {
  nextCursor: number;
  entry: EBoardDebugLogEntry | null;
  fsmResult: EBoardFsmStepResult | null;
  done: boolean;
}

export function stepTraceReplay(
  entries: ReadonlyArray<EBoardDebugLogEntry>,
  cursor: number,
  fsmContext: EBoardFsmContext = createInitialFsmContext()
): TraceReplayStepOutput {
  if (cursor < 0 || cursor >= entries.length) {
    return {
      nextCursor: cursor,
      entry: null,
      fsmResult: null,
      done: true,
    };
  }

  const entry = entries[cursor];
  let fsmResult: EBoardFsmStepResult | null = null;
  const data = entry.data;

  if (data && typeof data === 'object') {
    const maybeSnapshot = data.snapshot as EBoardSnapshot | undefined;
    const maybeExpectedFen =
      typeof data.expectedFen === 'string' ? data.expectedFen : fsmContext.expectedFen;
    const parsedTs = Date.parse(entry.timestampIso);
    const tsMs =
      typeof data.timestampMs === 'number'
        ? data.timestampMs
        : Number.isFinite(parsedTs)
          ? parsedTs
          : cursor * 100;

    if (data.eventType === 'CONNECT_READY' && maybeSnapshot) {
      fsmResult = stepEBoardFsm(fsmContext, {
        type: 'CONNECT_READY',
        snapshot: maybeSnapshot,
        expectedFen: maybeExpectedFen,
      });
    } else if (maybeSnapshot && maybeSnapshot.rawBoardMap) {
      fsmResult = stepEBoardFsm(fsmContext, {
        type: 'SNAPSHOT',
        snapshot: maybeSnapshot,
        timestampMs: tsMs,
      });
    } else if (data.eventType === 'TICK') {
      fsmResult = stepEBoardFsm(fsmContext, {
        type: 'TICK',
        timestampMs: tsMs,
      });
    }
  }

  const nextCursor = cursor + 1;
  return {
    nextCursor,
    entry,
    fsmResult,
    done: nextCursor >= entries.length,
  };
}

export class EBoardDebugRecorder {
  private readonly maxEntries: number;
  private entries: EBoardDebugLogEntry[] = [];
  private nextSeq = 1;

  constructor(maxEntries: number = DEFAULT_DEBUG_RECORDER_CAPACITY) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  record(entry: Omit<EBoardDebugLogEntry, 'seq' | 'timestampIso'>): void {
    const item: EBoardDebugLogEntry = {
      seq: this.nextSeq++,
      timestampIso: new Date().toISOString(),
      category: entry.category,
      fsmState: entry.fsmState,
      message: entry.message,
      markedProblem: entry.markedProblem,
      data: entry.data ? { ...entry.data } : undefined,
    };

    if (this.entries.length >= this.maxEntries) {
      this.entries.shift();
    }
    this.entries.push(item);
  }

  markProblemMoment(note: string, fsmState: EBoardFsmState): void {
    this.record({
      category: 'marker',
      fsmState,
      message: note.trim() || 'Problem moment marked by user',
      markedProblem: true,
    });
  }

  getEntries(): ReadonlyArray<EBoardDebugLogEntry> {
    return this.entries;
  }

  clear(): void {
    this.entries = [];
  }

  exportSanitizedJson(meta: {
    appVersion: string;
    adapterId: EBoardAdapterId | null;
  }): string {
    const sanitized = this.entries.map(sanitizeDebugEntry);
    return JSON.stringify(
      {
        schemaVersion: 1,
        appVersion: meta.appVersion,
        adapterId: meta.adapterId,
        exportedAtIso: new Date().toISOString(),
        entryCount: sanitized.length,
        entries: sanitized,
      },
      null,
      2
    );
  }

  static parseTraceReplay(jsonText: string): {
    ok: boolean;
    entries: EBoardDebugLogEntry[];
    error?: string;
  } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { ok: false, entries: [], error: 'Invalid JSON debug trace.' };
    }

    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, entries: [], error: 'Trace root must be a JSON object.' };
    }

    const rawEntries = (parsed as { entries?: unknown }).entries;
    if (!Array.isArray(rawEntries)) {
      return { ok: false, entries: [], error: 'Missing entries array in debug trace.' };
    }

    const entries: EBoardDebugLogEntry[] = [];
    for (let i = 0; i < rawEntries.length; i++) {
      const item = rawEntries[i];
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.message !== 'string' || typeof rec.fsmState !== 'string') continue;

      entries.push({
        seq: typeof rec.seq === 'number' ? rec.seq : i + 1,
        timestampIso:
          typeof rec.timestampIso === 'string'
            ? rec.timestampIso
            : new Date(0).toISOString(),
        category:
          typeof rec.category === 'string'
            ? (rec.category as EBoardDebugLogEntry['category'])
            : 'fsm',
        fsmState: rec.fsmState as EBoardFsmState,
        message: rec.message,
        markedProblem: typeof rec.markedProblem === 'boolean' ? rec.markedProblem : undefined,
        data:
          rec.data && typeof rec.data === 'object'
            ? (rec.data as Record<string, unknown>)
            : undefined,
      });
    }

    return { ok: true, entries };
  }
}
