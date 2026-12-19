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
