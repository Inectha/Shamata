import type { HardwareProfile } from '../types/chess';

export type EngineAutotuneMode = 'analysis' | 'lichess_bot';

export interface EngineAutotuneResult {
  threads: number;
  hashMb: number;
  moveOverheadMs: number;
  engineKind: 'cpu-nnue' | 'gpu-neural';
  hardwareLabel: string;
  explanationNl: string;
  explanationEn: string;
}

const STANDARD_HASH_STEPS = [32, 64, 128, 256, 512, 1024, 2048];
const BOT_HASH_STEPS = [32, 64, 128, 256, 512, 1024];

function snapDownToStep(valueMb: number, steps: number[]): number {
  let best = steps[0];
  for (const s of steps) {
    if (s <= valueMb) best = s;
  }
  return best;
}

export function detectEngineAutotuneKind(
  engineName?: string,
  enginePath?: string
): 'cpu-nnue' | 'gpu-neural' {
  const sig = `${engineName || ''} ${enginePath || ''}`.toLowerCase();
  if (/\blc0\b|leela|cuda|directml|opencl|onnx|tensorrt/.test(sig)) {
    return 'gpu-neural';
  }
  return 'cpu-nnue';
}

export async function fetchHardwareProfile(): Promise<HardwareProfile> {
  if (typeof window !== 'undefined' && window.shamata?.getHardwareProfile) {
    try {
      return await window.shamata.getHardwareProfile();
    } catch {
      // Fallback below
    }
  }
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const logicalCores = Math.max(1, nav?.hardwareConcurrency || 4);
  const totalRamMb = Math.max(2048, Math.round((nav?.deviceMemory || 8) * 1024));
  return {
    platform: typeof navigator !== 'undefined' ? navigator.platform || 'unknown' : 'unknown',
    arch: 'unknown',
    cpuModel: 'Browser / Fallback CPU',
    logicalCores,
    totalRamMb,
    freeRamMb: Math.round(totalRamMb * 0.5),
  };
}

export function computeEngineAutotune(params: {
  hardware: HardwareProfile;
  engineName?: string;
  enginePath?: string;
  mode: EngineAutotuneMode;
  concurrentSlots?: number;
}): EngineAutotuneResult {
  const { hardware, engineName, enginePath, mode } = params;
  const slots = Math.max(1, Math.round(params.concurrentSlots || 1));
  const cores = Math.max(1, Math.round(hardware.logicalCores || 1));
  const totalRamMb = Math.max(512, Math.round(hardware.totalRamMb || 4096));
  const freeRamMb = Math.max(256, Math.round(hardware.freeRamMb || totalRamMb * 0.5));
  const engineKind = detectEngineAutotuneKind(engineName, enginePath);
  const ramGb = Math.max(1, Math.round(totalRamMb / 1024));
  const archTag = hardware.arch && hardware.arch !== 'unknown' ? ` · ${hardware.arch}` : '';
  const hardwareLabel = `${cores} threads · ${ramGb} GB RAM${archTag}`;

  if (engineKind === 'gpu-neural') {
    const hashMb = snapDownToStep(Math.min(128, Math.floor(freeRamMb * 0.12)), BOT_HASH_STEPS);
    const moveOverheadMs = cores >= 8 ? 150 : 220;
    return {
      threads: Math.min(2, cores),
      hashMb,
      moveOverheadMs,
      engineKind,
      hardwareLabel,
      explanationNl: `GPU/Neurale engine (${hardwareLabel}): ${Math.min(2, cores)} CPU-threads & ${hashMb} MB hash (GPU doet het zware rekenwerk).`,
      explanationEn: `GPU/Neural engine (${hardwareLabel}): ${Math.min(2, cores)} CPU threads & ${hashMb} MB hash (GPU handles neural evaluation).`,
    };
  }

  // Reserve CPU headroom so Electron UI + OS stay responsive
  const reserveCores = cores >= 16 ? 2 : cores >= 6 ? 2 : cores >= 3 ? 1 : 0;
  const usableCores = Math.max(1, cores - reserveCores);
  // Keep online bot threads conservative when running multiple simultaneous games
  const rawThreads = Math.max(1, Math.floor(usableCores / slots));
  const maxThreads = mode === 'lichess_bot' ? 8 : 32;
  const threads = Math.max(1, Math.min(maxThreads, rawThreads));

  // Hash budget: max 22% of total RAM AND max 45% of currently free RAM, split across slots
  const budgetTotalMb = Math.min(totalRamMb * 0.22, freeRamMb * 0.45) / slots;
  const steps = mode === 'lichess_bot' ? BOT_HASH_STEPS : STANDARD_HASH_STEPS;
  const hashMb = snapDownToStep(Math.max(32, Math.floor(budgetTotalMb)), steps);

  // Move overhead protects against online lag / time-trouble flagging on Lichess
  const moveOverheadMs =
    cores >= 8 && slots <= 2 ? 120 : cores >= 4 && slots <= 2 ? 180 : 250;

  return {
    threads,
    hashMb,
    moveOverheadMs,
    engineKind,
    hardwareLabel,
    explanationNl:
      mode === 'lichess_bot'
        ? `Auto-Tune (${hardwareLabel}, ${slots} gelijktijdig): ${threads}T · ${hashMb} MB · +${moveOverheadMs}ms Move Overhead.`
        : `Auto-Tune (${hardwareLabel}, ${slots} actieve engine${slots > 1 ? 's' : ''}): ${threads} CPU-threads · ${hashMb} MB Hash.`,
    explanationEn:
      mode === 'lichess_bot'
        ? `Auto-Tune (${hardwareLabel}, ${slots} concurrent): ${threads}T · ${hashMb} MB · +${moveOverheadMs}ms Move Overhead.`
        : `Auto-Tune (${hardwareLabel}, ${slots} active engine${slots > 1 ? 's' : ''}): ${threads} CPU threads · ${hashMb} MB Hash.`,
  };
}
