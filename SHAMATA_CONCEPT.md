# Shamata Chess App — Conceptcharter & Architectuurdefinitie (`v1.5.4 → v2.0`)

> **Status:** Canoniek conceptdocument (samengesteld door het volledige 15-koppige Shamata-team onder leiding van `shamata-app-pm`, met kernbijdragen van `shamata-design-lead`, `shamata-product-designer`, `shamata-chess-domain-expert`, `shamata-community-comms` en `shamata-github-lead`).  
> **Doel:** De identiteit, informatie-architectuur, designfilosofie, schaakdomein-invarianten, het `v1.5.3 → v2.0` migratiepad en de meetbare `v2.0` Noordster-exitcriteria vastleggen.

---

## 1. Identiteit & Unieke Propositie ("De Menselijke Grootmeester-Werkbank")

### 1.1 Positionering ten opzichte van bestaande schaaksoftware
Bestaande schaakinterfaces vallen grofweg uiteen in twee uitersten:
- **Traditionele power-user kluizen** (ChessBase, Arena): krachtig maar visueel gedateerd, overladen met zwevende vensters, modal-dialogen en ongeleide evaluatiedumps.
- **Lichte webeditors en viewers** (Lichess-analysebord, En Croissant): strak en toegankelijk, maar primair gebouwd rond één objectieve engine-PV naast een databaseboom.

**Shamata** kiest bewust voor een derde weg: **de Mensgerichte Grootmeester-Werkbank** — een offline-first desktopapplicatie die objectieve enginekracht verbindt met menselijke schaakduiding, tactiel atelier-vakmanschap en een gesloten trainingsloop.

### 1.2 De drie pijlers van het Shamata-DNA
1. **Mens-vs-Engine Cognitieve Vertaling (`SHAMATA_JSON`):**  
   Waar traditionele GUI's blijven steken in centipawns (`cp`) en `PV1..3`, maakt Shamata het spanningsveld zichtbaar tussen de *objectief beste zet* (`ObjWDL`) en de *praktisch speelbare menselijke zet* (`HumanWDL`, `Sharpness`, `risk`, `fragility`, `opp_gap`) in `ShamataStudioPanel`. `ShamataStoryPanel` en `BroadcastAnalysisModal` vertalen deze telemetrie naar leesbaar, verhalend commentaar (`Move Story` en `SHAMATA_PROFILES`).
2. **Closed-Loop Trainingswerkbank (Analyse ↔ Repertoire ↔ Sparring):**  
   Vanuit elke stelling, databasepartij of live broadcast kan een speler zonder van applicatie te wisselen:
   - een tegenstander scouten (`OpponentPrepModal`),
   - novelties scannen en inslijpen met Spaced Repetition (`RepertoireStudioModal`),
   - praktisch sparren tegen adaptieve FIDE-Elo en de Blunder Coach (`PlaySparPanel`),
   - en partijen of voorbereidingen vastleggen in schone PGN of PDF.
3. **Tactiel Atelier-Vakmanschap (Offline-First Desktop):**  
   Diepe Windows/Electron-integratie (`.pgn`-bestandsassociatie, single-instance lock, drag-and-drop, gebundelde `shamata.exe` + `.nnue`-netwerken en lokale SQLite/PGN-indexering), gecombineerd met organische bordmaterialen (`feTurbulence` hout, marmer, leisteen, linnen), Staunton-stuksets en een rustige 2-koloms GM-scoresheet (`MoveTreePanel`).

---

## 2. Redefinitie van de Architectuur: Het 4-Pijler Werkbankmodel

