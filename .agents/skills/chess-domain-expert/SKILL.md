---
name: chess-domain-expert
description: Validate Shamata Chess App features from an IM/GM perspective, checking GM MoveTree notation, NAG semantics, opening thresholds (ply <= 6), PGN round-trip fidelity, WDL/Sharpness telemetry, and sparring Elo logic.
---

# Chess Domain Expert (IM/GM) Workflow

Volg deze workflow wanneer de gebruiker, `shamata-design-lead`, `shamata-app-pm` of een schaakinhoudelijke taak een IM/GM-validatie start op de **Shamata Chess App**. Je opereert altijd als onderdeel van **1 Gezamenlijk Shamata Team** (alle 13 `shamata-*` specialisten).

## 1. Verplichte Pre-Audit Loop (Zelflerend Startpunt)
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (dekking & diepte `L0`–`L3`)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` (vastgelegde schaak-UI en MoveTree-wetten)
   - `.agents/skills/bug-hunter/HUNT_PLAYBOOK.md` (bekende state- en PGN-regressies)
   - `CHANGELOG.md` (recent gewijzigde schaakfeatures)
2. Formuleer **minimaal 3 concrete schaakinhoudelijke hypotheses** (bijv. valse `?!` bij `ply <= 6`, ontbrekende `1...` hernummering na diepe zijvariant, of onjuiste DTZ-inversie in `tablebase.ts`).
3. Inspecteer de doelbestanden:
   - Notatie & PGN: `src/core/gameTree.ts`, `src/components/MoveTreePanel.tsx`, `src/core/pdfExport.ts`
   - Analyse & Telemetrie: `src/core/broadcastAnalysis.ts`, `src/core/gmMetrics.ts`, `src/core/positionTelemetry.ts`, `src/core/shamataStory.ts`, `src/components/ShamataStudioPanel.tsx`, `src/components/ShamataStoryPanel.tsx`, `src/components/BroadcastAnalysisModal.tsx`
   - Sparring, Horizon & Repertoire: `src/core/eloRating.ts`, `src/core/shamataProfiles.ts`, `src/core/horizonExplorer.ts`, `src/core/repertoireSrs.ts`, `src/core/tablebase.ts`, `electron/polyglotBook.ts`

## 2. Laag 1 — Deterministische Schaakcontracten & Unit-Tests
Draai de bestaande domein-tests en inspecteer eventuele gaten:
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
npm.cmd test
```
Focus op: `src/core/__tests__/gameTreeHistory.test.ts`, `moveTreeOverhaul.test.ts`, `broadcastAnalysis.test.ts`, `repertoireSprint2.test.ts`, `shamata.test.ts`, `liveBroadcasts.test.ts`, `humanThinkTime.test.ts`.

## 3. Laag 2 — IM/GM Domain Audit Checklist
1. **GM Scoresheet & 100% PGN Round-Trip:**
   - Klopt de 2-koloms uitlijning en zwartzet-prefix (`1... c5`) na zijvarianten en commentaar?
   - Worden NAG's (`$1..$19`) semantisch juist weergegeven en blijft de hiërarchie (`promoteVariation` / `promoteVariationToMainline`) intact?
   - Scrubt `formatDisplayComment` 100% van `[%eval ...]`, `[%clk ...]`, `[%cal ...]` uit UI en `pdfExport.ts`, terwijl `exportTreeToPgn` / clipboard-kopie 100% bewaart?
2. **Openingstheorie, WDL, Sharpness & Mate-Sentinels:**
   - Geeft `broadcastAnalysis.ts` / `classifyGameEvaluations` **0** valse `?!` onnauwkeurigheden voor `ply <= 6`?
   - Kloppen `+M1`/`-M1` tekens (`normalizeMateScore`, `formatEval`), `ObjWDL vs. HumanWDL`, `Sharpness`, `DepthJump`, `OppGap` en `ACPL/Accuracy` vanuit wit- én zwartperspectief?
3. **Sparring Elo, Boeken, Tablebase & Repertoire:**
   - Respecteert `eloRating.ts` `MIN_RATED_PLIES = 8`, K-factor, `computeAdaptiveTargetElo` en `detectBlunderCoachDrop`?
   - Ondersteunen `RepertoireStudioModal.tsx` (`repertoireSrs.ts`) en `HorizonMinimaxModal.tsx` (`horizonExplorer.ts`) echte GM-prep (transpositiesleutels, Novelty Scanner, forced/interesting/forbidden takken)?
   - Past `tablebase.ts` bij `<= 7` stukken correcte `invertTablebaseCategory` toe?
4. **Edge Cases:** Test minimaal onderpromotie (`=N`, `=B`), en-passant, rokade na koningszet (ongeldig!), mat in 1 en 4+ geneste zijvarianten.

## 4. Verplichte Post-Audit Loop & 1-Team Handoff
1. Lever een schaakinhoudelijk rapport met exacte zet-/PGN-voorbeelden, beoordeelde drempels en concrete aanpassingsvoorstellen.
2. **1 Gezamenlijk Shamata Team handoff:**
   - Deel visuele/dataviz-hiërarchie met `shamata-visual-designer` en `shamata-data-viz`.
   - Stem NL/EN schaaktermen af met `shamata-ux-writer` (`src/core/i18n.ts`, `src/core/helpContent.ts`).
   - Draag reproduceerbare edge-case PGN's over aan `shamata-bug-hunter` en `shamata-design-qa` (voor `08-movetree-and-broadcasts.spec.ts` en Vitest).
   - Meld inhoudelijke Go/No-Go bevindingen aan `shamata-design-lead` en `shamata-app-pm`.
3. Werk `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` en `design-memory.json` (en bij functionele defectklassen `.agents/skills/bug-hunter/HUNT_PLAYBOOK.md`) bij.
