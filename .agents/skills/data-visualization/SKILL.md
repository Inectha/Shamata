---
name: data-visualization
description: Design and audit Shamata chess data visualizations including eval bars, EvalGraphPanel curves, ObjWDL/HumanWDL bars, Sharpness/Risk badges, Multi-PV engine tables, Horizon trees, and Elo/LOS meters.
---

# Shamata Data Visualization Workflow

Volg deze workflow wanneer de gebruiker, `shamata-design-lead` of `shamata-app-pm` een datavisualisatie, evaluatiebalk, WDL/Sharpness-paneel, Multi-PV-tabel, Horizon-dossier of rating/match-grafiek ontwerpt of audit in de **Shamata Chess App**.

## 1. Verplichte Pre-Audit Loop (Zelflerend Startpunt)
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (let vooral op `05-studio-analysis-panels`, `07-sparring-match-and-bot-panels` en `08-pdf-export-and-print`)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` (o.a. Light-theme remapping en `[data-eval-bar="true"]` immuniteit)
   - `CHANGELOG.md` (recente wijzigingen aan analyse-, rating- of match-componenten)
2. Inspecteer de relevante bronbestanden:
   - `src/components/ChessBoardPanel.tsx` (`[data-eval-bar="true"]`)
   - `src/components/EvalGraphPanel.tsx` (`evalToWhiteBarPercent`, `formatEval`, SVG-curve & tooltips)
   - `src/components/ShamataStudioPanel.tsx` (`formatWdlPct`, `sharpnessColor`, `riskBadgeStyle`, `ObjWDL` vs `HumanWDL`, `depth_jump`, `opp_gap`)
   - `src/components/ShamataStoryPanel.tsx` & `src/core/shamataStory.ts`
   - `src/components/MultiEnginePanel.tsx` (`computeEngineDisagreement`)
   - `src/components/HorizonMinimaxModal.tsx` & `src/core/horizonExplorer.ts`
   - `src/components/EngineMatchPanel.tsx`, `src/core/engineMatch.ts`, `src/components/PlayerRatingModal.tsx` & `src/core/eloRating.ts`
   - `src/core/gmMetrics.ts` & `src/core/positionTelemetry.ts`
3. Formuleer **minimaal 3 concrete, toetsbare dataviz-hypotheses** (bijv. *"Verliest `riskBadgeStyle` leesbaar contrast in `light_sage`?"* of *"Clipt de tooltip van `EvalGraphPanel` bij zet 1 of de laatste zet op `1280×720`?"*).
4. Zorg voor een actuele build voordat Playwright Electron start (`npm.cmd run build`).

## 2. Laag 1 — Deterministische Code-, Token- & Wiskunde-Controles
1. **Schaal-, Eenheids- & Sentinel-Audit:**
   - Verifieer `formatEval` en `evalToWhiteBarPercent` in `src/core/gmMetrics.ts` voor `0.00`, extreme CP (`±1500`), en mate-sentinels (`|cp| >= 28000` → `+M1`/`-M1`).
   - Controleer of `formatWdlPct` in `src/components/ShamataStudioPanel.tsx` altijd optelt tot `100.0%` en `tabular-nums` / `font-mono` gebruikt op alle getallen (`cp`, `k n/s`, `ms`, `%`, `ΔElo`, `LOS`).
2. **Light Theme & Custom Accent Token-Check:**
   - Scan alle dataviz-componenten op nieuwe `bg-[#...]`, `border-[#...]`, `text-[#...]` of inline SVG `fill`/`stroke` hex-kleuren en controleer dekking in `src/lightTheme.css` en `src/index.css`.
3. **Unit- & Contracttests:**
   - Draai `npm.cmd test` en controleer relevante suites (`src/core/__tests__/shamata.test.ts`, `src/core/__tests__/moveTreeOverhaul.test.ts`, `src/core/__tests__/themePresets.test.ts`).

## 3. Laag 2 — Autonome Screenshot-, Overflow- & Edge-Case Loop
Voer visuele verificatie uit met Playwright Electron (`tests/e2e/fixtures/electronApp.ts`):
1. **Capture Matrix (`test-results/data-viz/<timestamp>/`):**
   - `1280×720` en `1400×900` in minimaal `dark`, `dark_oled`, `light`, `light_cool`, `light_sage` en `data-custom-accent="true"`.
   - Testtoestanden:
     - **Evaluatie & EvalGraph:** Gelijkspel (`0.00`), matstelling (`+M1`), partij met `blunder`/`mistake`/`inaccuracy`/`brilliant` keerpunten, en hover op zowel `idx === 0` als `idx === N-1`.
     - **Shamata Studio:** Open `ShamataStudioPanel` met zichtbare `Sharpness`, `ObjWDL` vs `HumanWDL` en `Top-3 Candidates` (`riskBadgeStyle`, `depth_jump`, `opp_gap`).
     - **Multi-Engine / Match / Rating:** `MultiEnginePanel` met 3 actieve engines, `EngineMatchPanel` met `ΔElo` + `LOS %`, `PlayerRatingModal` met lege historie (`history.length === 0`) én gevulde reeks.
2. **Inspect (`read_file` op elke PNG):**
   - Beoordeel contrast, uitlijning, leesbare eenheden, tooltip-clipping, labeloverlap en niet-kleurgebonden markeringen (`!!`, `?!`, `?`, `??`, tekstlabels).
   - Draai `auditLayoutOverflow()` en eis `0` issues (`scrollWidth <= clientWidth + 2`).
3. **Audit -> Fix/Propose -> Re-verify:**
   - In `audit-only`: lever concrete specs (`VD/DV-High`, `Medium`, `Polish`) met bestand + regel/selector + PNG-pad.
   - In `audit-and-polish`: pas TSX/CSS gericht aan, bouw opnieuw, maak nieuwe PNG's op exact dezelfde states/thema's en inspecteer opnieuw via `read_file`.

## 4. Anti-Patronen & Meetbare Acceptatiecriteria
- **Anti-Patronen:** Color-only risicobadges; SVG-teksten zonder Light-theme contrast; verspringende eval-kolommen zonder `tabular-nums`; horizontale overflow bij 3 actieve engines; ontbrekende nul-lijn (`50%`) of ontbrekende lege-staat weergave.
- **Acceptatiecriteria:**
  - `100%` `font-mono tabular-nums` op numerieke telemetrie.
  - `[data-eval-bar="true"]` behoudt zwart/wit polariteit in alle 8 thema's.
  - `0` horizontale overflow (`<= 2px`) en `0` afgeknipte tooltips op `1280×720` en `1400×900`.
  - Klik op keerpunt in `EvalGraphPanel` synchroniseert exact `MoveTreePanel` + bord.

## 5. Verplichte Kwaliteitspoort
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit
npm.cmd run build
npm.cmd test
```

## 6. Verplichte Post-Audit Loop & "1 Gezamenlijk Shamata Team" Handoff
1. Werk `.agents/skills/visual-designer/design-memory.json` (`05-studio-analysis-panels` / `07-sparring-match-and-bot-panels`) bij met `depth`, `nextLeads`, `lastAuditedAt` en `lastSummary`.
2. Distilleer nieuwe dataviz-defectklassen naar `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.
3. Schrijf het rapport in `test-results/data-viz/<timestamp>/audit.md` (met PNG-paden) en voer directe team-handoffs uit naar:
   - `shamata-chess-domain-expert` (schaakinhoudelijke schalen/drempels),
   - `shamata-accessibility` (kleurblindheid & WCAG contrast),
   - `shamata-design-systems` (nieuwe Light/Dark CSS-tokens),
   - `shamata-design-qa` & `shamata-bug-hunter` (E2E/overflow-regressiechecks),
   - `shamata-design-lead` & `shamata-app-pm` (Go/No-Go samenvatting).
