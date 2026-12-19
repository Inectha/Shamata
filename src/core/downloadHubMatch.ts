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

export type HubBookCategoryFilter = 'all' | 'gm-theory' | 'tournament' | 'club' | 'variety';
export type HubEngineStyleFilter = 'all' | 'nnue' | 'gpu-neural' | 'classical';
export type HubEngineCpuFilter = 'all' | 'avx2' | 'x86-64' | 'gpu';

export function validateCustomGithubRepo(
  raw: string
): { ok: true; repo: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'GitHub repository cannot be empty (expected owner/repo).' };
  }
  const cleaned = trimmed
    .replace(/^https?:\/\/(?:www\.)?github\.com\//i, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '');

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Invalid GitHub repository format. Use owner/repo (e.g. official-stockfish/Stockfish).',
    };
  }
  const [owner, repo] = cleaned.split('/');
  if (
    !owner ||
    !repo ||
    owner === '.' ||
    repo === '.' ||
    owner === '..' ||
    repo === '..' ||
    owner.includes('..') ||
    repo.includes('..')
  ) {
    return {
      ok: false,
      error: 'Invalid GitHub repository path segments.',
    };
  }
  return { ok: true, repo: `${owner}/${repo}` };
}

export function validateCustomPgnUrl(
  raw: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter a PGN or ZIP URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL. Enter a valid http:// or https:// URL.' };
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
  }
  return { ok: true, url: parsed.toString() };
}

export function deriveCustomPgnTitleFromUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./i, '') || 'custom';
    const rawSeg = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() || '')
      .replace(/\.(?:pgn|zip)$/i, '')
      .trim();
    const queryHint = parsed.search
      ? `_${parsed.search.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 16)}`
      : '';
    const stem = rawSeg || 'archive';
    return `${host}_${stem}${queryHint}`.replace(/^_+|_+$/g, '') || 'custom_pgn';
  } catch {
    return 'custom_pgn';
  }
}

export function filterHubBooks<
  T extends {
    name: string;
    description: string;
    fileName: string;
    category: 'gm-theory' | 'tournament' | 'club' | 'variety';
  },
>(
  books: T[],
  options: { query?: string; category?: HubBookCategoryFilter }
): T[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const category = options.category ?? 'all';
  return books.filter((bk) => {
    if (category !== 'all' && bk.category !== category) return false;
    if (q && !`${bk.name} ${bk.description} ${bk.category} ${bk.fileName}`.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
}

export function filterHubEngines<
  T extends {
    name: string;
    description: string;
    repo: string;
    assetKeyword?: string;
    cpuHint?: string;
    style?: 'nnue' | 'gpu-neural' | 'classical';
    cpuArch?: 'avx2' | 'x86-64' | 'gpu';
    requiresWeights?: boolean;
  },
>(
  engines: T[],
  options: { query?: string; style?: HubEngineStyleFilter; cpu?: HubEngineCpuFilter }
): T[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const style = options.style ?? 'all';
  const cpu = options.cpu ?? 'all';

  return engines.filter((eng) => {
    if (style !== 'all') {
      const resolvedStyle =
        eng.style ??
        (eng.requiresWeights || /\b(lc0|leela|gpu|neural)\b/i.test(`${eng.name} ${eng.description} ${eng.cpuHint ?? ''}`)
          ? 'gpu-neural'
          : /\bnnue\b/i.test(`${eng.name} ${eng.description}`)
            ? 'nnue'
            : 'classical');
      if (resolvedStyle !== style) return false;
    }

    if (cpu !== 'all') {
      const hintLower = `${eng.cpuArch ?? ''} ${eng.cpuHint ?? ''} ${eng.assetKeyword ?? ''}`.toLowerCase();
      if (cpu === 'avx2') {
        if (eng.cpuArch !== 'avx2' && !hintLower.includes('avx2')) return false;
      } else if (cpu === 'x86-64') {
        if (
          eng.cpuArch !== 'x86-64' &&
          !hintLower.includes('x86-64') &&
          !hintLower.includes('x86_64')
        ) {
          return false;
        }
      } else if (cpu === 'gpu') {
        if (eng.cpuArch !== 'gpu' && !hintLower.includes('gpu')) return false;
      }
    }

    if (
      q &&
      !`${eng.name} ${eng.description} ${eng.repo} ${eng.cpuHint ?? ''} ${eng.style ?? ''}`
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }

    return true;
  });
}
