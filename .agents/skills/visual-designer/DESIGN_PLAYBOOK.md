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
