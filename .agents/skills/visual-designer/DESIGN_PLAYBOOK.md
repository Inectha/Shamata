# Shamata Visual Designer — Geleerde Visuele Defectklassen & Ontwerp-Playbook

Dit playbook legt bewezen visuele valkuilen, materiaaleisen en CSS-contracten in de **Shamata Chess App** vast als herbruikbare auditregels. Elke nieuwe visuele regressie of esthetische les uit een screenshot-audit wordt hier gedistilleerd.

---

## 1. CSSOM `background` Shorthand Reset-Valkuil (`ChessPieces.tsx`)
- **Defectklasse:** Het combineren of achteraf overschrijven van de CSS-shorthand `background` in inline styles reset impliciet `backgroundPosition`, `backgroundSize` en `backgroundRepeat`. Daardoor verdwijnt de per-veld tile-variatie (`offX`, `offY`) en lijken hout- of marmervelden identiek gestempeld.
- **Ontwerpregel:** Gebruik bij gelaagde bordtexturen altijd uitsluitend de gesplitste longhands:
  `backgroundImage`, `backgroundSize`, `backgroundPosition`, `backgroundRepeat`. Controleer na elke wijziging in `getSquareSurfaceStyle()` via een screenshot van een leeg bord of aangrenzende velden unieke nerf/adering tonen.

## 2. Ongemapte `/opacity` Hex-Klassen Breken Light Theme (`src/lightTheme.css`)
- **Defectklasse:** `src/lightTheme.css` remapt alleen exacte Tailwind-utilityklassen (zoals `.bg-\[\#1B1A18\]`). Nieuwe hex-waarden of achtergrondklassen met opacity-suffix (zoals `bg-[#1B1A18]/98` of `bg-[#161514]/90`) worden niet geraakt en blijven als pikzwarte vlekken staan in `light`, `light_cool` en `light_sage`.
- **Ontwerpregel:**
  1. Hergebruik bestaande Warm Studio hex-tokens uit `src/lightTheme.css` en vermijd willekeurige `/85`, `/90`, `/98` suffixes op achtergronden.
  2. Voeg voor elke nieuwe niet-vermijdbare hex-utility (of `/opacity` variant) direct een Light-mapping toe in `src/lightTheme.css` én tone-overrides (`cool`, `forest`, `burgundy`, `oled`, `sage`) in `src/index.css` indien nodig.
  3. Inspecteer elk nieuw paneel of modal verplicht in `light` én `light_sage` via echte screenshots.

## 3. Custom Accent Specificity-Hiërarchie (`src/index.css`)
- **Defectklasse:** Een selector op `html[data-custom-accent="true"]` (specificity `(0,1,1)`) verliest van thema-selectors als `html[data-theme="dark"][data-tone="forest"]` (`(0,2,1)`). Daardoor werkt een gekozen custom accentkleur maar in een deel van de 8 thema's.
- **Ontwerpregel:** Gebruik voor universele accent-overrides altijd minstens `html[data-theme][data-tone][data-custom-accent="true"]` (`(0,3,1)`) en meng transparante accentlagen met `color-mix(in srgb, var(--shamata-accent) 16%, transparent)` in plaats van hardcoded `#C99A5B`-rgba's.

## 4. Organische Bordmaterialen vs. "Goedkope CSS-Strepen" (`ChessPieces.tsx`)
- **Defectklasse:** Rechte `repeating-linear-gradient`-strepen ogen digitaal en kunstmatig op een schaakbord.
- **Ontwerpregel:** Elk organisch materiaal (`wood`, `marble`, `slate`, `linen`, `newspaper`) gebruikt 100% offline SVG data-URI's (`320px–360px` tegels) met `feTurbulence` + `feDisplacementMap` + meervoudige Bezier-nerven/kathedraalringen/calcietaders, gecombineerd met een subtiele richtinggebonden glans (`sheen`/`polish`) en een per-veld seed-offset (`(seed * 73) % tileSize`, `(seed * 137) % tileSize`).

