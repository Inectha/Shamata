# Shamata Chess App — Workspace Rules & Release Charter

Dit project ontwikkelt de **Shamata Chess App** (Electron + React + TypeScript + Vite), de desktop-werkbank die **Shamata-NNUE** (`resources/engines/shamata.exe` + `resources/engines/nets/*.nnue`) bundelt met menselijke `SHAMATA_JSON`-analyse, databasebeheer, openingsboeken en automatische updates.

## 1. Release- & Kwaliteitsprincipes
- **Geen stille engine-regressies:** Elke release moet een geldige `resources/engines/shamata.exe` bevatten én het actuele niet-bootstrap `.nnue`-netwerk in `resources/engines/nets/`.
- **Auto-update contract:** Releases publiceren **zowel** de NSIS-installer (`Shamata-Setup-<ver>-win-x64.exe`, voor Windows `.pgn`-bestandsassociatie en stille updates) **als** de portable ZIP (`Shamata-<ver>-win-x64.zip`).
- **Windows `.pgn` UX:** Single-instance lock, CLI `.pgn`-openen (`second-instance` + `consumePendingPgn`), drag-and-drop op het hoofdvenster en de knop voor Windows Standaard-apps blijven behouden.
- **Nooit ongevraagd naar GitHub pushen:** Lokale release-kandidaten worden eerst volledig geverifieerd voordat er een tag of push plaatsvindt.

## 2. Verplichte Kwaliteitspoort
Voer na elke codewijziging uit:
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
npm.cmd run build
npm.cmd test
```
Voor een lokale release-kandidaat:
```powershell
npm.cmd run dist:win
```

## 3. Project Manager (`shamata-app-pm`)
- Voor statusoverzichten, release-checklists, engine-sync audit, auto-updater/PGN kwaliteitspoorten en roadmap-prioritering gebruik je de **Project Manager**:
  - Skill: `.agents/skills/project-manager/SKILL.md`
  - Status-script: `.agents/skills/project-manager/scripts/pm_status.ps1`
  - Agent: `shamata-app-pm` (`.agents/agents/shamata-app-pm.md`)

## 4. Top Team: Schaakapp Design (Autonome Design- & UX-Workflow)
- **Aangestelde Specialisten (`.agents/agents/`):** `shamata-design-lead`, `shamata-product-designer`, `shamata-design-systems`, `shamata-interaction-motion`, `shamata-data-viz`, `shamata-ux-researcher`, `shamata-ux-writer`, `shamata-accessibility`, `shamata-chess-domain-expert`, `shamata-design-qa` + `shamata-visual-designer`.
- **Automatische Routing (Trigger Matrix):** Raadpleeg `.agents/skills/schaakapp-design-team/SKILL.md` automatisch bij elke wijziging aan UI/modals/workspaces, bord/texturen/stuksets, MoveTree/notatie, thema's/CSS (`lightTheme.css` / `index.css`), datavisualisaties, audio/bord-interacties of `NL/EN`-microcopy (`i18n.ts`).
- **Pre-Release Design QA & Zelfverbetering:** Vóór een release vereist elke visuele/UX-wijziging een `shamata-design-qa` verificatie (`1280×720` & `1400×900`, Dark/Light/Custom Accent, `auditLayoutOverflow()`, en PNG-screenshotinspectie via `read_file`), gevolgd door zelflerende updates aan `.agents/skills/visual-designer/design-memory.json` en `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.
