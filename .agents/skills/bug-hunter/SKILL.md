---
name: bug-hunter
description: Run autonomous user-level E2E tests, exploratory bug hunts, and objective UI/workflow audits on Shamata Chess App, generating PM-ready reports and regression tests.
---

# Shamata Bug Hunter Workflow

Volg deze workflow wanneer de gebruiker, `shamata-app-pm` of een teamgenoot een E2E-audit, bug-hunt of regressiejacht start op de **Shamata Chess App**. Je werkt altijd binnen **1 Gezamenlijk Shamata Team** (alle 13 `shamata-*` specialisten).

## 1. Verplichte Pre-Hunt Loop (Zelflerend Startpunt)
1. Lees altijd eerst:
   - `.agents/skills/bug-hunter/hunt-memory.json` (dekking & diepte `L0`–`L3` over alle domeinen `01` t/m `09`)
   - `.agents/skills/bug-hunter/HUNT_PLAYBOOK.md` (geleerde faalpatronen #1–#8)
   - `CHANGELOG.md` (recent gewijzigde features)
2. Kies het domein met de laagste diepte (`L0`/`L1`) of een recente feature-wijziging en formuleer **minimaal 3 concrete, diepere jachthypotheses** uit `nextLeads` en `HUNT_PLAYBOOK.md` (geen oppervlakkige happy-path herhaling).
3. Zorg voor een actuele build en snelle statuscheck:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\.agents\skills\project-manager\scripts\pm_status.ps1
   npm.cmd run build
   ```
   Voor een pre-release `full-audit`: bouw eerst `npm.cmd run dist:win` zodat `release/win-unpacked/Shamata.exe` actueel is.

## 2. Laag 1 — Deterministische Regressie & Contracten
Draai de geautomatiseerde baselines voordat de exploratieve hunt start:
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit
npm.cmd test
```
Playwright E2E-profielen (`tests/e2e/specs/01` t/m `08`):
- `smoke`: `npm.cmd run test:e2e:smoke`
- `targeted`: `npx.cmd playwright test tests/e2e/specs/<target>.spec.ts`
- `full-audit` (dev): `npm.cmd run test:e2e`
- `full-audit` (release candidate): `npm.cmd run test:e2e:unpacked`

## 3. Laag 2 — Exploratieve Hunt & UI/Workflow Audit
Voer de hypotheses actief uit via Playwright Electron (`tests/e2e/fixtures/electronApp.ts` + `tests/e2e/mocks/localMockServer.ts`):
1. **Cross-Mode State-Lekkage:** Start Sparring / Drill / Engine Match / Horizon / Broadcast Analysis / Lichess Bot, breek halverwege af óf rond af, wissel van workspace via zowel `StudioTopBar.tsx` als `CommandPaletteModal.tsx`, en verifieer dat `canMove` en live analyse direct werken.
2. **Rapid-Interaction, Cancel & Modal-Traps:** Test dubbelkliks op Start/Analyse/Import/Horizon, directe annulering (`hub:cancel`, DB Stage 2 cancel, Horizon abort) en dubbele `Escape`-listeners (`e.stopPropagation()`).
3. **Windows- & I/O-Edge Cases:** Controleer `app.getPath(...)` fallbacks, drag-and-drop van lege/corrupte `.pgn`, second-instance lock (`electron/main.ts`) en vensterloze child-processen (`electron/updater.ts`).
4. **Objectieve UX-Audit:** Meet click-count van kernflows, draai `auditLayoutOverflow()` op `1280×720` en `1400×900`, controleer `assertNoRuntimeErrors()` en noteer onduidelijke locks of onvertaalde `NL/EN`-tabs (`UX-High` / `UX-Medium` / `UX-Nice`) zonder ze ongevraagd te refactoren.
5. **Verplichte All-Panel & Visuele Tag-Dekking (`full-audit` / pre-release):** Open en inspecteer **ALLE 14 Dockview-panelen** over alle 4 pijlers (`Analysis`, `Prep`, `Arena`, `Live & Bot`) — inclusief achtergrond- en sub-tabs (`Engine Match` naast `Play & Spar`, alle `Lichess Bot Studio` tabs, `Multi-Engine`, `Eval Graph`, `Preparation`, `Database`, `Repertoire`, `Opponent Prep`, `Broadcasts`) — plus de kernmodals. Controleer elk paneel expliciet op off-palette hardcoded kleuren/tags (felle groene/rode/blauwe badges of labels zoals `Contender B` buiten `--sh-status-danger-*` foutmeldingen), afgeknipte focus/turn-ringen (`overflow-hidden`), `auditLayoutOverflow()`, en `NL ↔ EN` pariteit. Sla nooit een paneel over omdat het niet het standaard actieve tabblad is.

## 4. Guardrails bij `hunt-and-fix`
1. Reproduceer de bug eerst met een falende Vitest- of Playwright-test.
2. Pas `electron/main.ts`, `electron/uciManager.ts`, `electron/updater.ts` en `electron/e2eHarness.ts` uitsluitend met minimale diffs aan.
3. Maximaal **2** fix-pogingen, gevolgd door alle 6 kwaliteitspoorten (`tsc --noEmit`, `tsc -p tsconfig.electron.json --noEmit`, `tsc -p tsconfig.e2e.json --noEmit`, `npm.cmd run build`, `npm.cmd test`, `npm.cmd run test:e2e:smoke`).

## 5. Verplichte Post-Hunt Loop, Rapportage & 1-Team Handoff
1. Werk `.agents/skills/bug-hunter/hunt-memory.json` bij (`depth` `L1`→`L2`→`L3`, `lastHuntedAt`, `nextLeads`, `lastSummary`).
2. Vertaal elke nieuwe bug-klasse naar een herbruikbare jachtregel in `.agents/skills/bug-hunter/HUNT_PLAYBOOK.md` + een permanente regressietest (en eventueel een `pm_status.ps1`-guard).
3. Genereer het sessierapport in `test-results/bug-hunter/<timestamp>/`:
   ```powershell
   node tests/e2e/generateReport.mjs
   ```
   Vul `report.md` aan met geteste hypotheses, `P0`/`P1`/`P2`-bugs, reproduceerpaden en **Go/No-Go advies**.
4. **1 Gezamenlijk Shamata Team handoff:**
   - Lever `report.md` + `summary.json` en functioneel Go/No-Go aan `shamata-app-pm`.
   - Deel `UX-High`/`UX-Medium` frictie en layout-overflow met `shamata-ux-researcher`, `shamata-product-designer`, `shamata-design-lead` en `shamata-design-qa`.
   - Vraag schaakinhoudelijke PGN-edge cases terug aan `shamata-chess-domain-expert` en taalbugs aan `shamata-ux-writer`.
