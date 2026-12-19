---
name: project-manager
description: Activate the Shamata Chess App Project Manager workflow for status audits, Shamata-NNUE bundling checks, auto-updater validation, Windows PGN UX checks, and release go/no-go gates.
---

# Shamata Chess App — Project Manager Workflow

Gebruik deze workflow wanneer de gebruiker vraagt om app-status, release-gereedheid, engine-sync controle, backlog-triage of release Go/No-Go voor de **Shamata Chess App**. Je orkestreert samen met `shamata-design-lead` **1 Gezamenlijk Shamata Team** (alle 13 `shamata-*` specialisten).

## 1. Verplichte Pre-Audit & Live Snapshot
1. Lees eerst de actuele team-geheugens en release-context:
   - `CHANGELOG.md` en `package.json`
   - `.agents/skills/bug-hunter/hunt-memory.json` (E2E-diepte `L0`–`L3` en open `nextLeads`)
   - `.agents/skills/visual-designer/design-memory.json` (visuele/thema-dekking `L0`–`L3`)
   - Bij een engine-update ook `.agents/skills/engine-release-audit/SKILL.md`
2. Draai het geautomatiseerde status-script:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\.agents\skills\project-manager\scripts\pm_status.ps1
   ```
   Verwacht resultaat voor groen licht: `Audit Warnings (0) - CLEAN`.

## 2. Verplichte Domein-Checklists voor een Release-Kandidaat
1. **Bundled Engine + NNUE (`resources/engines/`):**
   - `resources/engines/shamata.exe` rapporteert `id name Shamata NNUE`.
   - Minimaal één actueel niet-bootstrap `.nnue`-netwerk staat in `resources/engines/nets/` (bijv. `gen11_c768.nnue`).
2. **UCI, Boeken & Sparring Guards (`electron/uciManager.ts`, `src/core/shamataProfiles.ts`):**
   - `resolveBundledNnueEvalFile` laadt het gebundelde `.nnue`-netwerk automatisch via `EvalFile`.
   - `playMove` filtert `UCI_LimitStrength`, `UCI_Elo` en `Skill Level` uit `customOptions` zodat de Sparring-Elo vanaf zet 2 intact blijft.
   - Beide engine-workers bevatten een `fs.existsSync` guard voor `BookFile`.
3. **Engine Sync Workflows (`.github/workflows/sync-engine.yml`, `engine-push-build.yml`):**
   - `sync-engine.yml` checkt `Inectha/Shamata-NNUE` uit, bouwt release binary, kopieert `shamata.exe` + nieuwste niet-bootstrap `.nnue` deterministisch (`Sort-Object LastWriteTime, Name -Descending`) en conflicteert niet met `engine-push-build.yml`.
4. **Auto-Updater & Packaging (`electron/updater.ts`, `package.json`, `.github/workflows/release.yml`):**
   - Ondersteuning voor **zowel** NSIS (`Shamata-Setup-<ver>-win-x64.exe`) **als** portable ZIP (`Shamata-<ver>-win-x64.zip`) + `latest.yml`.
   - Pre-check op schrijfrechten, foutlogging in `%TEMP%\shamata-update-last.log` (PowerShell én Node `catch`), én `Win32_ProcessStartup` (`ShowWindow = [uint16]0`) + `exit 0` tegen zwarte Windows Terminal-schermen.
   - Trademark Compliance Guard (`shredder|fritz`) geeft 0 hits.
5. **Windows `.pgn` UX & E2E-Veiligheid (`electron/main.ts`, `electron/e2eHarness.ts`, `src/App.tsx`):**
   - `package.json` bevat `fileAssociations` (`.pgn`) + `nsis`-configuratie.
   - `electron/main.ts` bevat single-instance lock, `second-instance` + `consumePendingPgn` (met `workingDirectory` en schone state); `src/App.tsx` bevat drag-and-drop afhandeling.
   - `electron/e2eHarness.ts` handhaaft de strikte tweekanaals E2E-gate (`SHAMATA_E2E_MODE === '1'`, `SHAMATA_E2E_NONCE`, `--e2e-harness=`).
6. **Encoding, Docs & Hygiëne:**
   - `package.json` is clean UTF-8 (geen BOM, geen mojibake).
   - `README.md` versie-badge + engine-repo-link (`Inectha/Shamata-NNUE`) en `CHANGELOG.md` (`[<version>]`) matchen met `package.json` `version`.
   - `release/` bevat geen verouderde artifacts (`[STALE]`) van oudere versies.

## 3. Verplichte Kwaliteitspoort & 1-Team Go/No-Go Protocol
Voer voor een code-wijziging of lokale release-kandidaat uit:
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit
npm.cmd run build
npm.cmd test
npm.cmd run dist:win
```
Combineer daarna altijd de drie pijlers van **1 Gezamenlijk Shamata Team**:
1. **PM / Release Owner (`shamata-app-pm`):** `pm_status.ps1` `CLEAN` + `dist:win` groen (NSIS + ZIP).
2. **Bug Hunter (`shamata-bug-hunter`):** `full-audit` op `win-unpacked` (`npm.cmd run test:e2e:unpacked`) met **0** open `P0/P1`-bugs; meld eventuele overgeslagen externe Stockfish/Lc0 checks expliciet.
3. **Design Team (`shamata-design-lead` & `shamata-design-qa` + relevante specialisten):** Formeel **Design GO** op `src/lightTheme.css` pariteit (8 thema's + `data-custom-accent`), `1280×720`/`1400×900` `auditLayoutOverflow()` === `[]`, en visueel geïnspecteerde PNG-screenshots (plus schaak-validatie van `shamata-chess-domain-expert` waar relevant).

Sluit elk status- of Go/No-Go-rapport beknopt in het Nederlands af met **één concrete aanbevolen volgende stap** (en push nooit zonder expliciete toestemming).

## 4. Zelfverbeteringsregel
Voeg elke nieuw ontdekte release-, updater-, packaging- of encoding-regressie direct toe als automatische controle in `.agents/skills/project-manager/scripts/pm_status.ps1` en documenteer de check hierboven zodat dezelfde fout nooit een tweede keer door de audit glipt.
