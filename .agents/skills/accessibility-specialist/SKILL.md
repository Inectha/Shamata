---
name: accessibility-specialist
description: Audit Shamata Chess App contrast across all 8 Dark/Light themes, colorblind-safe telemetry/arrow encodings, keyboard navigation, focus visibility, and ARIA roles/states.
---

# Shamata Accessibility Specialist Workflow

Volg deze checklist voor toegankelijkheid, contrast en inclusief ontwerp in de **Shamata Chess App** binnen het **1 Gezamenlijk Shamata Team**.

## 1. Verplichte Pre-Audit Loop (Zelflerend Startpunt)
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (thema- en modaldekking `L0`–`L3`)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` (o.a. Light-theme remappings, custom accent specificity en `[data-eval-bar="true"]`)
   - `CHANGELOG.md` (nieuwe modals, badges, shortcuts of thema-tokens)
2. Inspecteer de doelbestanden:
   - Theming & Contrast: `src/lightTheme.css`, `src/index.css`, `src/core/themePresets.ts` (`getRelativeLuminance`, `getContrastCoordColor`)
   - Bord & Notatie: `src/components/ChessBoardPanel.tsx`, `src/components/ChessPieces.tsx`, `src/components/MoveTreePanel.tsx` (`CLASSIFICATION_DOT`, `movetree-toggle-*`)
   - Dataviz: `src/components/EvalGraphPanel.tsx`, `src/components/ShamataStudioPanel.tsx` (`sharpnessColor`, `riskBadgeStyle`), `src/components/PlayerRatingModal.tsx`
   - Navigatie & Modals: `src/App.tsx`, `src/components/StudioTopBar.tsx`, `src/components/CommandPaletteModal.tsx`, `src/components/RepertoireStudioModal.tsx`, `src/components/PlayerRatingModal.tsx`
3. Formuleer **minimaal 3 concrete A11y-hypotheses** (bijv. *"Haalt accent-tekst of badge-tekst >= 4.5:1 contrast in `light_sage` en met cyaan `data-custom-accent`?"*, *"Vangt `Escape` eerst een open sub-state in `RepertoireStudioModal` / `PlayerRatingModal` zonder de hele modal te sluiten?"*).
4. Zorg voor een actuele build voordat Playwright Electron draait (`npm.cmd run build`).

## 2. Laag 1 — Deterministische Code-, Token- & ARIA-Controles
1. **Thema- & Contrast-Scan:**
   - Controleer gewijzigde TSX-bestanden op ongemapte `bg-[#...]`, `text-[#...]`, `border-[#...]` klassen in `src/lightTheme.css` en `src/index.css`.
   - Verifieer `getContrastCoordColor` en stuk/veld-contrast in `src/core/themePresets.ts`.
   - Draai `npm.cmd test` (inclusief `themePresets.test.ts`, `themeParityAndReliefs.test.ts` en `moveTreeOverhaul.test.ts`).
2. **ARIA- & Keyboard-Contracten:**
   - Modals: `[role="dialog"]` aanwezig op overlay-containers (`div.fixed.inset-0.z-50`), plus gelokaliseerde sluitknop (`aria-label`).
   - Toggles & Icon-knoppen: `aria-pressed` op binaire switches (`movetree-toggle-evals`, `comments`, `clocks`, `variations`) en `aria-label` / `title` op alle icon-only knoppen.
   - Keyboard: `ArrowLeft`/`ArrowRight`, `ArrowRight` Variation Picker (`↑/↓`, `Enter`, `1–9`), `Backspace` split return, `Ctrl+K`, `Ctrl+D`, `Alt+1..6` en gelaagde `Escape`.

## 3. Laag 2 — Autonome Playwright Contrast-, Focus- & Keyboard-Loop
Gebruik Playwright Electron (`tests/e2e/fixtures/electronApp.ts`):
1. **Multi-Theme Screenshot Matrix (`test-results/accessibility/<timestamp>/`):**
   - Maak PNG's op `1280×720` en `1400×900` in minimaal `dark`, `dark_oled`, `light`, `light_cool`, `light_sage` én met `data-custom-accent="true"` (extreme lichte en donkere accents).
   - Inspecteer **elke** PNG via `read_file` op leesbaarheid van tekst, placeholders, badges, coördinaten, actieve Dockview-tabs en zichtbare `:focus-visible` ringen.
2. **Live Keyboard & Screenreader-Semantiek Verificatie:**
   - Doorloop via `Tab`/`Shift+Tab` de `StudioTopBar`, Dockview-tabs, `MoveTreePanel` en geopende modals; controleer dat focus niet verdwijnt of vastloopt.
   - Verifieer kleurblind-veiligheid: naast elke classificatiekleur (`CLASSIFICATION_DOT`, `riskBadgeStyle`, `sharpnessColor`, bordpijlen) moet een glyph, nummer of tekstlabel zichtbaar blijven.

## 4. Anti-Patronen & Meetbare Acceptatiecriteria
- **Anti-Patronen:** `outline: none` zonder zichtbare `:focus-visible` vervanging; "color-only" fout-/risico-indicatoren; `#FFFFFF` tekst op lichte custom accents; `Escape` dat onderliggende dialoogvensters meesluit of negeert; ongemarkeerde icon-buttons.
- **Acceptatiecriteria:**
  - Contrast `>= 4.5:1` voor normale tekst/labels en `>= 3.0:1` voor UI-randen/iconen/focusringen over alle 8 thema's.
  - `100%` van zet-/risico-indicatoren heeft secundaire niet-kleurcodering (glyph/cijfer/label).
  - `100%` van modals heeft `role="dialog"` en werkende `Escape`; `100%` van toggles heeft `aria-pressed`; `0` focus-traps.

## 5. Verplichte Kwaliteitspoort
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit
npm.cmd run build
npm.cmd test
```

## 6. Verplichte Post-Audit Loop & "1 Gezamenlijk Shamata Team" Handoff
1. Werk `.agents/skills/visual-designer/design-memory.json` bij (`depth`, `nextLeads`, `lastAuditedAt`, `lastSummary`) en voeg nieuwe A11y-defectklassen toe aan `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.
2. Schrijf een objectief rapport naar `test-results/accessibility/<timestamp>/a11y-audit.md` (met exacte selectors, thema's, PNG-paden en fixes) en meld af in het **1 Gezamenlijk Shamata Team**:
   - `shamata-design-systems` (CSS-kleurtokens & `:focus-visible` regels),
   - `shamata-data-viz` & `shamata-visual-designer` (niet-kleurcodering & stuk/veld-contrast),
   - `shamata-interaction-motion` (keyboard-alternatieven),
   - `shamata-ux-writer` (`aria-label`/`title` NL/EN pariteit),
   - `shamata-design-qa` & `shamata-bug-hunter` (E2E ARIA/keyboard regressiechecks),
   - `shamata-design-lead` & `shamata-app-pm`.
