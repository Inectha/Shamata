import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

function walkFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
      walkFiles(full, out);
    } else if (/\.(ts|tsx|css|html)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('Shamata v2.2 — Third-Party License & Clean-Room Hygiene Gate', () => {
  it('documents every direct runtime dependency and its exact SPDX license (including GPL-3.0 chessops)', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')
    ) as { dependencies: Record<string, string> };
    const licensesDoc = fs.readFileSync(
      path.join(REPO_ROOT, 'THIRD_PARTY_LICENSES.md'),
      'utf8'
    );

    for (const depName of Object.keys(pkg.dependencies)) {
      const depPkgPath = path.join(REPO_ROOT, 'node_modules', depName, 'package.json');
      const depPkg = JSON.parse(fs.readFileSync(depPkgPath, 'utf8')) as {
        version: string;
        license?: string;
      };
      expect(
        licensesDoc,
        `Missing dependency ${depName} in THIRD_PARTY_LICENSES.md`
      ).toContain(`\`${depName}\``);
      expect(
        licensesDoc,
        `Missing SPDX license ${depPkg.license} for ${depName}`
      ).toContain(depPkg.license ?? '');

      if (/(GPL|AGPL)/i.test(depPkg.license ?? '')) {
        expect(
          licensesDoc,
          `Copyleft dependency ${depName} must have explicit copyleft notice`
        ).toMatch(/Copyleft/i);
      }
    }
  });

  it('rejects non-MIT chess fonts (Chess Merida / Chess Alpha) and copied Lichess tagger code in src/', () => {
    const files = walkFiles(path.join(REPO_ROOT, 'src'));
    const forbidden = /\b(?:Chess Merida|Chess Alpha|merida\.ttf|alpha\.ttf|puzzletagger)\b/i;

    for (const fp of files) {
      const content = fs.readFileSync(fp, 'utf8');
      expect(content, `Forbidden asset/reference in ${fp}`).not.toMatch(forbidden);
    }
  });

  it('documents clean-room E-Board MIT protocol attributions in THIRD_PARTY_LICENSES.md', () => {
    const licensesDoc = fs.readFileSync(
      path.join(REPO_ROOT, 'THIRD_PARTY_LICENSES.md'),
      'utf8'
    );
    expect(licensesDoc).toContain('EasyLinkSDK');
    expect(licensesDoc).toContain('lichess-dgt-boards-browser');
    expect(licensesDoc).toContain('alstrup/chesslink');
  });

  it('scans src/ and electron/ for zero GPL E-Board markers and zero trademark violations', () => {
    const files = [
      ...walkFiles(path.join(REPO_ROOT, 'src')),
      ...walkFiles(path.join(REPO_ROOT, 'electron')),
    ];
    const gplEboardMarkers = /\b(?:DGTCentaurMods|cer2nut|python-chess|En Croissant)\b/i;
    const trademarkViolations = new RegExp(
      `\\b(?:${['shred' + 'der', 'fri' + 'tz'].join('|')})\\b`,
      'i'
    );

    for (const fp of files) {
      const content = fs.readFileSync(fp, 'utf8');
      expect(content, `Forbidden GPL E-Board marker in ${fp}`).not.toMatch(gplEboardMarkers);
      if (/\.(ts|tsx)$/.test(fp)) {
        expect(content, `Trademark violation in ${fp}`).not.toMatch(trademarkViolations);
      }
    }
  });
});
