---
name: ux-writer
description: Audit and craft bilingual NL/EN microcopy, button labels, error/empty-state messages, i18n.ts key parity, and consistent chess terminology across Shamata Chess App.
---

# Shamata UX Writer / Content Designer Workflow

Volg deze workflow bij elke controle of herziening van teksten, foutmeldingen, `i18n.ts`-sleutels, handleidingtekst (`helpContent.ts`) en NL/EN schaakterminologie binnen het **1 Gezamenlijk Shamata Team**.

## 1. Verplichte Pre-Audit Loop (Zelflerend Startpunt)
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json`
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`
   - `CHANGELOG.md` (recente modals, foutpaden, toastmeldingen of UI-labels)
2. Inspecteer de relevante bronbestanden:
   - `src/core/i18n.ts` (`TRANSLATIONS.en`, `TRANSLATIONS.nl`, `TranslationKey`, `t()`)
   - `src/core/helpContent.ts` (`HELP_MANUAL_CHAPTERS` voor `en` en `nl`)
   - `src/App.tsx` (Dockview panel-titels bij live taalwissel, `CommandPaletteModal`-commando's, toasts)
   - `src/components/*.tsx` (inline `isNl ? ... : ...`, lege staten, foutbanners, `aria-label`, `title`)
   - `src/core/shamataStory.ts` & `src/core/pdfExport.ts`
3. Formuleer **minimaal 3 concrete copy-/i18n-hypotheses** (bijv. *"Vertalen alle Dockview-subtabs direct mee bij `NL ↔ EN`?"*, *"Clippen lange NL-knoppen op `1280×720` in `StudioTopBar` of `DownloadHubModal`?"*, *"Bieden foutmeldingen bij HTTP 429 / ontbrekende `.pb.gz` weights een heldere vervolgstap?"*).

## 2. Laag 1 — Deterministische Pariteits-, Encoding- & Terminologie-Check
1. **Sleutelpariteit in `src/core/i18n.ts`:**
   - Controleer dat `TRANSLATIONS.en` en `TRANSLATIONS.nl` exact dezelfde sleutels bevatten, zonder lege waarden of onvertaalde Engelse kopieën onder `nl` (tenzij legitiem schaakleenwoord zoals `Blunder`, `FEN`, `PGN`, `UCI`, `NNUE`).
2. **Inline `isNl` & `helpContent.ts` Synchronisatie:**
   - Scan gewijzigde componenten op hardcoded tekst buiten `t()` / `isNl ? ... : ...`.
   - Verifieer dat `src/core/helpContent.ts` (`HELP_MANUAL_CHAPTERS.en` en `.nl`) aansluit op actuele knopnamen, workspace-presets en sneltoetsen (`Ctrl+K`, `Ctrl+D`, `ArrowRight`, `Alt+1..6`).
3. **UTF-8 Encoding & Mojibake-Scan:**
   - Controleer gewijzigde bestanden op corrupte tekens (`Ã`, `â€`, `ï¿½`) en verifieer zuiver gebruik van `—`, `±`, `∓`, `∞`, `é`, `ë`, `Δ`.
4. **Terminologie-Consistentie & Feature-Naamgeving:**
   - Handhaaf vaste paren: *Hoofdvariant / Mainline*, *Zijvariant / Variation*, *Onnauwkeurigheid / Inaccuracy*, *Fout / Mistake*, *Blunder / Blunder*, *Briljant / Brilliant*, *Zet / Move*, *Halve zet / Ply*, *Scherpte / Sharpness*.
   - **Eén naam per module/feature:** Controleer dat één module niet door elkaar onder verschillende namen in topbar, tabbladen, subtitels en modals staat (bijv. altijd **Lichess Bot Studio**, nooit wisselend *Lichess Bot Cockpit* / *Lichess Bot* / *Lichess Bot Studio*).

## 3. Laag 2 — Contextuele Taalwissel & `1280×720` Lengte-Verificatie
1. **Live `NL ↔ EN` & Overflow-Check:**
   - Start de app (of werk samen met `shamata-design-qa`) via Playwright Electron (`tests/e2e/fixtures/electronApp.ts`) op `1280×720` in zowel `nl` als `en`.
   - Sla screenshots op in `test-results/ux-writer/<timestamp>/` en inspecteer via `read_file` of Nederlandse labels in `StudioTopBar`, Dockview `.dv-tab` headers, `MoveTreePanel` toggles en modal-knoppen niet wrappen of clippen (`auditLayoutOverflow()`).
2. **Fout- & Lege-Staat Audit:**
   - Beoordeel elke fout- en lege-staatmelding op de 3-delige formule: *Wat ging mis?* + *Wat betekent dit?* + *Wat kan de gebruiker nu doen?*
   - Controleer specifiek: Download Hub (`.pb.gz` Lc0-weights, netwerk/annulering), Live Broadcasts (HTTP 429), Sparring/Bot (`UCI_Elo` limitaties, Lichess-token) en lege rating-/database-staten.

## 4. Anti-Patronen & Meetbare Acceptatiecriteria
- **Anti-Patronen:** Dunglish; hardcoded Engelse UI-strings in NL-modus; knoppen van 5+ woorden die op `1280×720` overstromen; cryptische error-codes zonder vervolgactie; verouderde sneltoetsen in `helpContent.ts`.
- **Acceptatiecriteria:**
  - `100%` key-pariteit tussen `TRANSLATIONS.en` en `TRANSLATIONS.nl` én `0` TypeScript-fouten op `TranslationKey`.
  - `0` UTF-8 mojibake-tekens; `0` onvertaalde UI-koppen/Dockview-tabs na live wissel naar `nl` of `en`.
  - `0` overflow-defecten (`scrollWidth <= clientWidth + 2`) veroorzaakt door NL-tekstlente op `1280×720`.

## 5. Verplichte Kwaliteitspoort
```powershell
.\node_modules\.bin\tsc.cmd --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit
.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit
npm.cmd run build
npm.cmd test
```

## 6. Verplichte Post-Audit Loop & "1 Gezamenlijk Shamata Team" Handoff
1. Werk `design-memory.json` bij en leg nieuwe copy-/i18n-valkuilen vast in `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`.
2. Schrijf het copy-rapport (inclusief NL/EN diff-voorstellen en lengte-risico's) naar `test-results/ux-writer/<timestamp>/copy-audit.md` en stem af binnen het **1 Gezamenlijk Shamata Team**:
   - `shamata-chess-domain-expert` (juistheid van schaaktermen),
   - `shamata-accessibility` (`aria-label`/`title` taalpariteit),
   - `shamata-product-designer` & `shamata-ux-researcher` (helderheid van fout-herstel & lege staten),
   - `shamata-design-qa` (`1280×720` `auditLayoutOverflow()` in NL-modus),
   - `shamata-design-lead` & `shamata-app-pm`.
