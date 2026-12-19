---
name: interaction-motion
description: Audit and refine Shamata chessboard drag/click interactions, right-click arrows, promotion flow, ResizeObserver fluidity, and Web Audio piece sounds in soundEffects.ts and lichessBotSound.ts.
---

# Shamata Interaction & Motion Workflow (`interaction-motion`)

Volg deze workflow bij het auditen, ontwerpen of verfijnen van bord-interacties, rechtsklik-pijlen, promotie-overlays, `ResizeObserver`-beweging of Web Audio feedback in de **Shamata Chess App**.

## 1. Pre-Audit & Code-Trace
1. Lees altijd eerst:
   - `.agents/skills/visual-designer/design-memory.json` (met name `01-board-materials-and-pieces` en `07-sparring-match-and-bot-panels`)
   - `.agents/skills/visual-designer/DESIGN_PLAYBOOK.md`
   - `CHANGELOG.md`
2. Inspecteer de exacte interactie- en audiobestanden:
   - `src/components/ChessBoardPanel.tsx` (drag threshold `dist >= 4`, `getSquareAtClientPoint`, `pendingPromotion`, `rightDragFrom` / `rightDragCurrent`, `ResizeObserver`)
   - `src/core/studioModeGuards.ts` (`computeBoardInteractionState`)
   - `src/components/MiniPreviewBoard.tsx` & `src/components/MultiEnginePanel.tsx` (hover-previews)
   - `src/core/soundEffects.ts` (`playChessSound`, pre-warming van `.ogg` samples uit `src/assets/sounds/`)
   - `src/core/lichessBotSound.ts` (`computeLichessBotSoundAction`, `resolveFollowedBotEvalCp`)
3. Kies het missie-profiel (`board-ergonomics-audit`, `audio-sync-audit` of `motion-and-resize-audit`) en formuleer minimaal 3 concrete hypotheses (bijv. zwevende drag-state bij FEN-wissel, pijl-toggle bij `flipped`, of dubbele bot-audio).

## 2. Interactie-, Timing- & Audio-Checklist
1. **Klik vs. Drag Precisie:**
   - Controleer dat `< 4px` pointer-verplaatsing als klikselectie / click-to-move werkt en `>= 4px` een gecentreerde sleepactie start zonder cursor-offset op zowel normaal als omgekeerd (`flipped`) bord.
   - Verifieer `useEffect` opschoning op `pointerup`, `pointercancel`, `blur` en `[fen]`-wijzigingen (`setDragging(null)`, `setPendingPromotion(null)`).
2. **Promotie & Legale Zet-Indicatoren:**
   - Controleer `pendingPromotion` op randrijen en sluitgedrag bij klik naast het menu of Escape-toets, plus zichtbaarheid van `legalMoveStyle` (`dots`, `ring`, `subtle`).
3. **Rechtsklik-Pijlen & Veldmarkeringen:**
   - Verifieer dat `rightDragFrom === targetSq` een veldmarkering togglet en `rightDragFrom !== targetSq` een pijl toevoegt/verwijdert via `onUpdateUserShapes`, zonder browser contextmenu-lekkage.
   - Controleer dat `canInteractMove === false` tijdens Sparring-denken, Engine Match of Lichess Bot live het bord zuiver lockt zonder dode pointer-states.
4. **ResizeObserver & Motion:**
   - Controleer dat `boardSize` altijd `Math.floor(... / 8) * 8` (minimum `248`) blijft tijdens Dockview-resizes op `1280×720` en `1400×900`, en dat `MiniPreviewBoard` hover-previews geen layout-jank of scrollsprongen veroorzaken.
5. **Web Audio & Bot-Synchronisatie:**
   - Verifieer `playChessSound` voor alle 7 `ChessSoundKind` waarden (`move`, `capture`, `castle`, `check`, `promote`, `gameEnd`, `illegal`) en fallback naar `HTMLAudioElement`.
   - Verifieer `computeLichessBotSoundAction` en `getSoundKindForSan`: 0 dubbele triggers per zet, direct dempen bij `soundEnabled === false` of buiten `lichess-bot`, en correct `gameEnd`-signaal.

## 3. Anti-Patterns om te Vermijden
- Globale `window` pointer-listeners achterlaten zonder `pointercancel`/`blur`-cleanup.
- Drag-coördinaten cachen zonder actuele `getBoundingClientRect()` of `flipped`-spiegeling.
- Audio triggeren zonder deduplicatie op `gameId` + `moveCount` of zonder visueel alternatief.
- `boardSize` niet afronden op veelvouden van 8.

## 4. Meetbare Acceptatiecriteria & Kwaliteitspoort
- **Pointer-betrouwbaarheid:** `0` achterblijvende drag-overlays of gebroken promotie-popups bij snelle clicks, `flipped` wissel of plotselinge `fen`-update.
- **Pixel-alignment:** `boardSize % 8 === 0` en `boardSize >= 248` bij elke Dockview-resize.
- **Audio-hygiëne:** `0` dubbele sound-events; `0` geluid bij gedempte of niet-actieve modus.
- Verplichte checks bij codewijzigingen:
  - `.\node_modules\.bin\tsc.cmd --noEmit`
  - `.\node_modules\.bin\tsc.cmd -p tsconfig.electron.json --noEmit`
  - `.\node_modules\.bin\tsc.cmd -p tsconfig.e2e.json --noEmit`
  - `npm.cmd run build`
  - `npm.cmd test` (inclusief `lichessBotHardening.test.ts`, `studioModeMatrix.test.ts`, `shamata.test.ts`)
  - E2E-verificatie (`01-board-and-sparring.spec.ts`, `04-lichess-bot.spec.ts`) via `shamata-design-qa` / `shamata-bug-hunter`.
  - **Nooit automatisch naar GitHub pushen of taggen.**

## 5. "1 Gezamenlijk Shamata Team" Handoff & Zelfverbetering
- **Naar `shamata-visual-designer`:** Stem `pieceShadow`, `pieceScale` en hover-contrasten af.
- **Naar `shamata-accessibility`:** Borg toetsenbord-navigatie (`ArrowLeft`/`ArrowRight`, `Escape`, focus-states) en visuele alternatieven voor elk geluidssignaal.
- **Naar `shamata-product-designer` & `shamata-chess-domain-expert`:** Stem `computeBoardInteractionState` lock-feedback en schaakregels (`getStandardLegalTargets`) af.
- **Naar `shamata-bug-hunter`:** Draag reproduceerbare pointer-race, drag-lock of audio-duplicatie hypotheses direct over voor E2E-regressietests.
- **Naar `shamata-design-qa`, `shamata-design-lead` & `shamata-app-pm`:** Rapporteer interactie-acceptatiecriteria en werk `DESIGN_PLAYBOOK.md` + `design-memory.json` bij.
