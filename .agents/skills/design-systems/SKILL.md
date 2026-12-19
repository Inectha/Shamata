---
name: design-systems
description: Audit and maintain Shamata's multi-theme design system across all 8 environments in src/lightTheme.css and src/index.css, themePresets.ts, Dockview variables, custom accent overrides, and UI primitives.
---

# Shamata Design Systems Workflow (`design-systems`)

Gebruik deze workflow bij het toevoegen, harmoniseren of auditen van thema-tokens, Tailwind arbitrary hex-utilities, Dockview-variabelen en UI-primitieven in de **Shamata Chess App**.

## 1. Pre-Audit & Token-Inventarisatie
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (met name domein `03-theme-studio-and-8-environments`)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` (met name regels 2, 3, 5 en 8)
   - `src/core/themePresets.ts` (`VALID_UI_THEMES`, `UI_THEMES`, `DEFAULT_CUSTOM_THEME`)
2. Kies het missie-profiel (`token-parity-check`, `theme-matrix-audit` of `system-harmonization`).
3. Inventariseer alle gebruikte Tailwind arbitrary hex-klassen (`bg-[#...]`, `border-[#...]`, `text-[#...]`, `ring-[#...]`, `hover:...`, `placeholder:...`, plus eventuele `/opacity`-suffixes) in de gewijzigde `src/components/*.tsx` bestanden.

## 2. Token-, Theme- & Specificity-Checklist
1. **Light Theme Exacte Mapping (`src/lightTheme.css`):**
   - Verifieer dat elke gebruikte donkere hex-utility een exacte Light-tegenhanger heeft onder `html[data-theme="light"]` en dat geen `/85`, `/90`, `/98` achtergrond-suffixes ongemapt achterblijven als "zwarte eilanden" in `light`, `light_cool` en `light_sage`.
2. **Alle 8 Studio-Omgevingen (`src/index.css`):**
   - Controleer oppervlakte-, paneel-, kaart-, rand- en teksthiërarchie voor `dark`, `dark_cool`, `dark_forest`, `dark_burgundy`, `dark_oled`, `light`, `light_cool` en `light_sage`.
3. **Universele Custom Accent Specificity (`data-custom-accent="true"`):**
   - Handhaaf minimaal selector-specificity `html[data-theme][data-tone][data-custom-accent="true"]` (`(0,3,1)`) zodat custom `--shamata-accent` altijd wint van `[data-theme][data-tone]` (`(0,2,1)`).
   - Gebruik `color-mix(in srgb, var(--shamata-accent) <pct>%, transparent)` voor transparante accentoppervlakken en randen in plaats van hardcoded `#C99A5B`-waarden.
4. **Dockview, Eval-Bar & Native Windows Chrome:**
   - Controleer `--dv-*` variabelen, `.dockview-theme-shamata .dv-groupview`, `.dv-tab.dv-active-tab` en scrollbar-kleuren in `src/index.css`.
   - Waarborg `[data-eval-bar="true"]` contrast-immuniteit in alle Light-thema's.
   - Verifieer kleursynchronisatie met `win:setTitleBarOverlay` (`electron/main.ts` / `src/App.tsx`).
5. **Typografie & Primitieven:**
   - Controleer consequent gebruik van `--font-sans`, `--font-mono` (met `tabular-nums` voor zettenummers/evals/klokken) en `--font-display`.

## 3. Anti-Patterns om te Vermijden
- Ongemapte `/opacity` achtergronden (zoals `bg-[#1B1A18]/98`) toevoegen zonder corresponderende `src/lightTheme.css` en tone-regels.
- `html[data-custom-accent="true"]` gebruiken met lagere specificity dan `html[data-theme][data-tone]`.
- `[data-eval-bar="true"]` of bordvelden mee-inverteren in Light-thema overrides.
- Losse one-off hex-waarden introduceren buiten het bestaande Warm Studio kleurensysteem.

## 4. Meetbare Acceptatiecriteria & Kwaliteitspoort
- **0 ongemapte hex- of `/opacity`-klassen** in gewijzigde componenten tegen `src/lightTheme.css`.
- **8/8 thema's + minimaal 3 custom accents** zonder zwarte eilanden of contrastbreuk op `.dv-tab.dv-active-tab`.
- Verplichte checks na elke CSS/token-wijziging:
  - `.\node_modules\.bin\tsc.cmd --noEmit`
  - `.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit`
  - `.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit`
  - `npm.cmd run build`
  - `npm.cmd test` (inclusief `src/core/__tests__/themePresets.test.ts` en `src/core/__tests__/themeParityAndReliefs.test.ts`)
  - Playwright screenshot-verificatie (`read_file`) via `shamata-visual-designer` / `shamata-design-qa`.
  - **Nooit automatisch naar GitHub pushen of taggen.**

## 5. "1 Gezamenlijk Shamata Team" Handoff & Zelfverbetering
- **Naar `shamata-visual-designer`:** Stem bord-/materiaalcontrasten (`ChessPieces.tsx`, `ThemeStudioModal.tsx`) en PNG-audits af.
- **Naar `shamata-accessibility`:** Laat alle aangepaste tekst-, rand- en focuskleuren toetsen op WCAG-contrast.
- **Naar `shamata-data-viz` & `shamata-product-designer`:** Lever semantische tokens aan voor `EvalGraphPanel.tsx`, `ShamataStudioPanel.tsx` en nieuwe modals.
- **Naar `shamata-design-qa` & `shamata-bug-hunter`:** Geef gewijzigde tokens/selectors door voor `08-movetree-and-broadcasts.spec.ts` / `auditLayoutOverflow()` en `titleBarOverlay` regressiechecks.
- **Naar `shamata-design-lead` & `shamata-app-pm`:** Werk nieuwe tokenregels bij in `DESIGN_PLAYBOOK.md`, update domein `03-theme-studio-and-8-environments` in `design-memory.json` en rapporteer systeem-status.
