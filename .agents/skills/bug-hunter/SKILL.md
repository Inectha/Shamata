---
name: bug-hunter
description: Run autonomous user-level E2E tests, exploratory bug hunts, and objective UI/workflow audits on Shamata Chess App, generating PM-ready reports and regression tests.
---

# Shamata Bug Hunter Workflow

Volg deze stappen wanneer de gebruiker of `shamata-app-pm` een test-, audit- of bug-hunt missie start.

## 1. Verplichte Pre-Hunt Loop (Zelflerend Startpunt)
1. Lees altijd eerst:
   - `.agents/skills/bug-hunter/hunt-memory.json` (dekking & diepte `L0`–`L3` per domein)
   - `.agents/skills/bug-hunter/HUNT_PLAYBOOK.md` (geleerde faalpatronen)
   - `CHANGELOG.md` (recent gewijzigde features)
2. Kies het domein met de laagste diepte (`L0`/`L1`) of recente wijziging en formuleer **minimaal 3 nieuwe, diepere jachthypotheses** uit `nextLeads` en `HUNT_PLAYBOOK.md` (geen herhaling van oppervlakkige klikpaden).
3. Build indien nodig (`npm.cmd run build` of `npm.cmd run dist:win`) en draai `pm_status.ps1`.

## 2. Laag 1 — Deterministische Regressie & Contracten
- **Mode-Matrix & Unit:** `npm.cmd test` (inclusief `studioModeMatrix.test.ts`).
- **Playwright E2E:**
  - `smoke`: `npm.cmd run test:e2e:smoke`
  - `full-audit` (dev): `npm.cmd run test:e2e`
  - `full-audit` (release): `npm.cmd run test:e2e:unpacked`

## 3. Laag 2 — Exploratieve Hunt & UI/Workflow Audit
Voer de geformuleerde hypotheses uit en controleer actief:
- **State-lekkage:** Start Sparring/Drill/Horizon/Bot, breek halverwege af of rond af, wissel van workspace via `StudioTopBar` én `CommandPaletteModal`, en verifieer dat het bord direct variaties accepteert (`canMove`).
- **Rapid-interaction & Cancel:** Dubbelklikken op Start/Analyse/Import/Horizon en direct annuleren.
- **UX-Checklist:** Meet click-count van kernflows, controleer `auditLayoutOverflow()` op `1280×720` en `1400×900`, en noteer onduidelijke locks of onvertaalde `NL/EN`-strings als `UX-High`/`UX-Medium`/`UX-Nice`.

## 4. Verplichte Post-Hunt Loop & Rapportage voor `shamata-app-pm`
1. Werk `.agents/skills/bug-hunter/hunt-memory.json` bij met bereikte diepteniveaus (`L1`→`L2`→`L3`), nieuwe `nextLeads` en `lastSummary`.
2. Voeg bij elke nieuwe bug-klasse een herbruikbare jachtregel toe aan `.agents/skills/bug-hunter/HUNT_PLAYBOOK.md` + een permanente regressietest.
3. Genereer het sessierapport in `test-results/bug-hunter/<timestamp>/`:
```powershell
node tests/e2e/generateReport.mjs
```
Vul `report.md` aan met geteste hypotheses, exploratieve bugs (`P0`/`P1`/`P2`), UX-stroomlijnvoorstellen en een helder **Go/No-Go advies** voor de Project Manager.
