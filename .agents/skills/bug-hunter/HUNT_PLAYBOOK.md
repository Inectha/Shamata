# Shamata Bug Hunter — Geleerde Faalpatronen & Jacht-Playbook

Dit playbook vertaalt concrete bugs uit eerdere sessies naar **herbruikbare jachtregels**. Elke nieuwe bug die wordt gevonden, wordt hier als patroon toegevoegd en actief toegepast op *andere* features.

---

## 1. Cross-Mode Unlock & State-Lekkage (`v1.2.4`-klasse)
- **Bronbug:** `DockBoardPanel` (`canMove`) bleef gelockt na afloop van Sparring; workspace-switches buiten `transitionStudioMode` lieten `playSession` of `activeDrill` hangen.
- **Jachtregel:** Voor **elke** modus met eigen sessiestate (Sparring, Drill, Engine Match, Horizon, Batch Review, Lichess Bot):
  1. Start de modus, rond af óf breek halverwege af.
  2. Wissel via *alle* paden (`StudioTopBar`, `CommandPaletteModal`, modal-launchers) naar een andere modus.
  3. Verifieer dat zetten op het bord (`canMove`) en live analyse direct werken zonder herstart.

## 2. Windows Child-Processen & Console-Lekken (`v1.2.4` Updater-klasse)
- **Bronbug:** `Win32_Process.Create` zonder `Win32_ProcessStartup` (`ShowWindow = 0`) opende op Windows 11 een leeg zwart Windows Terminal-venster zonder voortgang dat na afloop open bleef staan.
- **Jachtregel:** Controleer voor **elk** extern Windows-proces (`updater.ts`, `uciManager.ts`, `shell`):
  - Wordt het vensterloos gelanceerd (`windowsHide: true` of `ShowWindow = 0`)?
  - Is er zichtbare voortgangsfeedback voor de gebruiker bij acties > 3s?
  - Sluit het proces netjes af (`exit 0`, geen orphaned `shamata.exe` of terminal-tabs)?

## 3. OS-Pad & Omgevingsafhankelijkheden (`files:exportPdf` / `savePgn` baseline-vangst)
- **Bronbug:** `app.getPath('documents')` gooide `"Failed to get 'documents' path"` in een geïsoleerde/sandbox-omgeving, waardoor PDF-export en PGN-opslaan direct faalden.
- **Jachtregel:** Controleer alle `app.getPath(...)` aanroepen (`documents`, `downloads`, `desktop`, `userData`) op veilige try/catch fallbacks naar `home` of `os.tmpdir()`.

## 4. Modal Overlays & Pointer-Interceptie
- **Bronbug:** `WelcomeModal` (`div.fixed.inset-0.z-50`) onderschept alle pointer-events totdat hij expliciet via backdrop of knop wordt gesloten.
- **Jachtregel:** Test bij elke modal of `Escape`, backdrop-klik en focus-trap consistent werken en geen onderliggende UI-acties stil blokkeren.

## 5. Offline & URL-Match Precisie
- **Bronbug:** `isBotLiveOnBoard` matchte te breed op `lichess.org/` URL's i.p.v. op het actieve `gameId`; `lichessBot.ts` had een tweede hardcoded URL buiten `LICHESS_BASE`.
- **Jachtregel:** Test ID-matching altijd met een negatief voorbeeld (ander `gameId` op hetzelfde domein) en controleer nieuwe netwerkcalls op centrale URL-configuratie.

## 6. Dubbele `window` Keydown-Listeners in Modals
- **Bronbug:** `RepertoireStudioModal.tsx` (`r. 88–101`) sluit een interne sub-state op `Escape` zonder `e.stopPropagation()`, waardoor de globale `Escape`-listener in `App.tsx` (`r. 3559`) tegelijk de hele modal sluit.
- **Jachtregel:** Controleer bij elke modal met interne `Escape`/pijltjes-afhandeling dat `e.stopPropagation()` wordt aangeroepen wanneer een sub-actie wordt geannuleerd.

## 7. Dockview Sub-Panel i18n & Layout-Restore Registratie
- **Bronbug:** Extra Dockview sub-tabs (`lichessBotAccount`, `lichessBotSettings` in `App.tsx` `r. 1851–1862`) ontbreken in de `[lang]`-titel-updater (`r. 1646`) en custom layout restore (`r. 1916`).
- **Jachtregel:** Test een live `NL ↔ EN` taalwissel in *elke* workspace en controleer dat alle zichtbare én achtergrond-tabtitels meevertalen.