## 5. Staunton-Contrast, Coördinaten & Eval-Bar Immuniteit
- **Ontwerpregel:**
  - Witte en zwarte stukken uit elke set (`atelier`, `staunty`, `tournament`, `royal_wood`, `obsidian_gold`, `nordic_frost`, `ink_print`, `custom_tint`) moeten direct op oogopslag scheiden van zowel het lichtste als het donkerste bordveld (`walnut` t/m `obsidian` en `newspaper`).
  - Bordcoördinaten gebruiken dynamische luminantie-contrastberekening (`getContrastCoordColor`).
  - `[data-eval-bar="true"]` behoudt in alle Light-thema's zijn echte zwart-wit polariteit (`#23201D` / `#E5DDD0`) zodat de evaluatiebalk nooit wegvalt tegen perkament-achtergronden.

## 6. Move Tree "Zero Wall of Data" & Zero PGN-Tag Lekkage (`MoveTreePanel.tsx`)
- **Defectklasse:** Doorlopende inline notatietekst met rauwe `{ [%eval 0.35] [%clk 0:04:55] }` blokken maakt lange partijen onleesbaar en overprikkelt het oog.
- **Ontwerpregel:**
  - Standaardweergave is een strak 2-koloms GM-scoresheet (`tabular-nums`, vaste wit/zwart-uitlijning) met snelle switch naar Boomweergave.
  - Evals, Klokken, Commentaar en Variaties zijn on-demand schakelbaar (`movetree-toggle-*`).
  - Commentaar rendert in rustige `.move-note` blokken, variaties inspringen met dieptekleur (`DEPTH_BORDER_COLORS`) en inklapbare drawers, en ruwe `[%eval ...]` / `[%clk ...]` / `[%cal ...]` tags worden voor UI en PDF altijd gescrubd terwijl kopiëren/opslaan 100% round-trip behoudt.

## 7. `1280×720` & `1400×900` Layout-Dichtheid & Zero Clipping
- **Defectklasse:** Flex- en grid-kaarten (zoals 2-koloms toernooikaarten in `LiveBroadcastsModal` of smalle `dockview`-panelen) drukken tekst of knoppen uit hun container zodra `min-w-0` ontbreekt.
- **Ontwerpregel:**
  - Elk tekstdragend flex/grid-kind krijgt `min-w-0` met `truncate` of nette `flex-wrap`.
  - Geen enkele knop, `.dv-tab` of `[role="tab"]` mag `scrollWidth > clientWidth + 2` hebben in `auditLayoutOverflow()`, en `move-tree-scroll` blijft horizontaal overflow-vrij (`<= 2px`).
  - Controleer `StudioTopBar` en alle modals altijd op `1280×720` (minimum desktop-referentie) én `1400×900` (studio-referentie).

## 8. Native Windows Chrome (`titleBarOverlay`) Synchronisatie
- **Ontwerpregel:** Bij wisselen tussen de 8 thema's of het inschakelen van `data-custom-accent` moet `win:setTitleBarOverlay` naadloos aansluiten op de header-kleur en het symboolcontrast van Windows 11 caption-buttons bewaren.

## 9. Inline `style={{ color }}` Semantics & Light-Theme Contrast Parity (`MoveTreePanel.tsx`, `EvalGraphPanel.tsx`, `WelcomeModal.tsx`)
- **Defectklasse:** Componenten die donkere semantische hex-kleuren via inline `style={{ color: def.color }}` (zoals NAG-glyphs `+−` `#ECE7DF`, `⩱` `#BEB6A9`, `!!` `#5EC2B7`, `∞` `#C99A5B`, `!` `#78A989`) of ongemapte Tailwind-utilities (`text-[#8F877D]/85`, `bg-[#1C1915]`, `bg-[#22201D]`, `bg-[#292219]`, `text-[#B8B0A4]`) zetten, omzeilen `src/lightTheme.css` en zakken in Light-thema's onder `3.0:1` (zelfs tot `1.05:1` wit-op-perkament of donker-op-donker in `WelcomeModal`).
- **Ontwerpregel:**
  1. Geef inline-gekleurde semantische glyphs altijd een stabiel data-attribuut + klasse (zoals `className="nag-glyph"` + `data-nag-code={code}`) en definieer kleurblind-veilige Light-overrides (`>= 4.5:1`) in `src/lightTheme.css`.
  2. Elke nieuwe `bg-[#...]`, `text-[#...]`, `hover:bg-[#...]`, `hover:border-[#...]` of `/opacity` utility in een modal of dataviz moet exact worden opgenomen in `src/lightTheme.css` én in de tone-overrides (`cool`, `forest`, `burgundy`, `oled`, `sage`) van `src/index.css`.
  3. Verifieer alle 8 thema's (`dark`..`light_sage`) + `data-custom-accent="true"` én open modals (`WelcomeModal`) via `09-visual-themes-and-contrast.spec.ts` en `read_file` PNG-inspectie op `1280×720`.