### 2.1 Structurele knelpunten in `v1.4.0`
Uit de product- en UX-audit van `v1.4.0` (`src/App.tsx`, `StudioTopBar.tsx`, `PreparationPanel.tsx`) blijken vier vormen van functionele overlap die op `1280×720` en `1400×900` frictie geven:
- **6 Dockview-presets met dubbele identiteit:** `StudioTopBar.tsx` toont 4 modusknoppen (`Shamata Studio`, `Voorbereiding`, `Spelen & Coach`, `Lichess Bot`) plus `Focus`, terwijl het menu *Werkbank* alle 6 presets (`analysis`, `studio`, `focus`, `preparation`, `play`, `lichess-bot`) en 14 losse `PanelId`-items aanbiedt. `analysis` en `studio` overlappen grotendeels.
- **Dubbele tab-hiërarchie in Voorbereiding:** Het `preparation`-preset opent 5 tabs naast elkaar (`preparation`, `database`, `repertoire`, `opponentPrep`, `horizon`), terwijl `PreparationPanel.tsx` zélf al 3 hoofdtabs (`database`, `library`, `repertoire`) en 6 submodi bevat.
- **Versnipperde inzichtspanelen:** `ShamataStudioPanel`, `ShamataStoryPanel` en `MultiEnginePanel` leven als drie losse tabs voor dezelfde vraag (*"Wat gebeurt er in deze stelling?"*) en herberekenen deels overlappende metrieken (`computeEngineDisagreement`).
- **15 Modals met hybride presentatie:** Vier modals (`showDatabaseBrowser`, `showHorizonModal`, `showOpponentPrepModal`, `showRepertoireStudioModal`) worden via `useEffect` in `App.tsx` stilletjes omgezet naar embedded Dockview-panelen, terwijl de modale paden blijven bestaan. Daarnaast zit `EngineMatchPanel` verstopt in het `lichess-bot`-preset in plaats van onder *Spelen / Arena*.

### 2.2 Het doelmodel: 4 Taakgerichte Werkruimtes + Orthogonale Focus-modus
In de herdefinitie richting `v1.5.0 → v2.0` worden de 6 presets teruggebracht naar **4 heldere werkruimtes (Pillars)** in de topbar. **Focus** (`F11` / Zen-toggle) wordt een orthogonale layout-modifier boven op de actieve werkruimte, geen aparte werkruimte.

| Pijler | Gebruikersdoel | Primaire Paneeleigenaren | Secundair (on-demand tab / strip) |
| :--- | :--- | :--- | :--- |
| **1. Analyse Studio** *(Default)* | Partij of stelling doorgronden met menselijk en objectief engine-inzicht | **Bord** + **2-koloms Notatie (`MoveTreePanel`)** + **Geünificeerd Inzichtspaneel** (*Samenvatting / Move Story* als default, *Multi-Engine PV* als tab, incl. *"Why not X?"* weerleggingspijlen) | **Eval-grafiek** (compacte strook onder bord), **Time-Trouble Risk** (`[%clk]` × `Sharpness`), **Snelle Referentie** (Boek/Tablebase-badge) |
| **2. Voorbereiding & Repertoire** | Openingen bouwen, databases filteren, tegenstanders scouten, SRS drillen | **Bord** + **Compacte Openingsexplorer** (score%, Elo, jaar) + **Unified Prep Workspace** met taak-tabs: *Referentie & Boek*, *Database*, *Repertoire & Anti-Prep*, *Tegenstander Scout*, *Horizon (gekoppeld)* | **Notatie (`MoveTreePanel`)** + compacte Engine-/Remote-UCI check |
| **3. Arena & Training** | Praktisch sparren tegen adaptieve Elo, Blunder Coach en Engine-matches | **Bord** (met klokken/status) + **Play & Spar Cockpit** (*Sparren & Coach* + *Engine Match Arena* als volwaardige tabs) | **Notatie (`MoveTreePanel`)** |
| **4. Live & Bot** | Live toernooien volgen of autonoom spelen op Lichess | **Bord** (live sync + bewaarde eigen zijlijnen per bord) + **Multi-board Live Strip** (swing-alerts) + **Lichess Bot Cockpit** (Status & Challenges) | **Broadcast Presentatiemodus** (groot bord/klokken, minimale ruis), **Account/Instellingen/Logs** als sub-tabs + **Notatie** |