## 8. Theme Studio & CSS Variable Scope-Lekken (`accentColor` / contrast / drawer-layout / specificity)
- **Bronbug:**
  - `accentColor` (`--shamata-accent`) werkte alleen in `data-tone="cool"`, en na toevoeging van `data-custom-accent="true"` verloor de selector `(0,1,1)` het van `html[data-theme][data-tone]` `(0,2,1)` in 4 van de 8 thema's.
  - `lightTheme.css` remapt alleen exacte utility-classes zonder opacity-suffix (`bg-[#1B1A18]/98` en `bg-[#161514]/90` bleven pikzwart in alle 3 lichte thema's!), en inline `style={{ color }}` op `.nag-glyph` en `WelcomeModal` hero-klassen zakten onder `3.0:1` in Light Studio.
- **Jachtregel:** Gebruik voor globale accent-overrides altijd minstens `html[data-theme][data-tone][data-custom-accent="true"]` specificity, vermijd `/opacity`-suffixes op achtergronden en inline `style={{ color }}` op semantische glyphs zonder `lightTheme.css`-override, en toets alle 8 thema's + `WelcomeModal` via `09-visual-themes-and-contrast.spec.ts`.

## 9. JSON Config Portability & Untrusted Array/Path Sanitization (`LichessBotPanel` v1.5.1)
- **Bronbug:** `parseImportedLichessBotConfigJson` moest niet-object JSON (`"123"`, `null`, `[]`) weigeren, `whitelist`/`blacklist` als `string[]` afdwingen tegen `.join()` crashes, en machine-gebonden paden (`engineId`, `enginePath`, `syzygyPath`) strippen zodat community-configs nooit de lokale UCI-engine overschrijven.
- **Jachtregel:** Test elke JSON-import altijd met een JSON-array (`[]`), ongeldige typen in string-arrays, extreme getallen (`threads: 9999`), en controleer dat lokale executable-paden in state onaangetast blijven.

## 10. `1280×720` Bord-Footer Wrapping & Sandbox External-Engine Guards (`v1.5.1` Grill)
- **Bronbug:** Bij smalle bordkolommen op `1280×720` wikkelt `"Starting Position / Study"` onder het bord tot 3 regels tegen de `<` navigatieknop, en `shamata.test.ts` spawnt externe engines in `C:\Aquarium2021\Data\Engines` als de map bestaat — wat in geïsoleerde/sandbox-omgevingen fout gaat.
- **Jachtregel:** Controleer bij `1280×720` screenshot-audits expliciet op tekst-overlap rond smalle flex-rijen (niet alleen `scrollWidth > clientWidth`), en vang externe OS-paden in unit tests af met schone skip/fallback-guards.

## 11. `chessops` Default-Headers Val & Niet-gekoppelde State (`v1.5.3` L3-jacht)
- **Bronbugs:**
  - `chessops/pgn` `parsePgn()` retourneert nooit `[]` en vult altijd 7 standaardheaders (`size === 7`) bij corrupte tekst of onparseerbare zetten (`1. Zzz9 Qqx8`), waardoor `importPgnToTree` een leeg spel teruggaf en het bord leegveegde.
  - `PlaySparPanel` had complete SPRT-state (`matchSprtEnabled`, `matchSprt`), maar zonder zichtbare checkboxes of badge-JSX (`dead state`), en `BOARD_THEMES[id]` crashte React volledig bij een ongeldige `localStorage`-sleutel (`Cannot read properties of undefined (reading 'border')`).
  - `databaseEngine`/`polyglotBook`/`downloadHub` schreven tijdens E2E naar `os.homedir()` (`~/.shamata-*`), wat echte gebruikersdata bevuilde en in geïsoleerde runs `EPERM` op `.v3.tmp` gaf.
- **Jachtregels:**
  1. Verifieer bij elke PGN-import dat expliciete `[Key "Val"]` headers én resterende non-comment move tokens op geldige SAN-nodes gecontroleerd worden (`pgnRoundTrip.test.ts` + `06-windows-pgn-and-pdf.spec.ts`).
  2. Verifieer bij elke feature-flag/state in panels dat zowel de input-controls als de live output-badges (`data-testid="match-sprt-toggle"`, `engine-match-sprt`) end-to-end gerenderd worden.
  3. Valideer elke `localStorage` lookup-key (`VALID_BOARD_THEMES`, `VALID_PIECE_SETS`, `VALID_UI_THEMES`) met fallback `?? default`, en isoleer E2E-opslag via `app.getPath('userData')` + PID-unieke `.tmp`-bestandsnamen.

## 12. Blinde Vlek op Achtergrond-Tabs & Off-Palette Tag-Lekken (`v2.0.0` Bot Studio & Engine Match Lek)
- **Bronbugs:**
  - `LichessBotPanel.tsx` (`ONLINE · LIVE STREAM`, `HUMAN`, `W/D/L`, logs) en `PlaySparPanel.tsx` (`Engine Match` sub-tab: `Contender B` in felblauw `#93C5FD`, `RATED`/`RUNNING`/`PASS H1` in felgroen, `FAIL H0` in felrood) en andere sub-panelen/modals behielden hardcoded groen/rood/blauw tags die uit de toon vielen, omdat eerdere hunts alleen de standaard zichtbare tabs per pillar bekeken.
  - `ChessBoardPanel.tsx` Side-Rail (`renderPlayerStrip(..., true)`) knipte het actieve beurtbolletje (`ring-2`) af door `overflow-hidden` zonder `pl-1 py-0.5`.
- **Jachtregel (Verplichte All-Panel Coverage Gate):**
  1. Een bughunt of pre-release audit is **nooit** compleet als alleen de actieve default-tabs zijn bekeken: klik **alle 14 Dockview-panelen** (inclusief achtergrond-tabs als `Engine Match` en alle `Lichess Bot Studio` sub-tabs) én alle kernmodals daadwerkelijk open.
  2. Controleer elk paneel op hardcoded off-palette hexes (`#9AD0A7`, `#F4A6A1`, `#93C5FD`, `#182B1E`, `#2E1917`, etc.) en verifieer dat tags/labels uitsluitend `--sh-bg-elevated`, `--sh-border-strong`, `--sh-text-*` of `--sh-accent-text` gebruiken (en `--sh-status-danger-*` alleen voor echte fouten/waarschuwingen).
  3. Controleer bij elke nieuwe layout-variant (zoals `Side-Rail`) expliciet `ring-2` / `outline` randen binnen `overflow-hidden` containers op clipping.

## 13. E-Board Fysieke FSM, Desync, Spoiler-Lock, Device-Picker Race & Loopback SSRF (`v2.3.0-rc.1`)
- **Brondefectklassen (WP0 + E-Board Architectuur):**
  1. **Fysieke Bord-Transients & Speciale Zetten (`stateMachine.ts`):** Een opgetild stuk (`PIECE_LIFTED`) is nog géén `DESYNC_CONFLICT`; de `0–800 ms` stille transient onderdrukt audio/fout-UI tijdens schuivende slagen. `AMBIGUOUS_ROOK_OR_CASTLE` (`1500 ms`) normaliseert `e1h1→e1g1` roklades; `PENDING_CASTLING`/`PENDING_EN_PASSANT` gebruiken `6000 ms` watchdogs; `PENDING_PROMOTION_SWAP` (`1200–1500 ms`) detecteert omgekeerde-toren `null` (PR) met `confirm-minor-rook`; `SO`-borden controleren rij `1–2` vs `7–8` vóór `1. Nf3`; en een SO-bord promotie-`Escape` herstelt naar `AWAITING_PHYSICAL_SYNC` zonder spookpion.
  2. **Centrale Spoiler-Lock Lekken (`studioModeGuards.ts`):** Losse checks in `StudioDockPanels`, `UnifiedInsightPanel`, `ChessBoardPanel` en E-Board LEDs lieten `hintArrow`, `threatArrow`, `refutationArrows` of `hint`/`eval` LEDs doorlekken tijdens ononthulde `360 Decision Drill`, `SRS Drill`, `FirstYourPlan` of `BlindCalc`. Alles moet via `computeSpoilerLockState()` inclusief `allowedLedIntents` lopen.
  3. **Device-Picker Modal-on-Modal & Hangende Electron Callback (`eboardBridge.ts`, `EBoardDeviceChooser.tsx`):** Als `select-hid-device` stil `deviceList[0]` pakt of een unmount/Escape zonder `eboardResolveDevicePicker(requestId, "")` eindigt, hangt de Electron-sessie of verschijnt een modal-op-modal. Verifieer altijd dat `<EBoardDeviceChooser />` exclusief op één plek rendert (`EBoardSetupModal` vs `EBoardDevicePickerDialog`) en Escape/unmount/window-close idempotent `""` terugstuurt (`USER_CANCELLED`).
  4. **Loopback SSRF & Broadcast Re-parse (`eboardBridge.ts`, `dgtLiveChessAdapter.ts`, `useLiveBroadcast.ts`):** Niet-loopback LiveChess-URL's (of userinfo-URL's) moeten falen zonder socket-open; LiveChess klokticks updaten `liveClocksByGameId` zonder 1s PGN-herparse (`[%clk]` alleen bij zetcommit), en `MockLiveChess` glitch-frames worden door Shadow-Sync `G` gefilterd.
  5. **Sparring-klok, Repertoire-promotie & `[fen]`-pijlen (WP0):** Pauzeer sparring-klokken tijdens `pendingCoachAlert` én fysieke bord-sync, geef `extractPromotionFromUci(oppChild.uci)` mee bij repertoire-tegenzet, en reset `rightDragFrom`/`rightDragCurrent` bij `[fen]`-wissel.
- **Jachtregel:** Test elke wijziging aan `eboard/`, `ChessBoardPanel`, `useSparringAndMatch` of `useRepertoireWorkflow` tegen `stateMachine.test.ts`, `eboardBridge.test.ts`, `themeContrastAndTokens.test.ts` (recursieve `src/components/` scan), en `16-eboard-simulator-and-livechess.spec.ts`.

