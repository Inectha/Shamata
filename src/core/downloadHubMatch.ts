import type { DatabaseSourceInfo, EngineConfig, PolyglotBookInfo } from '../types/chess';

export interface HubManifestLike {
  id: string;
  kind: 'pgn' | 'book' | 'engine';
  title: string;
  url?: string;
  filePath?: string;
  versionTag?: string;
}

export function normalizeHubBaseName(raw: string): string {
  return raw.replace(/[^a-z0-9._-]+/gi, '_').slice(0, 60).toLowerCase() || 'item';
}

export function isHubPgnInstalled(params: {
  url: string;
  title: string;
  twicIssue?: number;
  manifest: HubManifestLike[];
  dbSources: DatabaseSourceInfo[];
}): boolean {
  const { url, title, twicIssue, manifest, dbSources } = params;
  if (manifest.some((m) => m.kind === 'pgn' && (m.id === url || m.url === url))) {
    return true;
  }
  const safeBase = normalizeHubBaseName(title);
  if (
    dbSources.some((s) => {
      const fn = (s.fileName ?? '').toLowerCase();
      const nm = (s.name ?? '').toLowerCase();
      if (fn === `${safeBase}.pgn` || nm === safeBase) return true;
      if (twicIssue !== undefined && new RegExp(`twic[_#\\s-]*${twicIssue}\\b`, 'i').test(`${fn} ${nm}`)) {
        return true;
      }
      return false;
    })
  ) {
    return true;
  }
  return false;
}

export function isHubBookInstalled(params: {
  url: string;
  name: string;
  fileName: string;
  manifest: HubManifestLike[];
  polyglotBooks: PolyglotBookInfo[];
}): boolean {
  const { url, name, fileName, manifest, polyglotBooks } = params;
  if (manifest.some((m) => m.kind === 'book' && (m.id === url || m.url === url))) {
    return true;
  }
  const canonicalFile = fileName.toLowerCase();
  const safeBaseFile = `${normalizeHubBaseName(name)}.bin`;
  return polyglotBooks.some((b) => {
    const base = (b.filePath ?? '').split(/[/\\]/).pop()?.toLowerCase() ?? '';
    const nm = (b.name ?? '').toLowerCase();
    return base === canonicalFile || base === safeBaseFile || nm === canonicalFile.replace(/\.bin$/, '');
  });
}

export function isHubEngineInstalled(params: {
  id: string;
  aliases?: string[];
  manifest: HubManifestLike[];
  engines: EngineConfig[];
}): { installed: boolean; versionTag?: string } {
  const { id, aliases = [], manifest, engines } = params;
  const manifestEntry = manifest.find((m) => m.kind === 'engine' && m.id === id);
  if (manifestEntry) {
    return { installed: true, versionTag: manifestEntry.versionTag };
  }
  const safeIdDir = id.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
  const matched = engines.some((e) => {
    const p = (e.path ?? '').toLowerCase().replace(/\\/g, '/');
    if (p.includes(`/.shamata-downloads/engines/${safeIdDir}/`)) return true;
    const base = p.split('/').pop() ?? '';
    return aliases.some((alias) => {
      const a = alias.toLowerCase();
      return base === `${a}.exe` || base.startsWith(`${a}-`) || base.startsWith(`${a}_`);
    });
  });
  return { installed: matched };
}
