import { describe, expect, it } from 'vitest';
import { HELP_MANUAL_CHAPTERS } from '../helpContent';
import { TRANSLATIONS } from '../i18n';

const MOJIBAKE_PATTERNS = ['â€', 'Ã©', 'Ã¨', 'Ã«', 'Ã¶'];

function extractPlaceholders(value: string): string[] {
  const matches = value.match(/\{[a-zA-Z0-9_]+\}/g);
  return matches ? [...new Set(matches)].sort() : [];
}

describe('i18n TRANSLATIONS parity & encoding hygiene', () => {
  const enEntries = Object.entries(TRANSLATIONS.en) as Array<[string, string]>;
  const nlEntries = Object.entries(TRANSLATIONS.nl) as Array<[string, string]>;
  const enKeys = new Set(enEntries.map(([k]) => k));
  const nlKeys = new Set(nlEntries.map(([k]) => k));

  it('has 100% matching key sets between EN and NL', () => {
    const missingInNl = [...enKeys].filter((k) => !nlKeys.has(k)).sort();
    const missingInEn = [...nlKeys].filter((k) => !enKeys.has(k)).sort();

    expect(missingInNl).toEqual([]);
    expect(missingInEn).toEqual([]);
  });

  it('contains zero empty or whitespace-only translation values', () => {
    const emptyEn = enEntries.filter(([, v]) => typeof v !== 'string' || v.trim().length === 0).map(([k]) => k);
    const emptyNl = nlEntries.filter(([, v]) => typeof v !== 'string' || v.trim().length === 0).map(([k]) => k);

    expect(emptyEn).toEqual([]);
    expect(emptyNl).toEqual([]);
  });

  it('contains zero UTF-8 mojibake sequences in EN or NL', () => {
    const findMojibake = (entries: Array<[string, string]>) =>
      entries
        .filter(([, v]) => MOJIBAKE_PATTERNS.some((pat) => v.includes(pat)))
        .map(([k, v]) => `${k}: ${v}`);

    expect(findMojibake(enEntries)).toEqual([]);
    expect(findMojibake(nlEntries)).toEqual([]);
  });

  it('maintains 100% {placeholder} parity between EN and NL', () => {
    const mismatches: string[] = [];
    for (const [key, enVal] of enEntries) {
      const nlVal = TRANSLATIONS.nl[key as keyof typeof TRANSLATIONS.nl];
      if (typeof nlVal !== 'string') continue;
      const enPh = extractPlaceholders(enVal);
      const nlPh = extractPlaceholders(nlVal);
      if (JSON.stringify(enPh) !== JSON.stringify(nlPh)) {
        mismatches.push(`${key}: EN=${enPh.join(',')} vs NL=${nlPh.join(',')}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('keeps TopBar E-Board pill status labels within compact length budget', () => {
    const pillKeys = [
      'eboardStatusDisconnected',
      'eboardStatusConnecting',
      'eboardStatusReconnecting',
      'eboardStatusSynced',
      'eboardStatusDesync',
      'eboardStatusSetupSync',
      'eboardStatusOpponentMove',
      'eboardStatusPausedExternal',
      'eboardStatusFreeSetup',
      'eboardStatusPieceLifted',
      'eboardStatusPromotionSwap',
      'eboardStatusDetached',
    ] as const;

    for (const key of pillKeys) {
      expect(TRANSLATIONS.en[key].length, `EN ${key} exceeds 20 chars`).toBeLessThanOrEqual(20);
      expect(TRANSLATIONS.nl[key].length, `NL ${key} exceeds 20 chars`).toBeLessThanOrEqual(20);
    }
    expect(TRANSLATIONS.en.eboardTierSimulator.length).toBeLessThanOrEqual(24);
    expect(TRANSLATIONS.nl.eboardTierSimulator.length).toBeLessThanOrEqual(24);
    expect(TRANSLATIONS.en.eboardTierCommunityVerified.length).toBeLessThanOrEqual(24);
    expect(TRANSLATIONS.nl.eboardTierCommunityVerified.length).toBeLessThanOrEqual(24);
  });

  it('verifies HELP_MANUAL_CHAPTERS EN/NL parity and non-empty titles', () => {
    expect(HELP_MANUAL_CHAPTERS.en.length).toBe(HELP_MANUAL_CHAPTERS.nl.length);
    for (let i = 0; i < HELP_MANUAL_CHAPTERS.en.length; i++) {
      const enCh = HELP_MANUAL_CHAPTERS.en[i];
      const nlCh = HELP_MANUAL_CHAPTERS.nl[i];
      expect(nlCh.id).toBe(enCh.id);
      expect(nlCh.group).toBe(enCh.group);
      expect(enCh.title.trim().length).toBeGreaterThan(0);
      expect(nlCh.title.trim().length).toBeGreaterThan(0);
      expect(nlCh.blocks.length).toBe(enCh.blocks.length);
    }
  });
});
