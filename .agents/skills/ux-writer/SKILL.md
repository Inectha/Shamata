---
name: ux-writer
description: Audit and craft bilingual NL/EN microcopy, button labels, error/empty-state messages, i18n.ts key parity, and consistent chess terminology across Shamata Chess App.
---

# UX Writer / Content Designer Workflow

Volg deze stappen voor een tekst-, microcopy- of `i18n`-audit binnen **Top Team: Schaakapp Design**.

## 1. Pre-Audit
1. Lees `.agents/skills/visual-designer/design-memory.json`, `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `CHANGELOG.md`.
2. Inspecteer `src/core/i18n.ts`, `src/core/helpContent.ts` en de gewijzigde TSX-componenten (`isNl ? ... : ...`).

## 2. Microcopy-, Pariteits- & Terminologie-Audit
1. **NL ↔ EN Sleutel- & Tab-Pariteit:** Ontbreken vertalingen in `TRANSLATIONS.nl` / `TRANSLATIONS.en`, `App.tsx` Dockview-tabtitels of modals?
2. **Beknoptheid op `1280×720`:** Passen NL-labels in toolbars, `.dv-tab` headers en smalle knoppen zonder afknippen?
3. **Fout- & Lege Staten:** Bieden foutmeldingen (bijv. ontbrekende engine, corrupte `.pgn`, HTTP 429, `.pb.gz` weights) een duidelijke oorzaak en vervolgstap?
4. **Terminologie & Encoding:** Is schaakjargon consistent en is alle tekst vrij van UTF-8 mojibake?

## 3. Oplevering & Zelfverbetering
- Stem domeintermen af met `shamata-chess-domain-expert` en laat `shamata-design-qa` een live `NL ↔ EN` taalwissel + overflow-check draaien.
- Werk bevindingen en nieuwe schrijfwetten bij in `DESIGN_PLAYBOOK.md` en `design-memory.json`.
