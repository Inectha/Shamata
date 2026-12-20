import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface E2eHarnessConfig {
  nonce: string;
  headed?: boolean;
  bypassSingleInstanceLock?: boolean;
  skipOnboardingSeed?: boolean;
  lichessBaseUrl?: string;
  updaterApiUrl?: string;
  dialogs?: Record<string, string | string[] | null>;
}

let cachedHarness: E2eHarnessConfig | null | undefined;

function isLoopbackHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')
    );
  } catch {
    return false;
  }
}

/**
 * Two-channel E2E harness gate: active only when SHAMATA_E2E_MODE=1,
 * SHAMATA_E2E_NONCE is set, and --e2e-harness=<tmp-file> points to a matching
 * nonce file inside os.tmpdir(). Never active in normal user sessions.
 */
export function getE2eHarnessConfig(): E2eHarnessConfig | null {
  if (cachedHarness !== undefined) return cachedHarness;

  if (process.env.SHAMATA_E2E_MODE !== '1') {
    cachedHarness = null;
    return null;
  }
  const envNonce = process.env.SHAMATA_E2E_NONCE || '';
  if (!envNonce) {
    cachedHarness = null;
    return null;
  }

  const arg = process.argv.find((a) => a.startsWith('--e2e-harness='));
  if (!arg) {
    cachedHarness = null;
    return null;
  }

  const rawPath = arg.slice('--e2e-harness='.length).replace(/^"+|"+$/g, '').trim();
  if (!rawPath) {
    cachedHarness = null;
    return null;
  }

  try {
    const resolved = path.resolve(rawPath);
    const tmpRoot = path.resolve(os.tmpdir());
    if (!resolved.toLowerCase().startsWith(tmpRoot.toLowerCase())) {
      cachedHarness = null;
      return null;
    }
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      cachedHarness = null;
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(resolved, 'utf-8')) as E2eHarnessConfig;
    if (!parsed || typeof parsed.nonce !== 'string' || parsed.nonce !== envNonce) {
      cachedHarness = null;
      return null;
    }
    cachedHarness = parsed;
    return cachedHarness;
  } catch {
    cachedHarness = null;
    return null;
  }
}

export function isE2eHarnessActive(): boolean {
  return getE2eHarnessConfig() !== null;
}

export function shouldSkipWelcomeModalInE2e(): boolean {
  const cfg = getE2eHarnessConfig();
  return Boolean(cfg && !cfg.skipOnboardingSeed);
}

export function getE2eWindowDisplayMode(): 'normal' | 'inactive' | 'silent' {
  const cfg = getE2eHarnessConfig();
  if (!cfg) return 'normal';
  if (process.env.SHAMATA_E2E_SILENT === '1') return 'silent';
  return 'inactive';
}

export function getE2eLoopbackLichessBaseUrl(): string | null {
  const cfg = getE2eHarnessConfig();
  if (!cfg?.lichessBaseUrl) return null;
  return isLoopbackHttpUrl(cfg.lichessBaseUrl) ? cfg.lichessBaseUrl.replace(/\/+$/, '') : null;
}

export function getE2eLoopbackUpdaterApiUrl(): string | null {
  const cfg = getE2eHarnessConfig();
  if (!cfg?.updaterApiUrl) return null;
  return isLoopbackHttpUrl(cfg.updaterApiUrl) ? cfg.updaterApiUrl : null;
}

export function isE2eLoopbackDownloadAllowed(downloadUrl: string): boolean {
  if (!isE2eHarnessActive()) return false;
  return isLoopbackHttpUrl(downloadUrl);
}
