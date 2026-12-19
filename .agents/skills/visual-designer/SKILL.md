---
name: visual-designer
description: Run autonomous screenshot-driven Chess UI/UX and material design audits on Shamata Chess App across all 8 studio themes, board reliefs, Staunton pieces, MoveTree notation, and 1280x720/1400x900 layouts, refining visual polish and updating design memory.
---

# Shamata Visual Designer Workflow

Volg deze workflow wanneer de gebruiker, `shamata-app-pm` of een design-taak een visuele review, theming-audit of UI-polijstslag start op de **Shamata Chess App**.

## 1. Verplichte Pre-Audit Loop (Zelflerend Startpunt)
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (visuele dekking & diepte `L0`–`L3` per domein)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md` (geleerde visuele defectklassen & materiaaleisen)
   - `CHANGELOG.md` (recent gewijzigde UI-componenten en thema's)
2. Kies het visuele domein met de laagste diepte (`L0`/`L1`) of de meest recente UI-wijziging en formuleer **minimaal 3 concrete visuele/ergonomische hypotheses** (bijv. Light-theme contrast in een nieuw modal, `feTurbulence` tegelnaad, of `1280×720` truncation in een 2-koloms kaart).
3. Zorg dat de build actueel is voordat Playwright Electron start (`npm.cmd run build`).

## 2. Laag 1 — Deterministische Token-, CSS- & Layout-Controles
- **Theme & Token Contracten:** Draai `npm.cmd test` (inclusief `themePresets.test.ts` en `moveTreeOverhaul.test.ts`).
- **Light Theme & Accent Coverage Check:** Controleer gewijzigde JSX/TSX-componenten op nieuwe `bg-[#...]`, `border-[#...]`, `text-[#...]` of `/opacity`-suffixes en verifieer tegen `src/lightTheme.css` en `src/index.css`.
- **Overflow Audit:** Controleer via `launchShamata` + `auditLayoutOverflow()` dat knoppen, tabs (`.dv-tab`), toolbars en scrollcontainers geen `scrollWidth > clientWidth + 2` vertonen op `1280×720` en `1400×900`.

## 3. Laag 2 — Autonome Critique-Screenshot-Refine Loop
Voer de echte visuele inspectie uit met Playwright Electron (`tests/e2e/fixtures/electronApp.ts`):

1. **Capture (Dark & Light Matrix):**
   - Sla screenshots op in `test-results/visual-designer/<timestamp>/` (zodat de werkboom schoon blijft en beelden direct inspecteerbaar zijn).
   - Vang minimaal:
     - Hoofdscherm (`1280×720` en `1400×900`) in **Warm Dark** (`dark`), **Warm Light** (`light`), en de doel-varianten (`dark_cool`, `dark_forest`, `dark_burgundy`, `dark_oled`, `light_cool`, `light_sage`) + `data-custom-accent="true"`.
     - **Bord & Materialen:** `wood`, `marble`, `slate`, `linen`, `newspaper` met representatieve stuksets (`atelier`, `staunty`, `royal_wood`, `ink_print`) en frames (`classic`, `beveled`, `gold`).
     - **Move Tree & Notatie:** Spel met commentaar (`.move-note`), NAG's (`!`, `!!`, `?`, `?!`), meerdere variatieniveaus, en zowel ingeschakelde als uitgeschakelde Evals/Clocks.
     - **Doel-panel / Modal:** Het geselecteerde `design-memory.json` domein in open toestand.
2. **Inspect (`read_file` op PNG's):**
   - Open **elke** gemaakte screenshot met `read_file` en beoordeel objectief op:
     - *Materialiteit & Bordcontrast:* Natuurlijke SVG-nerf/adering zonder rechte gradient-strepen, duidelijke scheiding tussen lichte/donkere stukken en lichte/donkere velden, leesbare coördinaten, geen zichtbare tile-sprongen.
     - *Notatie & Leesbaarheid:* Rustig 2-koloms ritme (`tabular-nums`), heldere selectie-highlight, goed gescheiden `.move-note` blokken, nul `[%eval]`/`[%clk]` ruis.
     - *Thema-coherentie:* Geen "zwarte eilanden" of verbleekte tekst in Light-thema's, consistente accentkleur (inclusief custom accent), bijpassende `[data-eval-bar="true"]` en `titleBarOverlay`.
     - *Dichtheid & Clipping:* Voldoende ademruimte, geen afgeknipte labels, nette `min-w-0` / `truncate`, geen overlappende Dockview-headers.
3. **Critique -> Fix/Propose -> Re-capture -> Verify:**
   - In `critique-only`: documenteer elke bevinding met ernst (`VD-High`, `VD-Medium`, `VD-Polish`), exacte screenshot-referentie en concreet voorstel (bestand + CSS/TSX-richting).
   - In `critique-and-polish`: pas de CSS/component-polijst gericht toe, draai `npm.cmd run build`, maak de screenshots **opnieuw** op exact dezelfde viewports/thema's, open de nieuwe PNG's met `read_file` en bevestig dat de fout weg is zonder regressie in andere thema's.
   - Sluit af met de volledige kwaliteitspoort (`tsc --noEmit`, `tsc -p tsconfig.electron.json --noEmit`, `tsc -p tsconfig.e2e.json --noEmit`, `npm.cmd run build`, `npm.cmd test`).

## 4. Verplichte Post-Audit Loop & PM-Handoff
1. Werk `.agents/skills/visual-designer/design-memory.json` bij met het nieuwe diepteniveau (`L0`→`L3`), nieuwe `nextLeads`, `lastAuditedAt` en een feitelijke `lastSummary`.
2. Vertaal elke nieuw ontdekte visuele defectklasse (bijv. een nieuwe CSS-shorthand reset of ongemapte tone-override) naar een herbruikbare regel in `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.
3. Schrijf het auditverslag in `test-results/visual-designer/<timestamp>/critique.md` (met verwijzingen naar de PNG-paden) en geef een beknopte samenvatting met aanbevolen vervolgstappen door aan `shamata-app-pm`.
