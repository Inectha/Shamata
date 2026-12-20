---
name: design-qa
description: Execute final Design QA verification on Shamata Chess App across 1280x720 and 1400x900 viewports, Dark/Light/Custom Accent themes, auditLayoutOverflow(), PNG screenshot inspection, and tsc/build/test gates.
---

# Design QA Workflow

Volg dit draaiboek om elke visuele, CSS- of UX-wijziging objectief af te tekenen als eindpoort van **1 Gezamenlijk Shamata Team** (alle 13 `shamata-*` specialisten).

## 1. Verplichte Pre-Audit Loop (Zelflerend Startpunt)
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (visuele dekking `L0`–`L3` per domein)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` (bewezen CSS-, Light-theme- en layout-valkuilen)
   - `.agents/skills/bug-hunter/HUNT_PLAYBOOK.md` (state-lekkage en runtime-patronen)
   - `CHANGELOG.md` (recent gewijzigde schermen en modals)
2. Bepaal het missie-profiel (`pr-visual-gate`, `multi-theme-matrix-qa`, `pre-release-design-gate`) en lijst de getroffen componenten, thema's en modals.

## 2. Laag 1 — Verplichte Kwaliteitspoort (Typechecks, Build & Unit Tests)
Draai eerst alle deterministische gates:
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit
npm.cmd run build
npm.cmd test
```
Verifieer expliciet dat `themePresets.test.ts`, `themeParityAndReliefs.test.ts` en `moveTreeOverhaul.test.ts` slagen voordat Playwright start.

## 3. Laag 2 — Playwright Screenshots, Overflow-Audit & Echte PNG-Inspectie
Gebruik `launchShamata` uit `tests/e2e/fixtures/electronApp.ts`:
1. **Viewport-matrix:** Draai `1280×720` (minimum desktop) en `1400×900` (studio-referentie).
2. **Thema-matrix:** Test minimaal **Dark** (`dark` + doelvarianten `dark_cool`/`dark_forest`/`dark_burgundy`/`dark_oled`) en **Light** (`light`, `light_cool`, `light_sage`) plus `data-custom-accent="true"`.
3. **Automatische Guards:**
   - `auditLayoutOverflow()` === `[]` (controleer knoppen, `.dv-tab`, `[role="tab"]`, toolbars)
   - `[data-testid="move-tree-scroll"]` horizontale overflow (`scrollWidth - clientWidth <= 2`)
   - `assertNoRuntimeErrors()` === 0 `consoleErrors` / `pageErrors`
   - Gerichte Playwright suites: `npm.cmd run test:e2e:smoke` en waar relevant `npx.cmd playwright test tests/e2e/specs/06-workspace-and-concept-audit.spec.ts tests/e2e/specs/08-movetree-and-broadcasts.spec.ts`.
4. **Echte PNG-Inspectie (`read_file`):**
   - Sla PNG's op in `test-results/visual-designer/<timestamp>/`.
   - Open **elke** PNG direct met `read_file` en toets op:
     - **All-Panel Dekking:** Bij `pre-release-design-gate` en `multi-theme-matrix-qa` moeten **alle 14 Dockview-panelen** over alle 4 pillars (inclusief achtergrond-tabs zoals `Engine Match` en alle `Lichess Bot Studio` sub-tabs) én kernmodals minstens één keer actief geopend en visueel gecontroleerd zijn.
     - Off-palette hardcoded groene/rode/blauwe tags of tekstkleuren (alles wat geen echte `--sh-status-danger-*` foutmelding is moet via `--sh-bg-elevated`/`--sh-border-strong`/`--sh-accent-text` meebewegen met alle 8 thema's)
     - Clipping / ontbrekende `min-w-0` / `truncate` in kaarten en Dockview-tabs, en afgeknipte `ring-2` indicatoren in `overflow-hidden` containers
     - Donkere eilanden in Light Theme (ongemapte `/opacity` utilities vs. `src/lightTheme.css`)
     - Bordtextuur-continuïteit, Staunton-stukcontrast en `[data-eval-bar="true"]` leesbaarheid
     - `MoveTreePanel.tsx` rust (0 ruwe `[%eval]`/`[%clk]`/`[%cal]` tags) en `titleBarOverlay` kleurmatch
5. **Interactie-Sanity:** Controleer live `NL ↔ EN` taalwissel (`src/core/i18n.ts`), `Escape`-sluiting in modals en werkende bordzetten.

## 4. Rapportage, 1-Team Handoff & Zelfverbetering
1. Stel een objectief **Design QA Rapport** op met PASS/FAIL per criterium (`1280×720`, `1400×900`, Dark/Light/Custom Accent, `auditLayoutOverflow()`, `tsc`/`build`/`test`, PNG-paden) en defectlijst (`Design-P0`/`P1`/`P2`).
2. **1 Gezamenlijk Shamata Team handoff:**
   - Rapporteer **PASS / FAIL** aan `shamata-design-lead` en `shamata-app-pm`.
   - Stuur visuele/token-defecten terug naar `shamata-visual-designer` en `shamata-design-systems` (en dataviz/copy-issues naar `shamata-data-viz` / `shamata-ux-writer`).
   - Draag runtime-fouten, state-lekkage of functionele bugs direct over aan `shamata-bug-hunter`.
3. Werk `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `design-memory.json` bij met nieuw gevangen defectklassen.
