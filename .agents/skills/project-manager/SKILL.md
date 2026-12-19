---
name: project-manager
description: Activate the Shamata Chess App Project Manager workflow for status audits, Shamata-NNUE bundling checks, auto-updater validation, Windows PGN UX checks, and release go/no-go gates.
---

# Shamata Chess App — Project Manager Workflow

Gebruik deze workflow wanneer de gebruiker vraagt om app-status, release-gereedheid, engine-sync controle of prioritering voor de Shamata Chess App.

## 1. Live Snapshot & Regressie-Audit
Voer eerst het geautomatiseerde status-script uit:
```powershell
powershell -ExecutionPolicy Bypass -File .\.agents\skills\project-manager\scripts\pm_status.ps1
```
Het script rapporteert `Audit Warnings (0) - CLEAN` wanneer alle basiscontroles, encoding-checks, doc-sync en regressie-guards groen zijn.

## 2. Verplichte Controles voor een Release-Kandidaat
1. **Engine + NNUE:** `resources/engines/shamata.exe` rapporteert `Shamata NNUE`, en er staat een niet-bootstrap `.nnue`-netwerk in `resources/engines/nets/`.
2. **UCI & Sparring Guards:** `electron/uciManager.ts` laadt automatisch `EvalFile`, filtert `UCI_LimitStrength`/`UCI_Elo`/`Skill Level` uit `customOptions` in `playMove` (zodat de sparring-Elo vanaf zet 2 intact blijft), en heeft op beide workers een `fs.existsSync` guard voor `BookFile`.
3. **Sync Workflow:** `.github/workflows/sync-engine.yml` bouwt vanuit `Inectha/Shamata-NNUE`, kopieert `shamata.exe` + de nieuwste niet-bootstrap `.nnue` deterministisch (`Sort-Object LastWriteTime, Name -Descending`) en conflicteert niet met `engine-push-build.yml`.
4. **Auto-Updater:** `electron/updater.ts` ondersteunt zowel NSIS `.exe` als portable `.zip`, met pre-check op schrijfrechten en foutlogging in `%TEMP%\shamata-update-last.log` (zowel vanuit PowerShell als Node `catch`).
5. **Windows `.pgn`:** `package.json` bevat `fileAssociations` (`.pgn`) + `nsis`-target; `electron/main.ts` bevat single-instance lock + CLI/IPC `.pgn` handling (met `workingDirectory` en zonder achtergebleven `pendingOpenPgnPath`); `src/App.tsx` bevat drag-and-drop overlay.
6. **Encoding, Docs & Hygiëne:** `package.json` is clean UTF-8 (geen BOM, geen mojibake); `README.md` badge & engine-repo-link en `CHANGELOG.md` matchen met `package.json` `version`; `release/` bevat geen verouderde artifacts van eerdere versies.
7. **Design Team / Design QA Gate:** `shamata-design-lead` en `shamata-design-qa` (`.agents/skills/schaakapp-design-team/SKILL.md`) hebben bevestigd dat `src/lightTheme.css` volledige token-pariteit heeft over alle 8 thema's + `data-custom-accent`, dat `auditLayoutOverflow()` op `1280×720` en `1400×900` 0 overflow geeft en dat Playwright PNG-screenshots visueel gecontroleerd zijn zonder clipping of Light-theme defecten.
8. **Kwaliteitspoort:** `tsc --noEmit`, `tsc -p tsconfig.electron.json --noEmit`, `npm run build`, `npm test`, en `npm run dist:win`.

## 3. Zelfverbeteringsregel
Voeg elke nieuw gevonden release-regressie direct toe als automatische check in `.agents/skills/project-manager/scripts/pm_status.ps1` en documenteer de check hierboven zodat dezelfde fout nooit een tweede keer door de audit glipt.
