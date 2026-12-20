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

## 4. Top Team: Schaakapp Design (11 Design-Specialisten binnen het 15-koppige GUI-team)
- **Aangestelde Specialisten (`.agents/agents/`, 11 total):** `shamata-design-lead`, `shamata-product-designer`, `shamata-design-systems`, `shamata-interaction-motion`, `shamata-data-viz`, `shamata-ux-researcher`, `shamata-ux-writer`, `shamata-accessibility`, `shamata-chess-domain-expert`, `shamata-visual-designer` en `shamata-design-qa`.
- **Automatische Routing (Trigger Matrix):** Raadpleeg `.agents/skills/schaakapp-design-team/SKILL.md` automatisch bij elke wijziging aan UI/modals/workspaces, bord/texturen/stuksets, MoveTree/notatie, thema's/CSS (`lightTheme.css` / `index.css`), datavisualisaties, audio/bord-interacties of `NL/EN`-microcopy (`i18n.ts`).
- **Pre-Release Design QA & Zelfverbetering:** Vóór een release vereist elke visuele/UX-wijziging een `shamata-design-qa` verificatie (`1280×720` & `1400×900`, Dark/Light/Custom Accent, `auditLayoutOverflow()`, en PNG-screenshotinspectie via `read_file`), gevolgd door zelflerende updates aan `.agents/skills/visual-designer/design-memory.json` en `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.

## 5. Eén Gezamenlijk Shamata Team (Alle 15 Specialisten)
- **Teamprincipe:** Alle 15 `shamata-*` specialisten (`shamata-app-pm`, `shamata-bug-hunter`, `shamata-github-lead`, `shamata-community-comms`, `shamata-design-lead`, `shamata-product-designer`, `shamata-design-systems`, `shamata-interaction-motion`, `shamata-data-viz`, `shamata-ux-researcher`, `shamata-ux-writer`, `shamata-accessibility`, `shamata-chess-domain-expert`, `shamata-design-qa`, `shamata-visual-designer`) werken **altijd als één gezamenlijk team** en stemmen hun bevindingen onderling af — nooit als geïsoleerde eilandjes.
- **Coördinatie & Synthese (PM als Leider):** Alle 15 specialisten beslissen **altijd samen** over de voortgang en prioritering, met `shamata-app-pm` als **leider / eindcoördinator** die domein-inputs bundelt, knopen doorhakt en de gezamenlijke Go/No-Go bewaakt (in nauwe afstemming met `shamata-design-lead` voor design/UX-kwaliteit, `shamata-github-lead` voor GitHub/release-presentatie en `shamata-community-comms` voor community-communicatie & feedback-triage).
- **Kruisbestuiving:** `shamata-bug-hunter` deelt regressies en `hunt-memory`-leads direct met `shamata-ux-researcher`, `shamata-design-qa` en `shamata-app-pm`; visuele en UX-bevindingen worden gedeeld met `design-memory.json` en `DESIGN_PLAYBOOK.md`; GitHub-/CI-/release-lessen worden gedeeld via `.agents/skills/github-lead/github-memory.json` en `GITHUB_PLAYBOOK.md`; community-inzichten en release-messaging via `.agents/skills/community-comms/comms-memory.json` en `COMMS_PLAYBOOK.md`.
- **Permanente Zelfverbetering (alle 15 specialisten):** Na elke audit, bugfix, review of release werkt elke betrokken specialist automatisch de relevante memory/playbook bij (`hunt-memory.json` / `HUNT_PLAYBOOK.md`, `design-memory.json` / `DESIGN_PLAYBOOK.md`, `pm-memory.json` / `PM_PLAYBOOK.md`, `github-memory.json` / `GITHUB_PLAYBOOK.md`, `comms-memory.json` / `COMMS_PLAYBOOK.md`) met nieuw ontdekte defectklassen, UX-fricties, community-lessen of CI-/release-lessen. Elke nieuwe regressie krijgt waar mogelijk direct een automatische check (Vitest-regressietest, Playwright E2E-spec of `pm_status.ps1`-check) zodat dezelfde fout nooit een tweede keer terugkomt.
- **Post-Release Grill-Sessie & Roadmap Planning:** Na iedere release komt het volledige team van **alle 15 `shamata-*` specialisten** samen (onder leiding van `shamata-app-pm`) voor een korte, kritische **grill-sessie per agent** (gaten, risico's, regressies, UX-fricties, verbeterkansen). De uitkomsten worden gebundeld in een geprioriteerde planning & roadmap met Markdown **tick boxes** (`- [x]` / `- [ ]`).
- **Geautomatiseerde Doc-Sync:** Bij elke feature-, engine-sync- of release-ronde werkt het team automatisch alle projectrelevante documenten bij (`README.md`, `CHANGELOG.md`, `ROADMAP.md` met tick boxes, `USER_GUIDE.md` en `src/core/helpContent.ts` EN/NL) onder leiding van `shamata-app-pm` + `shamata-ux-writer`. `pm_status.ps1` bewaakt dit met geautomatiseerde controles tegen verouderde engine-/netwerknamen en versie-drift.
- **Automatische CI-/Workflow-Escalatie (`shamata-github-lead`):** Bij iedere rode GitHub Actions-run (`CI`, `Release`, `Sync Engine`, `Dependabot`) wordt `shamata-github-lead` automatisch geactiveerd om de logs te analyseren, de workflow/test/script-fix door te voeren en de structurele les vast te leggen in `github-memory.json` + `GITHUB_PLAYBOOK.md`.

## 6. Cross-Team Release-Overleg met Shamata-NNUE (`..\Shamata-NNUE`)
- **Partner-team (11 specialisten):** `shamata-pm`, `shamata-bug-hunter`, `shamata-search-architect`, `shamata-nnue-scientist`, `shamata-simd-perf`, `shamata-datagen-trainer`, `shamata-sprt-qa`, `shamata-uci-gui-bridge`, `shamata-lichess-bot`, `shamata-github-release`, `shamata-community-manager` (zie `..\Shamata-NNUE\AGENTS.md` §6).
- **Verplicht release-overleg vóór bundling/release:** Vóór elke Shamata GUI-release stemt `shamata-app-pm` (+ `shamata-github-lead`) met `shamata-uci-gui-bridge` (+ `shamata-pm` in `..\Shamata-NNUE`) af:
  1. Vergelijk SHA-256 van `resources/engines/shamata.exe` en `resources/engines/nets/*.nnue` met `..\Shamata-NNUE\target\release\shamata.exe` en het embedded netwerk in `..\Shamata-NNUE\nets\`.
  2. Controleer UCI-opties & live `SHAMATA_JSON`-schema (`engine-release-audit` skill) tegen `electron/uciManager.ts` en `src/types/chess.ts`.
  3. **Anti-downgrade guard:** Controleer of de lokale `Shamata-NNUE`-versie ook gecommit/getagd is op `Inectha/Shamata-NNUE` voordat `.github/workflows/sync-engine.yml` wordt gedraaid.

## 7. Shamata Unified Team (Alle 26 Specialisten: 15 GUI + 11 NNUE)
- **Één Overkoepelend Team:** Alle 15 GUI-specialisten (`Shamata`) en alle 11 Engine-specialisten (`..\Shamata-NNUE`) vormen samen het **26-koppige Shamata Unified Team**, met `shamata-app-pm` (GUI) en `shamata-pm` (NNUE) als co-leiders en `shamata-uci-gui-bridge` als vaste schakel.
- **Vaste Cross-Repo Koppelingen:** `shamata-bug-hunter` (GUI) ↔ `shamata-bug-hunter` (NNUE) voor contract-QA; `shamata-github-lead` ↔ `shamata-github-release` voor CI/release-gates; `shamata-community-comms` ↔ `shamata-community-manager` voor één gezamenlijke comms-kalender en begrippenlijst; `LichessBotPanel` (desktop) ↔ `shamata-lichess-bot` (headless `shamata_lichess.exe`).
- **Voertaal App, GitHub & Community (Engels-first):** **Engels** is de primaire voertaal voor de applicatie (standaardtaal `en` in `src/core/i18n.ts`, met `nl`-pariteit), alle GitHub-artefacten (`README.md`, `CHANGELOG.md`, release notes, issues, PR's) en alle externe community-communicatie (Reddit, Lichess, GitHub Discussions). Interne teamdocumenten en direct overleg met de gebruiker mogen in het Nederlands blijven.
