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

6. **Screenshots & Git-hygiëne (v1.3.3)**
   - *Regel:* Controleer vóór elke release-commit altijd `git status --short` zodat `docs/screenshots/*.png` (gebruikt door `README.md`) niet per ongeluk als verwijderd worden gecommit.

7. **Post-Release Grill-Sessie & Tick-Box Roadmap**
   - *Regel:* Na iedere release coördineert `shamata-app-pm` een kritische grill-sessie met alle 13 `shamata-*` specialisten om openstaande gaten, risico's en UX-fricties scherp te krijgen en direct om te zetten in een roadmap met Markdown tick boxes (`- [x]` / `- [ ]`).