## 10. R1.2 Crown Brand Seal Decision (Universal Dark Espresso Emblem + Adaptive Vector Topbar Crown)
- **Evaluatie (5 contexten):**
  1. **Windows Desktop / Taakbalk / `.pgn`-bestand (`resources/icon.ico`):** Eén OS-binair pictogram; donker espresso (`#1E1A15`) + antiek goud (`#C99A5B`) behoudt `16.1:1` randcontrast op zowel lichte Windows 11-taakbalken als donkere thema's en witte Explorer-achtergronden, waar een licht perkament-icoon bij `16×16`/`32×32` zou vervagen.
  2. **`StudioTopBar` 20×20 Badge:** Maakt al gebruik van Lucide vector `<Crown>` met dynamische CSS-remapping (`#8A5D1F` op `#EEE8E1` in Warm Parchment, `#235D96` in Cool Porcelain, `#2B6242` in Botanical Sage, plus `data-custom-accent`).
  3. **`WelcomeModal` Hero (`64×64`):** Donker espresso zegel (`shamata-logo.png`) omlijst met `border-[#C99A5B]/55` levert `~12.6:1` silhouetcontrast op Warm Parchment (`#EAE5DD`) en verankert de merkstandaard (`comms-memory.json`).
  4. **A4 PDF Briefhoofd (`pdfExport.ts`):** Op `#FFFDF9` printpapier behoudt donker espresso + goud `~16.2:1` contrast (ook in zwart-witprint), terwijl een `#FAF7F1` variant op wit papier zou zakken naar `1.04:1`.
  5. **GitHub `README.md`:** Eén asset werkt zonder dual-raster onderhoudsschuld op zowel GitHub Light als GitHub Dark.
- **Besluit (`REJECT` aparte raster Warm Parchment PNG):** Behoud `public/shamata-logo.png` / `resources/icon.png` / `resources/icon.ico` als het universele donkere merkzegel en gebruik de vector `<Crown>` in `StudioTopBar` voor automatische 8-thema- en custom-accent-adaptatie.

## 11. Smalle Kaart-Badges, Promotion Overlay Tokens & EN/NL Pariteit (`v1.5.3` L3-audit)
- **Defectklassen uit echte PNG-inspecties (`read_file`):**
  1. **Badge-collisie in smalle Dockview-kaarten (`ShamataStudioPanel.tsx`):** Een `flex justify-between` rij zonder `flex-wrap gap-1.5` en `whitespace-nowrap` op de status-pill drukte `"Balanced (25/100)"` direct tegen `"SHARPNESS"` op `1280×720`.
  2. **Hardcoded overlays (`ChessBoardPanel.tsx`):** De promotiekiezer gebruikte `bg-[#1E1D1B]` / `bg-[#262421]` zonder `role="dialog"` of piece `aria-label`s.
  3. **Bilingual string leakage in EN-modus:** PNG-inspectie van `LichessBotPanel` (`D0 · wacht`, `Polyglot Boek`) en `BroadcastAnalysisModal` (`ms/zet`, `1 plies`) onthulde vergeten NL-literals die enkel in echte screenshots zichtbaar werden.
- **Ontwerpregel:** Voorzie elke kaart-header met badge van `flex-wrap gap-1.5` (`whitespace-nowrap` op badges), migreer elke board-overlay naar `--sh-bg-*` + ARIA dialog/labels, en verifieer Engelse schermafdrukken actief op Nederlandse restlabels en enkelvoud/meervoud (`1 ply` vs `plies`).