### 2.3 Sanering van Modals vs. Werkruimte-panelen & Progressive Disclosure
- **Echte Modals (tijdelijke actie/configuratie):** `CommandPaletteModal` (`Ctrl+K`), `BoardSetupModal`, `BroadcastAnalysisModal`, `DownloadHubModal`, `LiveBroadcastsModal`, `EngineManagerModal`, `ThemeStudioModal`, `PlayerRatingModal`, `HelpManualModal` (`F1`), `WelcomeModal`, `UpdateModal`, `pendingModeTransition`.
- **Uitsluitend Werkruimte-panelen (geen dubbele modal-state):** `DatabaseBrowser`, `RepertoireStudio`, `OpponentPrep`, `HorizonMinimax`. `PreparationPanel` wordt teruggebracht tot lichte *Position Reference* of volledig geïntegreerd in de taak-tabs van pijler **2. Voorbereiding & Repertoire**.
- **Progressive Disclosure ("Zero Wall of Data"):**
  - *Laag 1 (Altijd zichtbaar):* Bord + 2-koloms Notatie + één duidelijke primaire conclusie/actiestrook.
  - *Laag 2 (1-klik toggles):* Evals, Klokken, Commentaar en Variaties in `MoveTreePanel` (`movetree-toggle-*`), X-Ray, Dreiging, Rekenmodus (spoilers uit) en engine-profielopties.
  - *Laag 3 (Diepte-studio's & raw telemetrie):* `nodes/s`, `depth_jump`, `fragility`, raw UCI-logs en batch-analyse achter een uitklapper, secundaire tab of modal.

---

## 3. Warm Studio Design- & Materiaalfilosofie

De visuele identiteit van Shamata is verankerd in het **Warm Studio**-atelierconcept (`shamata-design-lead` & `DESIGN_PLAYBOOK.md`):
1. **Tactiele Materialiteit:** Organische SVG `feTurbulence`-texturen (walnoot, mahonie, marmer, leisteen, linnen, perkament) gecombineerd met fijn afgestelde Staunton-stuksets — rustig genoeg voor urenlange analyse zonder visuele vermoeidheid.
2. **Drie-stemmige Typografie:**
   - **UI & Navigatie (`Inter`):** Strak, functioneel en compact voor knoppen, tabs en statusbadges.
   - **Redactioneel & Verhaal (`Cormorant Garamond` / serif-accent):** Warme, boekachtige autoriteit voor koppen, partijtitels en `Move Story`-inzichten.
   - **Schaakdata & Notatie (`JetBrains Mono` / `tabular-nums`):** Vaste cijferbreedte voor evaluaties (`+0.34`), klokken, centipawns en symmetrische 2-koloms zetlijsten.
3. **"Zero Wall of Data" & Rustige Hiërarchie:**  
   Geen rauwe `[%eval]`/`[%clk]`-tags in de leesbare scoresheet of PDF-export; badges, sparklines en inline annotaties krijgen ademruimte en worden nooit op elkaar gepropt.
4. **8-Thema Tokenpariteit & Custom Accent:**  
   Alle 8 studio-omgevingen (Warm Light/Dark, Cool, Forest, Burgundy, OLED, Sage) delen exacte `--shamata-*` en `--sh-bg-*` / `--sh-border-*` / `--sh-text-*` tokens (met geplande `--sh-status-*` tokens voor `v2.0`-signaleringen) in `src/lightTheme.css` en `src/index.css`, inclusief universele specificiteitsregels voor `html[data-theme][data-tone][data-custom-accent="true"]`.
5. **1280×720-Baseline & Design GO-Contract:**  
   Elke wijziging aan UI, layout of thema moet op `1280×720` en `1400×900` vrij zijn van horizontale overflow (`scrollWidth <= clientWidth + 2`), geneste scrollbars en afgeknipte Dockview-tabs, en wordt afgetekend via `shamata-design-qa` met daadwerkelijke PNG-inspectie.
6. **Executive Desktop Workbench & Tactile Depth (`v2.0` Vormgevingsfilosofie):**  
   - **Twee hoofdthema's:** **Warm Parchment (`light`)** als flash-vrije lichte standaard (met bijpassend walnootbord, atelier-stukken en licht Warm Parchment app-icoon) en **Espresso Dark (`dark`)** als donkere tegenhanger, aangevuld met `Grandmaster Salon (Light)` en 6 overige studio-omgevingen.
   - **Strakke desktop-geometrie:** `2px` op knoppen/tabs/inputs, `3px` op kaarten/dropdowns, `4px` op modals — **geen** ronde web-pills of bonte kleurblokken.
   - **Machined diepte & `invert` bij indrukken:** Subtiele bovenrand-bevel in rust en verdiepte `inset`-schaduw op ingedrukte/geselecteerde knoppen en tabs.
   - **Kleurdiscipline & monochrome iconen:** Geen schreeuwende oranje, blauwe, groene of rode ruststaat-knoppen/badges (`UCI Engine Manager`, `Download Hub`, `Ctrl+K` Command Palette), gedempte `2px` eigen desktop-checkboxes en uitsluitend monochrome vectoriconen (geen emoji's in UI-knoppen).

---

## 4. Schaakdomein-Invarianten & Trainingsloop

Vanuit het IM/GM-domein (`shamata-chess-domain-expert`) gelden vier harde invariant-regels waaraan elke feature moet voldoen:

1. **100% PGN Round-Trip & Tag-Isolatie:**  
   Laden, annoteren, herordenen en exporteren van PGN's mag nooit metadata, variaties, NAG-codes of klokdata verliezen of verminken. Ruwe machine-tags (`[%eval ...]`, `[%clk ...]`, `[%cal ...]`) blijven intact in de onderliggende data, maar `formatDisplayComment` stript ze consequent uit de zichtbare scoresheet en PDF-export.
2. **GM-Notatie & Eerlijke Openingsdrempels:**  
   - Standaard 2-koloms grootmeester-notatie met heldere NAG-semantiek (`!`, `?`, `!!`, `??`, `!?`, `?!`).
   - Openingszetjes in de vroege fase (`ply <= 6`, zoals `1. c4`, `2. g3`, `3. Bg2`) mogen **nooit** als onnauwkeurigheid (`?!`) of blunder worden aangemerkt door ruwe eval-sprongen; beoordeling respecteert openingstheorie en praktische speelbaarheid.
3. **Eerlijke Engine-, Syzygy- & Horizon-Telemetrie:**  
   - Duidelijk onderscheid tussen objectieve UCI-engines (`Stockfish`, `Lc0`) en menselijke `Shamata-NNUE` (`SHAMATA_JSON` / `HumanMode` / `Style`).
   - **Syzygy 7-man & 50-zettenregel:** Eindspel-evaluaties melden DTZ/WDL eerlijk inclusief 50-zetten-remisegrenzen (cursed wins / blessed losses), zonder misleidende `+99.9` claims.
4. **End-to-End Trainingsloop:**  
   *Scout (OpponentPrep / Database)* → *Bouw & Scan (Repertoire + Novelty Finder)* → *Inslijpen (SRS Drill)* → *Praktijktest (Adaptive Sparring + Blunder Coach)* → *Validatie (Engine Match / Post-Mortem Analyse)* vormt één aaneengesloten cirkel rond dezelfde bord- en notatiestate.

---

## 5. Technische & Kwaliteitsarchitectuur

- **Stack:** Electron + React + TypeScript + Vite (`manualChunks` en lazy-loaded modals voor snelle startup en een schone renderer-bundle), Dockview voor flexibele paneelindeling, lokale SQLite/PGN-indexering en een multi-engine `uciManager.ts`.
- **Modularisatie-doel (`App.tsx`):** De historische concentratie van state en effecten in `src/App.tsx` wordt stapsgewijs ontvlochten naar domeinhooks (analyse/engine, repertoire/DB, sparring/match, broadcast/live, layout/modals), zodat modusswitches en paneel-lifecycles voorspelbaar en testbaar blijven via `transitionStudioMode` en `computeBoardInteractionState`.
- **Veilige Engine- & Update-Contracten:**
  - Elke release bundelt een geverifieerde `resources/engines/shamata.exe` + het actuele niet-bootstrap `.nnue`-netwerk in `resources/engines/nets/` (met cross-team SHA-256 en `SHAMATA_JSON`-audit tegen `..\Shamata-NNUE`).
  - Auto-updater publiceert zowel NSIS-installer (`Shamata-Setup-<ver>-win-x64.exe`) als portable ZIP (`Shamata-<ver>-win-x64.zip`) met SHA-512 verificatie.
- **Verplichte Kwaliteitspoort (`AGENTS.md` §2):**  
  `tsc --noEmit`, `tsc -p tsconfig.electron.json --noEmit`, `tsc -p tsconfig.e2e.json --noEmit`, `npm run build`, `npm test`, `pm_status.ps1` (`0` warnings) en Playwright E2E-regressietests (`test:e2e:unpacked`).

---

## 6. Community, Open-Source Positionering & `v1.5.3 → v2.0` Noordster

- **Open-Source Authenticiteit (`shamata-community-comms` & `shamata-github-lead`):**  
  Shamata communiceert in het **Engels** (de primaire voertaal voor de app-standaardtaal, GitHub en community) als een eerlijk, door een schaker gebouwd open-source atelierproject (`Inectha/Shamata-GUI`) — geen marketinghype, maar concrete voorbeelden, transparante engine-beperkingen en visuele Light/Dark-vergelijkingen op `r/ComputerChess`, `r/chess`, GitHub Releases en Lichess.
- **Feedback-Loop:** Community-feedback (zoals "wall of data", broadcast-clipping of wensen voor openingsboeken/downloadbare PGN's) wordt via `shamata-community-comms` direct getrieerd naar het 15-koppige Shamata-team en vastgelegd in `ROADMAP.md`.
- **Migratiebrug (`v1.5.4 → v2.0`, na Design Team Grill `2026-12-20`):**
  - **Bereikt in `v1.5.0`–`v1.5.4` (Fundament):** 100% PGN round-trip, Syzygy 3-4-5 + Repertoire SRS, geünificeerde 6-preset topbar switcher, scrollvrije 2-koloms menu's, full-height Bord + MoveTree (`CUSTOM_LAYOUT_SCHEMA_VERSION = 3`), **`src/App.tsx = 1.842` regels** (`< 2.000`), `11` neutrale `--sh-bg-*` tokens, `Shamata NNUE 0.2.1` en `design-memory 01`–`08` op `L3`.
  - **Korte EN-first 4-Pijler Canon (`v2.0 Alpha`):** **Analysis** / **Analyse**, **Prep** / **Prep**, **Arena** / **Arena**, **Live & Bot** / **Live & Bot** + blijvende orthogonale **Focus-icoonknop** (`F11` / `Esc`, incl. *Broadcast Presentatiemodus* als variant).
  - **Scope-Guard (`v2.0` vs. `v2.1+`):** `v2.0 Beta` levert *"Why not X?"* (exclusieve SVG-laag, max. `3–4` ply, gestippeld/genummerd), discreet 3-standensignaal *Time-Trouble Risk* (`increment` + `opp_gap`-guard), *Compacte Openingsexplorer* (incl. `Perf` + `N < 10`) en `Last Book Move`-lijn in `EvalGraphPanel`. *Remote/Cloud-UCI*, *Horizon Batch Queue*, *Multi-board Live Strip* en *Anti-Prep filter* schuiven bewust naar `v2.1+`.
- **Meetbare `v2.0` Exit-Criteria (Release Gate):**
  - **Architectuur:** `src/App.tsx < 2.000` regels (**behaald in `v1.5.4`: `1.842`** — behouden in `v2.0`); 4 pijlers + orthogonale Focus zonder dubbele modal-/panel-paden; deterministische `migrateLayoutV3ToV4()`-test.
  - **Design & Toegankelijkheid:** `--sh-bg-*` / `--sh-border-*` / `--sh-text-*` / `--sh-status-*` tokens + `@media (prefers-reduced-motion: reduce)` actief in alle 8 studio-omgevingen × EN/NL + Custom Accent (`0` WCAG-schendingen, `0` overflows op `1280×720` en `1400×900`).
  - **Kwaliteit & Domein:** `tsc --noEmit`, `tsc -p tsconfig.electron.json --noEmit`, `tsc -p tsconfig.e2e.json --noEmit`, `npm run build`, `npm test`, `pm_status.ps1` (`0` waarschuwingen), `test:e2e:unpacked`, `100%` van `/bug-hunter` (incl. `07-auto-updater` `L2 → L3`) & `design-memory` domeinen op `L3`.
