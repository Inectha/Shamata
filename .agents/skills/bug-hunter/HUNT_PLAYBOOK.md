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
  - `lightTheme.css` remapt alleen exacte utility-classes zonder opacity-suffix (`bg-[#1B1A18]/98` en `bg-[#161514]/90` bleven pikzwart in alle 3 lichte thema's!).
- **Jachtregel:** Gebruik voor globale accent-overrides altijd minstens `html[data-theme][data-tone][data-custom-accent="true"]` specificity, en vermijd opacity-suffixes (`/90`, `/98`) op achtergrond-classes die door `lightTheme.css` geremapt moeten worden.