## 12. Thema-Harmonie op Actieknoppen, Status-Badges & Afgesneden Turn-Rings (`v2.0` Review)
- **Defectklassen:**
  1. **Kleuraccent-eilanden:** Actieknoppen en badges (zoals blauwe `--sh-status-info-*` op `+ Add to Repertoire` en `Shamata-NNUE` badge, of vaste groene/rode/amber `Your turn` / `Resign` / `Hint`-knoppen in `PlaySparPanel.tsx`) botsten visueel tegen het gekozen studio-thema (bijv. blauw in bruin Warm Studio, of warm amber in koel blauw Cool Porcelain).
  2. **Afgesneden `ring-2` in `overflow-hidden`:** Het actieve beurtrondje in `ChessBoardPanel.tsx` kreeg zijn `ring-2` links/boven/onder afgeknipt door `overflow-hidden` zonder `pl-1 py-0.5`.
- **Ontwerpregel (standaard in de workflow voor alle 8 thema's):**
  1. Reserveer `--sh-status-info-*` / `danger` / `success` uitsluitend voor echte **semantische statussignalen of hover-waarschuwingen** — nooit als vaste felle kleur op ruststaat-actieknoppen.
  2. Gebruik voor actieknoppen en eigen merkbadges (`Shamata-NNUE`, `Your turn`, `Hint`) altijd `--sh-bg-elevated`, `--sh-border-strong`, `--sh-text-primary` en `var(--shamata-accent)` met `color-mix`, zodat alles in **alle 8 thema's** én `data-custom-accent="true"` volledig homogeen meebeweegt.
  3. **Strakkere desktop-knopgeometrie & tactiele diepte:** Omrande actieknoppen gebruiken de centrale tokens `--sh-btn-radius: 3px` (scherper dan ronde `6–8px` web-pills, behalve echte ronde iconen/badges), `--sh-btn-shadow`, `--sh-btn-shadow-hover` en `--sh-btn-shadow-active` voor subtiele diepte over alle 8 thema's.
  4. Geef elke `overflow-hidden` flex-rij met `ring-*` indicators minimaal `pl-1 py-0.5` zodat de buitenring nooit wordt afgesneden.
  5. **Design QA Gate-eis:** Bij elke screenshot-audit over alle thema's actief scannen op losse kleuraccent-eilanden, te ronde/platte knopstijlen en afgesneden `ring-*` randen — contrast alleen is nooit voldoende voor een **Design GO**.

## 13. Offline-First Typografie & Zakelijke Studio-Klasse (`index.html`, `src/index.css`)
- **Defectklasse:** Hoewel `SHAMATA_CONCEPT.md` drie merklettertypes voorschrijft (`Inter`, `Cormorant Garamond`, `JetBrains Mono`), stonden er in `public/` en `src/` **nul lokale fontbestanden (`.woff2`)** — alles hing af van Google Fonts CDN in `index.html`. Offline of bij trage start valt de app terug op `Segoe UI` / `Georgia` / `Consolas`. Daarnaast werd `font-display` (`Cormorant Garamond`) maar op 4 plekken gebruikt (`StudioTopBar`, `WelcomeModal`, `HelpManualModal`, `ErrorBoundary`).
- **Ontwerpregel:**
  1. Bundel `Inter`, `Cormorant Garamond` en `JetBrains Mono` lokaal als `.woff2` (via `public/fonts` of `@fontsource`) met `font-display: swap`, zodat de studio ook 100% offline exact dezelfde verfijnde klasse uitstraalt.
  2. Bewaak de 3-stemmige hiërarchie voor een zakelijke desktop-look: **`Cormorant Garamond`** voor merk/titels/redactionele `Move Story`-koppen, **`Inter`** voor strakke UI/navigatie, en **`JetBrains Mono` (`tabular-nums`)** voor alle zetten, evaluaties, Elo's en klokken.

## 14. `prep` / `live` Multi-Tab Dockview Breedte-Budget (`1080×700` & `1280×720`)
- **Defectklasse:** Pijler-layouts waarvan het middenpaneel meerdere tabbladen naast elkaar toont — zoals `prep` (`DB & Repertoire` + `Repertoire`) en `live` (`Bot` + `Account` + `Bot Settings` + `Logs`) — knippen `.dv-tab` titels af of veroorzaken horizontale paneel-overflow zodra `boardW` puur als vast percentage van `vw` wordt berekend zonder ondergrens voor het middenpaneel.
- **Ontwerpregel:**
  1. Reserveer in `useDockviewWorkspace.ts` bij multi-tab pijlers expliciet minimale middenpaneel-breedte in de `boardW`-berekening (`dockInnerW - treeW - 340` voor `prep`, `dockInnerW - treeW - 364` voor `live`).
  2. Hanteer korte tabtitels (`Bot`, `Bot Settings` / `Bot-Instellingen`, `Scout`) en verifieer `auditLayoutOverflow()` verplicht in `prep` én `live` op zowel `1080×700` als `1280×720`.

## 15. `--sh-accent-text` Fallback-Lekkage in Light-Thema's (`useCustomAccent === false`)
- **Defectklasse:** Componenten die `text-[var(--sh-accent-text,#E8BF84)]` (zoals filter-chips in `OpeningExplorerStrip.tsx` of actieve menu-items in `StudioTopBar.tsx`) gebruiken, lekken lichtgoud (`#E8BF84`) op licht perkament/porselein (`< 2.0:1` contrast) zodra een van de 8 themablokken `--sh-accent-text` mist óf wanneer `applyCustomThemeCssVars()` `--sh-accent-text` laat hangen na het uitschakelen van custom accent.
- **Ontwerpregel:**
  1. Alle 8 canonieke themablokken in `src/index.css` moeten expliciet een op het eigen paneel (`>= 4.5:1`) gekalibreerd `--sh-accent-text` token definiëren (bijv. `#7A5218` in `light`, `#1D4F85` in `light_cool`, `#1F5A38` in `light_sage`).
  2. `applyCustomThemeCssVars()` in `src/core/themePresets.ts` zet bij `useCustomAccent === true` altijd `validateAndClampAccent(accentHex, uiTheme).safeTextHex` op `--sh-accent-text` en roept bij `useCustomAccent === false` expliciet `root.style.removeProperty('--sh-accent-text')` aan zodat het thema-eigen Light/Dark token onmiddellijk herstelt.
  3. Verifieer alle 8 thema's mét én zonder `data-custom-accent="true"` via `themeContrastAndTokens.test.ts` en `09-visual-themes-and-contrast.spec.ts`.

## 16. Executive Desktop Workbench & Tactile Depth (Canonieke Vormgevingsfilosofie `v2.0`)
- **Kernprincipe:** Shamata moet aanvoelen als een **zakelijke, luxe, tastbare desktop-schaakwerkbank** (Warm Parchment Light als lichte hoofdstandaard + Espresso Dark als donkere tegenhanger) — **nooit** als een ronde, bonte web-/social-app.
- **5 Harde Ontwerpwetten (unlayered afgedwongen in `src/index.css`):**
  1. **Strakke Hoekgeometrie (`2px` / `3px` / `4px`):** Knoppen, tabs en invoervelden gebruiken `2px` (`--sh-radius-btn` / `--sh-radius-input`), kaarten en menu's `3px` (`--sh-radius-card` / `--sh-radius-menu`), en modals `4px` (`--sh-radius-modal`). Alleen echte statusdots, bord-/stukmarkers en radio's blijven rond.
  2. **Machined Diepte & Inverted Pressed States:** Rustknoppen hebben een subtiele bovenrand-bevel en lichte onder-schaduw (`--sh-btn-bevel` + `--sh-btn-shadow`); actieve tabs en ingedrukte toggle-knoppen (`[aria-selected="true"]`, `[aria-pressed="true"]`) krijgen een **verdiepte inset-schaduw (`--sh-btn-shadow-pressed`)** zodat ingedrukt ook fysiek ingedrukt oogt.
  3. **Geen Felle Kleurblokken of Kleurenfestijn:** Vermijd massieve oranje/blauwe/groene/rode knoppen en badges in ruststaat. Primaire knoppen en geselecteerde tabs gebruiken subtiele getinte bronzen/neutrale lagen (`--sh-primary-bg`, `--sh-bg-elevated`) met strakke `1px` randen; destructieve iconen/knoppen (`Trash2`, `Remove Engine`) blijven rustig neutraal totdat de gebruiker hovert.
  4. **Monochrome Iconen & Rustige Checkboxes:** Gebruik nooit social-media/emoji-iconen (`🎓`, `🏆`) in de UI — uitsluitend strakke monochrome Lucide vectoriconen. Checkboxes gebruiken een eigen subtiele `14×14px` `2px` desktop-stijl (`--sh-bg-input` / `--sh-bg-elevated` + rustig vinkje) i.p.v. felle OS-kleurblokken.
  5. **Rustige Modals & Command Palette:** Ook `Ctrl+K`, `WelcomeModal`, `UCI Engine Manager` en `Download Hub` volgen exact dezelfde rust, zonder blauwe web-focusringen of felle linkkleuren.

## 17. Shamata Canonical Theme, Control & Analysis Charter (`v2.0.2` Overhaul)
- **Formele Themavisie (Design Charter):** Shamata is een **zakelijke, elegante, autoritaire desktop-schaakwerkbank** — géén bonte web- of SaaS-applicatie. Elke tab, slider, knop, tag, toast, notatiecel, live-strip en PDF-uitdraai moet rust, precisie en thematische eenheid uitstralen over alle **8 studio-omgevingen** (inclusief `Cool Midnight`, `Forest`, `Burgundy`, `OLED` en alle 3 `Light`-varianten).
- **Verplichte Uitvoeringsregels:**
  1. **Gedeeld `<Button variant size>`-Primitief (`src/components/ui/Button.tsx`):** Gebruik één centrale knopstandaard (`primary`, `secondary`, `ghost`, `danger`; `xs` `h-6`, `sm` `h-7`, `md` `h-8`) uitsluitend op `--sh-*` tokens, met subtiele `2px` desktop-geometrie en uitgebalanceerde bevel/schaduw-diepte.
  2. **Nul Verkeerslicht-Knoppen:** Normale actie-, navigatie- en annuleerknoppen (`Cancel Analysis`, `Stop`, `Critical Point`, `Why not X?`, `Best line`, `Clear Refutation`) zijn **nooit** volrood of volgroen. Houd het knopvlak rustig neutraal (`secondary`/`ghost`) en plaats een eventuele statusindicatie hooguit op een subtiele `6px` dot (`statusDot`) of een `12px` icoon; `danger` toont pas bij hover/focus een subtiele rode tint.
  3. **Nul Bruin- of Web-App-Kleurlekken:** Schrijf nooit meer losse Warm Espresso hex-waarden (`#241F18`, `#181512`, `#231D15`, `#B38446`, `#1D2D22`, `#2E1A19`, `#2D2314`) in componenten. Alle oppervlakken, randen en teksten gebruiken `var(--sh-bg-*)`, `var(--sh-border-*)` en `var(--sh-text-*)`, en waarschuwingstokens in koele thema's (`Cool Midnight`) gebruiken koele leisteentinten i.p.v. warm bruin.
  4. **Verplaatsbare Werkbank-Strips & Actuele PDF-Branding:** Hulppanelen zoals `LiveBroadcastStrip` mogen de gebruiker nooit opsluiten in een onverplaatsbare balk, maar zijn vrij naar Boven / Rechts / Onder / Links te plaatsen met een directe, rechts uitgelijnde sluitknop. PDF-dossiers dragen altijd de actuele **Shamata**-merknaam en het actuele merkzegel (zonder verouderde `Shamata Chess Studio`-koptekst).
  5. **Analyseproza op GM-Secondantniveau:** Automatisch commentaar (`broadcastAnalysis.ts` en `shamataStory.ts`) herhaalt nooit statische sjabloonzinnen en injecteert geen ruwe `(78/100)`-getallen in lopende zinnen, maar baseert zich op echte `(EvalBefore → EvalAfter)`-toestandsovergangen, `winLoss`-ranking, concrete 3–5 ply SAN-varianten en deterministische `positionTelemetry` / `gmMetrics`-schaakmotieven.
  6. **Spoilervrije Trainingsbalken & `1280×720` Bordbreedte-Budget (`v2.1`):**
     - Inline actiebalken onder het schaakbord (`FirstYourPlanBar`: `40px`, `FsrsOverrideBar`: `32px`) reserveren hun exacte hoogte via `extraBottomBarHeight` in `computeResponsiveBoardSize` (`boardLayout.ts`), zodat het bord nooit onder het paneel clipt op `1280×720`.
     - Koppel responsieve labels binnen een bordbalk altijd aan de gemeten **bordbreedte** (`width < 520`), nooit aan een `window`-mediaquery (`min-[760px]:`), en houd de zetreferentie (`2. f3?`) `shrink-0` zodat denk-tags de prompt niet naar `0px` drukken.
     - Tijdens `evalSpoilerLocked` draagt `[data-eval-bar="true"]` `data-spoiler-locked="true"` + `aria-hidden="true"` en bevat de DOM **nul** numerieke `cp`-scores; *360 Decision Drill* toont altijd een uniforme neutrale header (`360 Decision Drill · Stelling k/N`) zonder *"Tactiek"*/*"Rustig"*-spoiler.
  7. **APCA Dual Contrast Gate, Stephen Few Bullet Charts & Editorial FAN PDF (`v2.2`):**
     - **APCA-W3 `0.0.98G-4g` + WCAG AA:** Handhaaf naast WCAG `>= 4.5:1` ook APCA `|Lc| >= 75` voor primaire tekst (`--sh-text-primary` op panel/surface) en `|Lc| >= 60` voor secundaire, accent- en statustekst (`--sh-accent-text`, `--sh-status-*`). Kalibreerde `dark_cool --sh-accent-text` naar `#8CC0F0` (van `Lc 58.6`).
     - **Geen Radar Charts (`StyleErrorReportPanel.tsx`):** Gebruik horizontale Stephen Few Bullet Charts (`0..100%`) met Wilson 95%-whiskers, peer-referentiestreepje en 3-traps dimming; optionele *Jij vs. Tegenstander* vergelijking gebruikt Okabe-Ito (`#E69F00` volle staaf vs. `#0072B2` open ruit-marker) zodat kleur én vorm redundant coderen. Elke `3×2` Fase×Klok heatmap-cel toont een expliciete `Accuracy%` tekstwaarde (`>= 4.5:1`).
     - **Chromium 136 Route B A4-PDF (`electron/pdfOptions.ts`, `pdfPrintTheme.ts`):** Combineer `displayHeaderFooter: true` en `preferCSSPageSize: false` met alle 16 `@page` margin-boxes op `content: none !important;` voor exact `Pagina X / Y` zonder spook-voetteksten; inline `<symbol>`/`<use>` SVG-FAN krijgt altijd een verborgen `.fan-copy` span (`width: 0.01px; opacity: 0`) zodat `Ctrl+F` gewone SAN (`Nf3`) vindt.

## 18. E-Board Overlays, `--sh-accent-text` vs `--sh-accent`, `data-board-square` Bypass & Modal-on-Modal Regels (`v2.3.0-rc.1`)
- **Canonieke Bord-Overlay Matrix (`<svg data-testid="eboard-overlay-layer">` op `z-[18]`):**
  - Verlaag `isDragHoverTarget` naar `z-[5]`, houd `board-arrows-layer` / `refutation-arrows-layer` op `z-10`, en plaats `<svg data-testid="eboard-overlay-layer">` op `z-[18]` (onder Promotion Chooser `z-30` en zwevende pills `z-40`).
  - Gebruik Okabe-Ito-kleuren met `#141312` contrast-halo over alle 10 bordthema's en houd top-right badges (`+`, `×`, `⇄`) vrij van `inside` coördinaten: `missing` (`#E69F00`, gestreept + bestaand stuk gedimd `opacity: 0.42`, `saturate(0.22)` — nooit dubbel stuk), `extra` (`#D55E00`, doorgetrokken + diagonale arcering), `wrongPiece` (`#CC79A7`, gestippeld + stuk `0.50`), `engineMove` (`#0072B2`/`#56B4E9`, L-haakjes + dubbel-omlijnde ring + pijl). Verberg zowel `eboard-overlay-layer` als `EBoardActionBar` in **Broadcast Presentation Mode**.
- **`--sh-accent-text` vs. `--shamata-accent` / `--sh-accent` & APCA `|Lc| >= 62`:**
  - Gebruik `--sh-accent-text` (`>= 4.55:1` WCAG én `|Lc| >= 62` APCA in `validateAndClampAccent()`) strikt voor accenttekst, iconen en borders op paneelachtergronden (`ChessBoardPanel` Promotion Overlay `border-[color:var(--sh-accent-text,...)]`); reserveer `--shamata-accent` voor non-text indicatoren (zoals held-square ringen en statusdots). Voeg **0** nieuwe regels toe aan `src/lightTheme.css`.
- **`data-board-square="true"` CSS-Bypass in `EBoardDockPanel` (`src/index.css:121-142`):**
  - De unlayered desktop-buttonregel in `src/index.css` overschrijft knop-padding/achtergrond tenzij de knop `[data-board-square]` draagt. Alle 64 simulatorcellen in `EBoardDockPanel.tsx` moeten `data-board-square="true"` hebben binnen ARIA `role="grid"` (`role="gridcell"` + roving `tabindex`: exact `1× tabIndex={0}`, `63× tabIndex={-1}`), zonder `MiniPreviewBoard.tsx` te hergebruiken.
- **Geen Modal-on-Modal & `0px` Disconnected Chrome:**
  - Render één gedeelde `<EBoardDeviceChooser />`: inline in `EBoardSetupModal` wanneer geopend, en in standalone `EBoardDevicePickerDialog` uitsluitend wanneer `pendingDevicePickerRequest && !isEBoardSetupModalOpen`. `Escape`/Cancel/unmount/window-close roept idempotent `eboardResolveDevicePicker(requestId, "")` aan (`USER_CANCELLED`, `severity: 'info'`).
  - Stapel nooit twee onderste actiebalken: gebruik de exclusieve single-slot multiplexer `EBoardActionBar` (P1, `34 px`, `0 px` bij idle) > `FirstYourPlanBar` (P2, `44 px`) > `FsrsOverrideBar` (P3, `36 px`; `2.5 s` muis/kbd, `5.5 s` bij actief E-Board, pauze bij hover/focus/desync, directe sluiting op `firstPieceLiftMs`).
  - Houd `StudioTopBar` op `0 px` bij disconnected E-Board; toon actief 1 progressieve neutrale pill (`<1340 px` icon + `6 px statusDot`, `>=1340 px` + model/status) die `EBoardStatusPopover` opent; plaats `<EBoardLiveAnnouncer />` (`sr-only`) permanent buiten inklapbare balken met SR/TTS-deduplicatie; en dwing zero-blink (`220 ms` 1-shot settle, `<= 2.0 Hz` LEDs, `Calm LEDs` auto-ON bij `prefers-reduced-motion: reduce`) af.

## 19. Gedeeld `CLASSIFICATION_META`-Contract & Zero-Hex Online Games Tab (`2026-12-24`)
- **Defectklasse (kleurdrift & Light-theme contrast):** `EvalGraphPanel.tsx` (`#D4AF5A`) week af van `MoveTreePanel.tsx` (`CLASSIFICATION_DOT`: `#D4A253`). Daarnaast falen `#5EC2B7` (`~2.1:1`) en `#D4A253` (`~2.3:1`) tegen `#FFFFFF` in Light-thema's.
- **Ontwerpregel:**
  1. Gebruik uitsluitend `src/core/moveClassification.ts` (`CLASSIFICATION_META`) als single source of truth voor classificatiekleur (dark + `lightColor` met `>= 4.5:1` vs `#FFFFFF` en `>= 3:1` vs `#ECEAE6`), vorm en symbool in `MoveTreePanel`, `EvalGraphPanel` en toekomstige bordpenningen (P2).
  2. Nieuwe tabs/formulieren in `DownloadHubModal.tsx` (zoals **Online Games**) gebruiken **0** raw `#hex` of `/opacity` klassen — uitsluitend semantische `--sh-*` / `bg-sh-*` / `text-sh-*` / `border-sh-*` / `var(--shamata-accent)` tokens, ARIA `tablist`/`tab`/`tabpanel`, `aria-live="polite"`, `role="alert"` en gelaagde `Escape` (annuleert eerst actieve fetch).
  3. **Studio-Penning (`ChessBoardPanel.tsx`, P2):** Standaard **AAN** (`SHOW_BOARD_MOVE_BADGE !== 'false'`), met fallback op klassieke NAG's (`4/2/6/3/1`) wanneer `node.classification` ontbreekt, strikt `pointer-events-none` op `z-[8]` binnen `top-[2%] right-[2%]` van `lastMove.to`, gecentreerde SVG `<polygon>`-ster voor `best` (geen asymmetrische Unicode `★`), instant render (0 flikker-animatie bij `ArrowLeft`/`ArrowRight`), auto-hide bij `hasActiveRefutation`, `blindCalcMode`, `evalSpoilerLocked` en **Broadcast Presentation Mode**, togglebaar in het `Board`-menu, Appearance-menu en Command Palette, met dubbele `>= 4.5:1` contrast-check op `#FFFFFF` en `#ECEAE6`.
