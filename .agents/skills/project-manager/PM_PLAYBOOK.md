# Shamata Project Manager — Release & CI Playbook

Dit playbook legt elke ontdekte release-, updater-, engine-sync- en CI-les blijvend vast voor alle 13 `shamata-*` specialisten.

## Blijvende Regels (Distilled Lessons)

1. **Windows Hidden Updater & `ready-to-show` (v1.3.1 / v1.3.2)**
   - *Incident:* Na NSIS-update draaide `Shamata.exe` op de achtergrond met `IsWindowVisible == False` door een Electron `36.9.5` `ready-to-show` stall + `SW_HIDE`-overerving vanuit de verborgen PowerShell-updater (`ShowWindow = 0`).
   - *Regel:* Houd `electron/windowVisibility.ts` (`createWindowRevealCoordinator` + `revealMainWindowOnSecondInstance`) én `-WindowStyle Normal` in `electron/updater.ts` intact, gedekt door `src/core/__tests__/updaterRelaunch.test.ts`.

2. **Shamata-NNUE Engine Sync & `gen11_c768.nnue` (v1.3.2)**
   - *Regel:* Kopieer altijd zowel `target/release/shamata.exe` als het actuele embedded `.nnue`-netwerk (`gen11_c768.nnue`) uit `Shamata-NNUE`, en voer `uci` + `BroadcastJson` live probes uit vóór verpakking.

3. **CI VM Timing & CPU-bound Tests (v1.3.3)**
   - *Incident:* `themeParityAndReliefs.test.ts` (53k SVG-stijlgeneraties) raakte op `windows-latest` de standaard `5000ms` Vitest-timeout, en `shamata.test.ts` `probeUciEngine` faalde incidenteel onder parallelle CI-belasting.
   - *Regel:* Geef zware matrix-tests een expliciete `30000ms`-timeout en voorzie externe `probeUciEngine`-checks van een enkele retry onder CI-load.

4. **Geen Ruwe PGN-tags in UI/PDF (v1.3.3)**
   - *Regel:* Gebruik altijd `formatDisplayComment` (`src/core/gameTree.ts`) voor weergave in `MoveTreePanel.tsx` en `pdfExport.ts`, terwijl `[%eval]` / `[%clk]` intact blijven in de onderliggende PGN.

5. **Broadcast Analysis & Openings-`?!` Guard (v1.3.3 / v1.4.0)**
   - *Regel:* Houd `ply <= 6` tempo-bonusbescherming in `gameTree.ts`, laat `broadcastAnalysis.ts` de boomclassificatie volgen, schrijf standaard PGN `[%eval 0.25]`/`[%eval #-2]`, en respecteer `annotateNags: false`.

6. **Screenshots & Git-hygiëne (v1.3.3 / v1.5.1)**
   - *Regel:* Controleer vóór elke release-commit altijd `git status --short` en verifieer dat **100%** van de `docs/screenshots/*.png`-paden in `README.md` bestaan, vrij zijn van E2E-watermerken (`[data-bughunter-hud]`) en exact overeenkomen met de bijbehorende features.

7. **Post-Release Grill-Sessie & Tick-Box Roadmap**
   - *Regel:* Na iedere release coördineert `shamata-app-pm` een kritische grill-sessie met alle 15 GUI-specialisten (+ cross-repo NNUE-co-leads) om openstaande gaten, risico's en UX-fricties scherp te krijgen en direct om te zetten in een roadmap met Markdown tick boxes (`- [x]` / `- [ ]`) plus vastgelegde notulen (`docs/TEAM_GRILL_*.md`).

8. **English-First NSIS/Updater & Anti-Downgrade Engine Guard (v1.5.1)**
   - *Regel:* Houd `package.json` `build.nsis` op `multiLanguageInstaller: false`, `installerLanguages: ["en_US"]`, `language: "1033"` en `electron/updater.ts` uitsluitend Engels. Controleer vóór elke `sync-engine.yml`-run dat `Inectha/Shamata-NNUE` remote al op de actuele versie/tag (`>= v0.2.0`) staat.

9. **CI Trademark Guard Glob-Dekking (v1.5.1 Grill)**
   - *Regel:* `Select-String -Path "src\**\*.ts"` in PowerShell slaat diepere submappen (`src\core\__tests__\*.ts`) over. Gebruik voor nieuwe CI-guards altijd recursieve `Get-ChildItem -Recurse` en houd alle bestanden (incl. tests en sibling `..\Shamata-NNUE\README.md`) vrij van beschermde merknamen.

10. **Portable Engine ISA, Layout-Schema & `release/` Hygiëne (`v1.5.2` / `v1.5.3`)**
    - *Regel:* Bundel `shamata.exe` altijd met `RUSTFLAGS="-C target-cpu=x86-64-v2"` (voorkomt `0xC000001D`), verhoog `CUSTOM_LAYOUT_SCHEMA_VERSION` (`3`) bij Dockview-topologiewijzigingen (incl. `board`+`tree` restore-guard en `CoreDockTab`), en ruim verouderde `.blockmap`/artifactbestanden in `release/` op zodat alleen de actuele release-artefacten blijven staan.

11. **Wave-2 Modularisatie, Semantische Tokens & Sandbox-Gate Tracking (`v1.5.3` QA)**
    - *Regel:* Houd `src/App.tsx` onder `2.500` regels (`1.842` regels na Wave-2 extractie van `useDockviewWorkspace`, `useSparringAndMatch`, `useLichessBotController`), scheid neutrale `--sh-bg-*`/`--sh-border-*`/`--sh-text-*` tokens strikt van `--shamata-accent`, en markeer `release/`-installers als opnieuw te verpakken (`dist:win` + `test:e2e:unpacked`) zodra post-build codewijzigingen (zoals M2/M3) landen in een gesandboxte sessie. (`213/213` Vitest over `25` suites; `bug-hunter` `01`–`06`,`08`–`09` op `L3` en `07` op `L2`; `design-qa` `01`–`08` op `L3`.)

12. **Prerelease SemVer RC-Gates & Eerlijke 3-Tier E-Board Policy (`v2.3.0-rc.1`)**
    - *Regel (Prerelease Updater & Release Flags):* Zodra `package.json` een prerelease-tag (`-rc.1`) gebruikt:
      1. `.github/workflows/release.yml` moet `prerelease: ${{ contains(env.RELEASE_TAG, '-') }}` en `make_latest: ${{ contains(env.RELEASE_TAG, '-') && 'false' || 'true' }}` bevatten zodat een RC nooit stabiele gebruikers overschrijft.
      2. `electron/updater.ts` gebruikt strikte SemVer 2.0.0 prerelease-precedentie (`2.3.0-rc.1 < 2.3.0-rc.2 < 2.3.0`) en haalt GitHub prereleases uitsluitend op wanneer de draaiende app zelf een prerelease-versie is.
      3. Shields.io versiebadges in `README.md` ontsnappen `-` als `--` (`2.3.0--rc.1`), gecontroleerd door `pm_status.ps1`.
    - *Regel (R5 Architectuur- & Licentiegrenzen):* Sta nul native C++-addons (`usb`, `serialport`, `noble`, `node-hid`), nul nieuwe runtime-dependencies (exact 8), nul GPL-broncodekopieën (alleen clean-room MIT-attributies in `THIRD_PARTY_LICENSES.md` bewaakt door `licenseHygiene.test.ts`), ongewijzigde `index.html` CSP (`0` diff), `src/App.tsx < 2000` regels, `CUSTOM_LAYOUT_SCHEMA_VERSION = 4`, `0` nieuwe regels in `src/lightTheme.css`, loopback SSRF-allowlist (`127.0.0.1`/`localhost`/`::1`) + `before-quit`/`window-all-closed` `dispose()` in `electron/eboardBridge.ts`, en nooit `git push` / `git tag` zonder expliciet akkoord.
    - *Regel (Eerlijke 3-Tier Hardware-Matrix):* Label E-Board adapters strikt als **`Simulator`**, **`Experimental`**, of **`Community-Verified`** (`SUPPORTED_EBOARDS.md`); promoot nooit naar `Community-Verified` of `Certified` zonder gereproduceerde fysieke trace-verificatie via `.github/ISSUE_TEMPLATE/eboard_trace.yml`.
