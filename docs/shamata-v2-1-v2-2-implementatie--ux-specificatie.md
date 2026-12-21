# Shamata v2.1–v2.2 (Fase 2 & 3) — Implementatie- & UX-Specificatie

> **Doel van dit document:** Zelfstandige technische, architecturale en UX-specificatie voor **Shamata v2.1–v2.2**, direct uitvoerbaar in een engineering-workflow (o.a. Antigravity). Bouwt voort op de reeds gerealiseerde basis in **Shamata v2.0.2** (Electron 36 / Chromium 136 / Node 22.14.0, React 19, TypeScript, Vite, Tailwind CSS v4, Dockview, `chessops`, `Shamata-NNUE 0.2.1` + `SHAMATA_JSON`, `SHDB v3`, 8 `--sh-*` studio-thema's, gedeelde `<Button>`-primitief en `secondantCommentary.ts`).

---

## 0. Harde Randvoorwaarden & Kritische Pre-Flight Checks

### Scope & Productgrenzen

* **100% offline-first:** Geen verplichte cloud-API's, geen lokale LLM (`node-llama-cpp`/GGUF).
* **Behoud van bestaande fundamenten:** Geen OKLCH-themamotor (behoud de 8 handgetunede `--sh-*` studio-thema's), geen Dockview multi-monitor `addPopoutGroup`, geen volledige `actionRegistry.ts`-rewrite.
* **Ergonomie & Toegankelijkheid:** Strak op `1280x720` en `1400x900` (`0px` overflow, *Zero Wall of Data*), kleurblind-veilig in zowel Dark als Light studio-thema's, tweetalig `EN`/`NL` (100% key parity via `i18nParity.test.ts`).

### Twee Kritische Technische & Juridische Randvoorwaarden

1. **`ts-fsrs`-versie vs. Electron 36 (Node 22.14.0):** `ts-fsrs` v6 vereist Node `>= 24.0.0`. Gebruik daarom **`ts-fsrs@^5.4.2`** (volledige FSRS-6-ondersteuning op Node 22 en in de Chromium-renderer), óf implementeer de 21-parameter FSRS-6-formules rechtstreeks in een zero-dependency module gevalideerd tegen `ts-fsrs@5.4.2` golden vectors.
2. **Open-source licentiehygiëne (MIT vs. GPL/AGPL):**
   * `lichess-puzzler` (`cook.py`/`zugzwang.py`) is **AGPL-3.0**. Een directe code-port erft AGPL-3.0; de motiefherkenners in Deel 2 **moeten clean-room** vanuit schaakregels worden geschreven.
   * Toets de bestaande `chessops`-afhankelijkheid (GPL-3.0-or-later) juridisch aan Shamata's MIT-distributielicentie.

---

## Deel 1: `FSRS-6` Schaak-Auto-Grading & Frictieloze Leer-UX

### Trade-offs & Kalibratieprincipes

* Er bestaat geen gepubliceerde academische benchmark voor automatische denktijd-naar-FSRS-rating mapping in schaken; de onderstaande tijdscoëfficiënten zijn rationele startdrempels die via lokale reviewlogs na 200+ reviews per gebruiker getoetst kunnen worden.
* FSRS-6 halveert de voorspelfout van SM-2 op grote datasets (RMSE $0.052$ vs. $0.089$, 20–30% minder herhalingen in simulaties), maar het grootste kalibratierisico is het onterecht toekennen van `Hard` bij een daadwerkelijk vergeten zet. Een foute zet moet daarom **strikt naar `Again`**.

### 1.1 Beslisregels, Formules & Drempels

#### A. FSRS-6 Kernformules & Default-parameters

Gebruik de officiële 21 FSRS-6 default-parameters $w_0 \dots w_{20}$ (o.a. $w_0 = 0.212$, $w_1 = 1.2931$, $w_2 = 2.3065$, $w_3 = 8.2956$, $w_4 = 6.4133$, $w_8 = 1.8722$, $w_9 = 0.1666$, $w_{10} = 0.796$, $w_{20} = 0.1542$):

$$
\text{factor} = 0.9^{-1/w_{20}} - 1 \approx 0.980346
$$

$$
R(t, S) = \left(1 + \text{factor} \cdot \frac{t}{S}\right)^{-w_{20}}, \quad I(S, r) = \frac{S}{\text{factor}} \cdot \left(r^{-1/w_{20}} - 1\right)
$$

* $t$: verstreken dagen sinds laatste review.
* $S \in [0.001, 36500]$: stabiliteit in dagen.
* $r$: doelretentie per hoofdstuk (`0.85` onderhoud, `0.90` standaard, `0.94` toernooivoorbereiding). Blokkeer `> 0.96` met een waarschuwing omdat `0.97` de dagelijkse werklast verdubbelt ($2.02\times$).

#### B. Deterministische Auto-Grading Beslisboom (`Again / Hard / Good / Easy`)

1. **Actieve denktijd & AFK-bescherming:** Meet `activeThinkMs` alleen zolang `document.visibilityState === 'visible'` en het venster focus heeft. Begrens elke inactiviteitssprong zonder aanwijsbeweging op `AFK_CAP_MS = 35000`. Als `wasAfk === true`, mag trage denktijd **nooit** een downgrade naar `Hard` forceren.
2. **Complexiteits-gecorrigeerde richttijd $T_{\text{ref}}$ (in seconden):**

   $$
   T_{\text{ref}}(\text{sharpness}, \text{ply}) = \text{clamp}\!\left(2.5 + 0.06 \cdot \text{sharpness} + 0.12 \cdot \max(0, \text{ply} - 8),\ 2.5,\ 12.0\right)
   $$

   *(Voorbeeld: rustige openingszet op ply 6 met scherpte 15 geeft $3.4\text{ s}$; scherpe tabiya op ply 18 met scherpte 80 geeft $8.5\text{ s}$.)*
3. **Alternatieve goede zet (geen onterechte fout):** Speelt de gebruiker een niet-repertoirezet $m_{\text{alt}}$ met $\Delta\text{Win\%}(m_{\text{alt}}, m_{\text{rep}}) \le 2.5\text{ pp}$ én is de stelling geen geforceerde val (`opp_gap < 120`):
   * Tel dit **niet** als `wrongAttempt` (maximaal 1 keer per kaart per sessie).
   * Pauzeer de denktijdtimer kort, toon inline *"Sterk alternatief — speel jouw repertoirezet"*, en geef bij verdere aarzeling een subtiele bronveld-puls.
   * Een tweede andere niet-repertoirezet telt wél als fout.
4. **Rating-mapping (exact in deze volgorde evalueren):**
   * **`Again (1)`:** `wrongAttempts >= 1` OF `answerRevealed === true` OF `hintLevel >= 2` (doelveld getoond).
   * **`Hard (2)`:** `wrongAttempts === 0` EN (`hintLevel === 1` \[alleen stuk/concept-hint\] OF (`!wasAfk && activeThinkSec > 2.2 * T_ref`)).
   * **`Easy (4)`:** `wrongAttempts === 0` EN `hintLevel === 0` EN `!wasAfk` EN `activeThinkSec <= 0.55 * T_ref` EN `card.reps >= 1` *(gloednieuwe kaarten mogen niet op `Easy` starten om een direct interval van 8.3 dagen na een geluksgok te voorkomen)*.
   * **`Good (3)`:** alle overige foutloze pogingen.
5. **1-klik Override:** Toon gedurende `2.5 s` na de automatische beoordeling (of tot de volgende zet) een rustige monochrome pill-rij `[1 Again] [2 Hard] [3 Good] [4 Easy]` met de auto-keuze subtiel omlijnd, zodat een speler een geluksgok direct met één toets kan corrigeren naar `Hard` of `Again`.

#### C. Veilige Datamigratie `SM-2` naar `FSRS-6` (`memoryStateFromSm2`)

Referentieformule met `sm2_retention = 0.90` ($\text{DECAY} = -w_{20} = -0.1542$):

$$
S_0 = \text{clamp}\!\left(\max(\text{intervalDays}, 0.001),\ 0.001,\ 36500\right)
$$

$$
D_0 = \text{clamp}\!\left(11 - \frac{\text{easeFactor} - 1}{e^{w_8} \cdot S_0^{-w_9} \cdot \left(e^{0.1 \cdot w_{10}} - 1\right)},\ 1,\ 10\right)
$$

| SM-2 staat (`EF`, `interval`) | FSRS-6 `Stability (S)` | FSRS-6 `Difficulty (D)` | Migratiegedrag |
| :--- | :--- | :--- | :--- |
| Nieuwe kaart (`reps = 0`) | `createEmptyCard()` | `createEmptyCard()` | Geen `memoryStateFromSm2` toepassen |
| Moeizame kaart (`1.3`, `1d`) | `1.00 d` | `10.00` | Blijft strak onder hoogste moeilijkheid |
| Lastige kaart (`1.7`, `6d`) | `6.00 d` | `9.25` | Behoudt hoge moeilijkheid zonder ease-hell |
| Gemiddeld jong (`2.5`, `6d`) | `6.00 d` | `7.25` | Realistische start zonder interval-explosie |
| Gemiddeld rijp (`2.5`, `30d`) | `30.00 d` | `6.09` | Behoudt opgebouwde stabiliteit |
| Makkelijk rijp (`2.8`, `90d`) | `90.00 d` | `3.93` | Minder overbodige herhalingen |
| Zeer makkelijk (`3.0`, `180d`) | `180.00 d` | `2.18` | Vloeiende overgang naar lange intervallen |

**Migratie-veiligheidsregels:**

1. Schrijf eerst een ongewijzigde backup `repertoire_srs_sm2_backup_v1.json`.
2. Herplan bestaande vervaldatums (`dueAt`) **niet** in bulk (voorkomt een plotselinge review-lawine; nieuwe FSRS-intervallen gaan pas in bij de eerstvolgende review van elke kaart).
3. Behoud de transpositie-sleutel `tx::side::epd` volledig ongewijzigd.

#### D. Selectieregels voor *Blunder Preventer* & *360 Drill* (\~25% rustige stellingen)

* **Blunder Preventer (2-keuze stelling, \~75% van een 360-sessie):**
  * *Bron:* Eigen partijen in `SHDB v3` of opgeslagen `SHAMATA_JSON`-analyses (`ply 10..70`, niet in reeds besliste stelling: $20\% \le \text{Win\%}(P) \le 85\%$).
  * *Kandidaat Fout (`blunderMove`):* Gespeelde blunder met $\Delta\text{Win\%} \ge 12\text{ pp}$ OF een plausibele `SHAMATA_JSON`-kandidaat met `risk >= 55` en $\Delta\text{Win\%} \ge 10\text{ pp}$ die géén triviaal weggegeven ongedekt stuk op 1 ply zonder dreiging is (filter: `!isTrivialOnePlyHangingDrop`).
  * *Kandidaat Veilig (`safeMove`):* `engine_move` of `human_move` met $\Delta\text{Win\%} \le 3.0\text{ pp}$ en `risk <= 40`.
  * *Anti-spoiler:* Schud volgorde A/B deterministisch op EPD-hash; toon beide opties in identieke neutrale typografie.
* **Rustige controletesten (\~25% van een 360-sessie, 2–3 per 10 opgaven):**
  * *Selectiecriteria:* `sharpness <= 22`, $38\% \le \text{Win\%}(P) \le 62\%$, geen enkel tactisch motief (Deel 2) op `PV1`, én minstens 3 legale zetten binnen $\Delta\text{Win\%} \le 2.5\text{ pp}$ van `PV1`.

### 1.2 UX- & Layoutpatroon voor `1280x720`

1. **"Eerst Jouw Plan" (strikt opt-in, nul vertragende modals):**
   * *Instap:* Na een batchanalyse verschijnt in de balk van `BroadcastAnalysisModal` en boven `EvalGraphPanel` één subtiele secundaire knop: `Oefen 3 keerpunten (zonder spoilers)`. GMs die direct op de grafiek of zettenlijst klikken, zien nooit een pop-up.
   * *In-session layout:* De evaluatiebalk klapt visueel dicht tot een gedimde strook met klein slot-icoon (`Spoilervrij · 1/3`). Direct onder het bord verschijnt één `40px`-actiebalk (geen overlay over het bord):
     * Links: `Zet 24 · Gespeeld: Te1? — Speel jouw verbetering op het bord`
     * Midden (optionele 1-klik denkstap-tags, geen typwerk): `[Dreiging gemist]` `[Plan]` `[Tactiek]` `[Tijdnood]`
     * Rechts: `[Toon analyse →]`
   * *Resultaat (1–2 klikken totaal):* Na de gebruikerszet op het bord opent de evalbalk met 3 compacte kolommen in `UnifiedInsightPanel`: *Gespeeld* (`Te1?`), *Jouw plan* (`Kf1`, $\Delta\text{Win\%}$), *Beste lijn* (`Tfe1!`) + het `SHAMATA_JSON`-archetype + `[+ Voeg toe aan 360-drill]`.
2. **360 Drill & Blunder Preventer:**
   * Uniforme neutrale kop `360 Beslisdrill · Stelling 4/10` (nooit *"Tactiek"* of *"Rustige stelling"* in de titel).
   * Rechterkolom (`380px` breed op `1280x720`):
     * In *Blunder Preventer*-modus: twee identieke neutrale kaarten naast elkaar (`A: 17. Nd5` vs. `B: 17. Be3`), beide ook direct op het bord speelbaar.
     * In *Vrije 360*-modus: bij een rustige controlestelling accepteert het bord elke zet binnen de veilige top-3 ($\Delta\text{Win\%} \le 2.5\text{ pp}$) én biedt een neutrale knop `[Geen directe tactiek — solide verbetering]`.

### 1.3 TypeScript-datastructuren

```ts
export type FsrsRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export interface FsrsCardState {
  key: string; // tx::w::epd of tx::b::epd
  schemaVersion: 2;
  stability: number; // dagen, [0.001..36500]
  difficulty: number; // [1..10]
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: 'new' | 'learning' | 'review' | 'relearning';
  dueAt: number; // epoch ms
  lastReviewAt: number | null;
  migratedFromSm2?: { easeFactor: number; intervalDays: number; migratedAt: number };
}

export interface AutoGradeInput {
  card: FsrsCardState;
  wrongAttempts: number;
  hintLevel: 0 | 1 | 2; // 0=geen, 1=stuk/concept, 2=doelveld
  answerRevealed: boolean;
  activeThinkMs: number;
  wasAfk: boolean;
  sharpness: number; // 0..100 uit SHAMATA_JSON
  ply: number;
  playedAlternativeDeltaWinPct?: number; // gedefinieerd als niet-repertoirezet
  oppGapCp?: number;
}

export interface AutoGradeDecision {
  action: 'retry_good_alternative' | 'grade';
  rating?: FsrsRating;
  referenceThinkSec: number;
  reasonCode:
    | 'wrong_move'
    | 'hint_used'
    | 'slow_recall'
    | 'fast_recall'
    | 'standard_recall'
    | 'good_alt_free_retry';
}

export type ThinkingSkipTag = 'missed_threat' | 'wrong_plan' | 'calculation' | 'time_trouble';

export interface FirstYourPlanItem {
  ply: number;
  fen: string;
  playedUci: string;
  bestUci: string;
  userHypothesisUci?: string;
  skipTag?: ThinkingSkipTag;
  evalSpoilerLocked: boolean;
}

export interface Drill360Item {
  id: string;
  kind: 'blunder_preventer' | 'quiet_control' | 'missed_tactic';
  fen: string;
  sourceGameId?: string;
  sharpness: number;
  choices?: [string, string]; // alleen bij blunder_preventer (geschud)
  acceptedMovesUci: string[]; // bij quiet_control alle zetten met deltaWin% <= 2.5
  blunderMoveUci?: string;
}
```

### 1.4 Acceptatie- & Regressietests

* **Vitest (`repertoireFsrs.test.ts`):**
  1. Golden-vector test voor `memoryStateFromSm2`: verifieer alle 6 rijen uit de migratietabel (marge $\le 0.02$ op `S` en `D`), verifieer dat `reps === 0` altijd `state === 'new'` oplevert en dat extreme invoer (`EF = 1.0`, `EF = 4.0`, `interval = 0`) nooit `NaN`/`Infinity` geeft.
  2. Auto-grading matrix-test (14 scenario's): AFK (`activeThinkMs = 120000, wasAfk = true` $\to$ `Good`), nieuwe kaart snel beantwoord (`reps = 0, t = 0.8s` $\to$ `Good`, niet `Easy`), alternatieve goede zet ($\Delta\text{Win\%} = 1.8$ $\to$ `retry_good_alternative`), en `wrongAttempts = 1` $\to$ altijd `Again`.
  3. 360-session mixer test: over 100 sessies van 12 kaarten ligt het aandeel `quiet_control` strikt tussen `20%` en `30%`.
* **Playwright (`tests/e2e/specs/13-fsrs-and-plan.spec.ts`):**
  1. Op `1280x720` in *Warm Studio* en *Warm Parchment*: `0px` horizontale/verticale overflow in *Eerst Jouw Plan* en *360 Drill*.
  2. Verifieer dat de evaluatiebalk tijdens *Eerst Jouw Plan* geen numerieke score rendert (`aria-hidden` / geen `cp`-tekst in DOM) tot na de gebruikerszet of `[Toon analyse]`.

---

## Deel 2: Deterministische 4–6 Ply Motiefherkenner, Null-Move Profylaxe & `SHAMATA_JSON`-Archetypen

### Prestatiebegroting

* Pure JS/TS bordsimulatie over 4–6 halve zetten op bitboards kost ca. $0.3\text{–}1.4\text{ ms}$ per keerpunt in V8 13.6 (ruim binnen `< 5 ms`).
* Null-move profylaxe en `zugzwang` vereisen korte engine-probes ($15\text{–}35\text{ ms}$ bij `nodes = 40000` in Rust). Voer deze **nooit** op elke zet van een partij uit, maar uitsluitend op de actieve stelling in `Insight / Story` (debounced `250 ms`) en op maximaal de top-8 keerpunten in batchanalyse, gecached op `epd`.

### 2.1 Beslisregels, Prioriteiten & Drempels

#### A. Clean-Room 4–6 Ply Motiefsubset (`src/core/motifTagger.ts`)

Evaluatie over een 4–6 ply PV (`Move 0` = fout/kandidaat, oneven plies = straffende zijde `pov`):

| Prioriteit | Motief ID | Deterministische conditie over PV (ply 1..6) | Sluit uit (`themeExclusions`) |
| :--- | :--- | :--- | :--- |
| 1 | `backRankMate` | Mat op ply 1..5 op rank 1/8; koning heeft 0 vluchtvelden op rank 2/7 door eigen stukken/pionnen | `exposedKing`, `hangingPiece`, `quietMove` |
| 2 | `zugzwang` | Alleen met null-move probe (zie B): niet schaak, tegenstander `<= 15` legale zetten | `quietMove` |
| 3 | `interference` | `pov`-zet op ply 1/3 plaatst stuk op straal tussen twee vijandelijke schuifstukken en verbreekt dekking van het daarna geslagen doel | `hangingPiece` |
| 4 | `attraction` | Offer/slag op doelveld dwingt koning/dame naar dat veld, direct gevolgd door `fork`, `skewer`, `pin` of `mate` op dat veld | `deflection` (op zelfde stuk) |
| 5 | `deflection` | Aanval/offer dwingt verdediger weg van een veld of stuk dat op de volgende `pov`-ply wordt ingenomen/geslagen | `attraction` (op zelfde stuk) |
| 6 | `capturingDefender` | `pov` slaat een stuk dat vóór de slag het doelveld/-stuk van de volgende `pov`-ply verdedigde | `hangingPiece` |
| 7 | `trappedPiece` | Aangevallen vijandelijk stuk (niet koning) heeft 0 veilige vluchtvelden (elke vlucht verliest materiaal volgens SEE) en wordt binnen 4 ply geslagen | `hangingPiece` |
| 8 | `fork` | Verplaatst `pov`-stuk valt na aankomst (zonder direct verliesgevend teruggeslagen te worden) $\ge 2$ vijandelijke stukken aan die hoger in waarde of onverdedigd zijn, waarvan er 1 valt in de PV | `skewer` (op zelfde ply) |
| 9 | `skewer` | Schuifstuk valt waardevoller stuk (of koning) aan op straal; na uitwijken wordt het stuk erachter geslagen | `pin`, `fork` (op zelfde straal/ply) |
| 10 | `pin` | Absolute of relatieve penning op straal wordt in de PV direct uitgebuit (extra aanval of slag op gepend stuk / ongedekte verdediger) | `skewer` (op zelfde straal) |
| 11 | `quietMove` | Ply 1 is geen schaak, geen slag en geen directe slagdreiging op een ongedekt stuk, maar ply 3/5 levert onvermijdelijke mat of $\ge 200\text{ cp}$ materiaalwinst | `fork`, `skewer`, `capturingDefender` op ply 1 |

* **Implicaties (`themeImplications`):** `backRankMate` $\implies$ `mate`; `doubleCheck` $\implies$ `discoveredAttack`; `underPromotion` $\implies$ `promotion`.
* **Cap:** Selecteer per keerpunt **maximaal 2 motieven** (1 primair op prioriteit + optioneel 1 complementair motief, zoals `attraction` + `fork`).

#### B. False-Positive-Arme Null-Move Dreigings- & Profylaxedetectie

Gebruik `createNullMoveFen(fen)` met strikte poorten:

1. **Hard-skip guards:** Sla over als (a) de speler aan zet schaak staat, (b) totaal aantal stukken excl. koningen/pionnen $\le 2$ (pionnen-/lichte eindspelen), of (c) $|\text{eval}(P)| \ge 550\text{ cp}$.
2. **Engine-budget:** `go nodes 45000` (of `depth 9`, timeout `40 ms`) op `nullMove(P)` voor `threatEval` en `threatPv[0..3]`.
3. **Reële dreiging:** Alleen aanwezig als:

   $$
   \Delta\text{Win\%}_{\text{threat}} = \text{Win\%}_{\text{side}}(P) - \text{Win\%}_{\text{side}}(\text{nullMove}(P)) \ge 12\text{ pp}
   $$
4. **Echte profylaxe-beslisregel voor zet $m$ ($P \to P'$):**
   * $m$ is geen schaak, geen slag van het dreigende stuk (`threatMove.from`), en geen directe eigen materiaal-winnende tegen-dreiging op ply 1.
   * $m$ is gezond: $\Delta\text{Win\%}(m, \text{PV1}) \le 3.5\text{ pp}$.
   * **Neutralisatiecheck:** Na $m$ is `threatMove` óf illegaal in $P'$, óf na het spelen van `threatMove` in $P'$ (`go nodes 25000`) zakt de dreiging met minstens `10 pp` t.o.v. de null-move evaluatie:

     $$
     \text{Win\%}_{\text{side}}(\text{play}(P', \text{threatMove})) \ge \text{Win\%}_{\text{side}}(\text{nullMove}(P)) + 10\text{ pp}
     $$
5. **Zugzwang-probe (los van profylaxe):** Alleen als niet schaak én tegenstander heeft $\le 15$ legale zetten. `zugzwang === true` als $\text{Win\%}_{\text{opp}}(P') \le 25\%$ (of mat), terwijl $\text{Win\%}_{\text{opp}}(\text{nullMove}(P')) - \text{Win\%}_{\text{opp}}(P') \ge 15\text{ pp}$.

#### C. Gekalibreerde 6 `SHAMATA_JSON`-Archetypen (strikt 1 primair label, top-down)

Evalueer van 1 naar 6 en stop bij de **eerste match**:

| Volgorde | Archetype ID | Triggerconditie | Secondant-instapzin (NL) |
| :--- | :--- | :--- | :--- |
| 1 | `only_lifeline` | (`own_gap >= 150` OF $\Delta\text{Win\%}(\text{PV1}, \text{PV2}) \ge 15\text{ pp}$) EN $\text{Win\%}(\text{PV1}) \ge 35\%$ | *"De enige zet die overeind blijft; elk alternatief geeft direct beslissend spel weg."* |
| 2 | `computer_tightrope` | `computer_move === true` EN `risk >= 55` EN (`obj_cp - practical_cp >= 45` OF `depth_jump >= 6`) | *"Objectief het sterkst, maar praktisch smal: vraagt precieze vervolgrekening onder druk."* |
| 3 | `practical_trap` | `opp_gap >= 120` EN `risk <= 45` EN $\Delta\text{Win\%}(m, \text{PV1}) \le 4.0\text{ pp}$ | *"Stelt de tegenstander voor een concrete proef; alleen de exacte reactie houdt stand."* |
| 4 | `practical_preference` | `m === human_move` EN `m !== engine_move` EN $\Delta\text{Win\%}(m, \text{engine\_move}) \le 3.5\text{ pp}$ EN (`risk(engine_move) - risk(m) >= 18`) | *"Volwassen praktische keuze: geeft nauwelijks evaluatie op, maar houdt het risico laag."* |
| 5 | `fragile_equilibrium` | `sharpness <= 35` EN `fragility >= 65` EN $35\% \le \text{Win\%}(P) \le 65\%$ | *"Oogt rustig, maar het evenwicht is broos en klapt bij één onnauwkeurigheid om."* |
| 6 | `quiet_structural_flaw` | `sharpness <= 30` EN `motifs.length === 0` EN $\Delta\text{Win\%} \ge 5.0\text{ pp}$ EN (`kingShieldDelta < 0` OF `weakDiagonalCreated` OF `pawnWeaknessDelta > 0` OF `blockedNaturalDev`) | *"Geen onmiddellijke tactiek, maar creëert een blijvende structuur- of koningsverzwakking."* |

*Regressiecheck `1. e4 e5 2. f3`:* `sharpness = 11 <= 30`, `motifs.length === 0`, $\Delta\text{Win\%} \ge 5\text{ pp}$, `weakDiagonalCreated = 'e1-h4'` + `blockedNaturalDev = 'f3'` $\to$ matcht exact prioriteit 6 (`quiet_structural_flaw`).

### 2.2 UX-patroon voor `1280x720` (`UnifiedInsightPanel`)

* **Regel 1 (`24px`):** Één neutrale archetype-badge (`bg-[var(--sh-bg-elevated)]`, `1px` `--sh-border-subtle`, `6px` statuspuntje) + optioneel maximaal 1 primaire motief-tag (`Profylaxe`, `Vork`, `Afleiding`).
* **Regel 2–3 (proza, max 2 zinnen):** Geen inline telemetriecijfers tussen haakjes (geen `Low risk (4/100)`).
* **Voetregel (`20px`, `JetBrains Mono tabular-nums`):** Compacte telemetriestrip `Scherpte 64 · Risico 28 · Tegendruk +145cp` op 1 regel in `text-[var(--sh-text-muted)]`.

### 2.3 TypeScript-interfaces

```ts
export type TacticalMotifId =
  | 'backRankMate'
  | 'zugzwang'
  | 'interference'
  | 'attraction'
  | 'deflection'
  | 'capturingDefender'
  | 'trappedPiece'
  | 'fork'
  | 'skewer'
  | 'pin'
  | 'quietMove';

export interface MotifEvidence {
  id: TacticalMotifId;
  plyIndex: number; // 1-based binnen de PV
  actorSquare?: string;
  targetSquares: string[]; // direct bruikbaar voor bordpijlen [%cal]
}

export interface ProphylaxisReport {
  hasConcreteThreat: boolean;
  threatMoveUci?: string;
  threatPvUci?: string[];
  threatDeltaWinPct: number;
  isProphylacticMove: boolean;
  neutralizedDeltaWinPct?: number;
}

export type ShamataArchetypeId =
  | 'only_lifeline'
  | 'computer_tightrope'
  | 'practical_trap'
  | 'practical_preference'
  | 'fragile_equilibrium'
  | 'quiet_structural_flaw';

export interface PositionFactBundle {
  fen: string;
  moveUci: string;
  winPctBefore: number;
  winPctAfter: number;
  transitionBucket: string; // bestaande 9 buckets in secondantCommentary.ts
  primaryMotifs: MotifEvidence[]; // max 2, na exclusions/implications
  prophylaxis: ProphylaxisReport | null;
  archetype: ShamataArchetypeId | null;
  structuralDeltas: {
    kingShieldDelta: number;
    weakDiagonalCreated?: string;
    blockedNaturalDev?: string;
    pawnWeaknessDelta: number;
  };
}
```

### 2.4 Acceptatie- & Regressietests

* **Vitest (`motifTagger.test.ts` & `archetypeCalibration.test.ts`):**
  1. Golden corpus van 30 clean-room teststellingen (3 per motief): $\ge 95\%$ precisie op de 6 kernmotieven, `0` verboden uitsluitingsparen (`pin`+`skewer` op zelfde straal, `attraction`+`deflection` op zelfde stuk).
  2. **Performance-gate:** 100 keerpunten $\times$ 6-ply PV simulatie moet gemiddeld `< 2.0 ms` en P95 `< 5.0 ms` lopen in Node 22.
  3. **Regressie `1. e4 e5 2. f3`:** `archetype === 'quiet_structural_flaw'` en `weakDiagonalCreated === 'e1-h4'`.
  4. **Profylaxe-negatief/positief test:** Nutteloze `h3` zonder reële dreiging ($\Delta\text{Win\%}_{\text{threat}} < 12$) geeft altijd `isProphylacticMove: false`; `h3` tegen directe `...Re1#` geeft `isProphylacticMove: true`.
  5. **Kalibratie-sanity over 50 referentiepartijen:** Geen enkel archetype domineert $> 35\%$ van de getagde zetten; minstens $40\%$ van rustige zetten krijgt `archetype: null`.

---

## Deel 3: Offline `SHDB v3` Style & Error Report (Metrieken & `1280x720` Dataviz)

### Statistische Uitgangspunten

* Bij $N = 20\text{–}30$ partijen zijn sub-steekproeven per fase vaak klein ($n = 8\text{..}12$). Een 95% Wilson-interval bij $n = 10, \hat{p} = 60\%$ loopt van $31.3\%$ tot $83.2\%$ ($\pm 26.0\text{ pp}$). Toon daarom altijd onzekerheid of dim onder `n_min`.
* **Offline peer-benchmark:** Gebruik een ingebedde statische FIDE/Lichess lookup-tabel per 200-Elo band, of — bij tegenstanderscouting — de lokale `SHDB v3`-cohort binnen $\pm 100$ Elo.

### 3.1 Beslisregels, Formules & Drempels

#### A. Zes Steekproef-Eerlijke Dimensies

| Dimensie | Definitie (lokaal op `SHDB v3`) | Min. `n_min` | Metric-type |
| :--- | :--- | :--- | :--- |
| **Opening** | Gewogen `Accuracy%` over eigen zetten in `ply 1..20` | 15 partijen | Gemiddelde + IQR |
| **Tactiek** | Aandeel zetten met $\Delta\text{Win\%} < 10\text{ pp}$ op momenten met `sharpness >= 50` of `own_gap >= 100` | 25 momenten | Proportie (Wilson + EB) |
| **Eindspel** | Gewogen `Accuracy%` in stellingen zonder dames of $\le 12$ stukken | 12 eindspelen | Gemiddelde + IQR |
| **Voordeelconversie** | Behaalde score $(W + 0.5D)/n$ in partijen waar speler ooit $\text{Win\%} \ge 75\%$ bereikte | 10 partijen | Proportie (Wilson + EB) |
| **Weerbaarheid** | Geredde score $(W + 0.5D)/n$ in partijen waar speler ooit $\text{Win\%} \le 25\%$ stond | 10 partijen | Proportie (Wilson + EB) |
| **Tijdnood** | `Accuracy%` op zetten met klok $< 15\%$ van basistijd (of $< 60\text{ s}$ bij `inc <= 10 s`) | 20 zetten (in $\ge 50\%$ partijen `[%clk]`) | Gemiddelde + $\Delta$ t.o.v. normaal |

#### B. Wilson Score 95%-BI, Empirical Bayes Shrinkage & 3-Traps Dimming

Voor elke proportie-dimensie ($k$ successen uit $n$ observaties, $\hat{p} = k/n$, $z = 1.96$):

$$
\text{CI}_{\text{lo,hi}} = \frac{\hat{p} + \frac{z^2}{2n} \pm z\sqrt{\frac{\hat{p}(1-\hat{p})}{n} + \frac{z^2}{4n^2}}}{1 + \frac{z^2}{n}}
$$

$$
\hat{p}_{\text{EB}} = \frac{k + m \cdot \mu_0}{n + m} \quad (\text{met prior-sterkte } m = 12,\ \mu_0 = \text{peer-prior})
$$

*(Referentiewaarde: bij $\mu_0 = 0.60, m = 12$ krimpt ruwe $90\%$ bij $n = 10$ naar $73.6\%$; bij $n = 150$ blijft het $87.8\%$.)*

**3-traps weergaveregel:**

* `n < n_min`: rij gedimd (`opacity: 0.5`), geen balk, label `Onvoldoende data (n=6/10)`.
* `n_min <= n < 30`: toon $\hat{p}_{\text{EB}}$, dunne Wilson-whisker en subtiel label `Indicatief (n=18)`.
* `n >= 30`: volledige weergave met compacte Wilson-band en peer-referentiestreep.

#### C. Shamata's *Praktische-Risico-Signatuur* (uit `SHAMATA_JSON` + `[%clk]`)

Vereist $\ge 15$ met `SHAMATA_JSON` geanalyseerde partijen (4 indices geschaald op `0..100`):

* **`riskAppetite`:** Mediaan van $\text{risk}(m_{\text{played}}) - \min_{k \in \text{cands}} \text{risk}(k)$.
* **`practicalAlignment`:** Gemiddelde van $(\text{practical\_cp} - \text{obj\_cp})$ op gekozen zetten (`> 60` pragmatisch, `< 40` puur rekenaar/theoreticus).
* **`pressureInflicted`:** 75e percentiel van `opp_gap` op zetten met $\Delta\text{Win\%} \le 4\text{ pp}$.
* **`clockFragility`:** Blunderratio ($\Delta\text{Win\%} \ge 20\text{ pp}$) bij lage `[%clk]` én `fragility >= 60`, vergeleken met rustige klokzetten (`null` als $< 50\%$ partijen `[%clk]` bevatten).

**Scouting-synthese (`OpponentPrepModal`):** Genereer max 2 concrete adviezen wanneer een index $\ge 65$ of $\le 35$ met $n \ge 20$ bereikt.

### 3.2 Datavisualisatie-Ontwerp voor `1280x720`

* **Gebruik Horizontale Bullet Charts (Stephen Few), géén Radar Charts:** Lineaire lengtevergelijking langs één `0–100%` schaal, toont in `30px` hoogte tegelijk eigen waarde, Wilson-whisker, peer-streepje en 3 monochrome achtergrondzones.
* **Kleurblind-veilig palet (Dark & Light):**
  * *Enkele speler:* Volledig op `--sh-*` tokens (3 oppervlaktebanden `--sh-bg-subtle` / `--sh-bg-elevated` / `--sh-border-subtle`, hoofdstaaf `--sh-accent`, Wilson-whisker `--sh-text-secondary`, peer-streepje `2px` `--sh-text-primary`).
  * *Vergelijking (Jij vs. Tegenstander):* Okabe-Ito-paar (`#E69F00` warm amber voor Jij; `#56B4E9` / `#0072B2` staalblauw voor Tegenstander), **altijd redundant gecodeerd via vorm** (volle staaf = Jij; open ruit/cirkel-marker = Tegenstander).

#### Component-hiërarchie in Dockview-paneel (`~560 x 580px` op `1280x720`)

1. **Header & Filterstrip (`36px`):** Speler-selector · Kleur (`Alle/Wit/Zwart`) · Periode · Steekproefbadge (`N=48 · 1.920 zetten`, `tabular-nums`).
2. **Sectie 1 — 6-Assige Bullet Matrix (`216px`, $6 \times 36\text{px}$):** Label (`125px`) | Bullet-SVG (`flex-1`) | Waarde + `n` (`78px`, bijv. `74% · n=22`). Klik opent de 5 meest leerzame partijen op die as.
3. **Sectie 2 — Praktische-Risico-Signatuur (`104px`, $2 \times 2$ grid):** 4 `6px` strip-meters met één-regelige duiding.
4. **Sectie 3 — Fase $\times$ Klok $3 \times 2$ Heatmap-strip (`76px`):** Opening / Middenspel / Eindspel $\times$ Normale klok / Tijdnood (sequentiële monochrome intensiteit + exacte `Accuracy%` als tekst in elke cel).
5. **Footer-actiebalk (`40px`):** `[Genereer 360-drill uit zwakste as]` (primair) · `[Exporteer Scouting PDF]` (secundair). *(Totale hoogte `~490px`, 0 scroll nodig op `1280x720`.)*

### 3.3 TypeScript-interfaces

```ts
export type ConfidenceTier = 'insufficient' | 'indicative' | 'reliable';

export interface DiagnosticDimensionMetric {
  id: 'opening' | 'tactics' | 'endgame' | 'conversion' | 'resourcefulness' | 'time_management';
  sampleSize: number;
  minSampleSize: number;
  confidenceTier: ConfidenceTier;
  rawValue: number | null; // 0..100
  shrunkValue: number | null; // Empirical Bayes 0..100 (voor proporties)
  ciLower: number | null; // Wilson 95% ondergrens 0..100
  ciUpper: number | null; // Wilson 95% bovengrens 0..100
  peerBenchmark: number; // 0..100
  exampleGameIds: string[]; // max 5 directe drill-down partijen
}

export interface PracticalRiskSignature {
  analyzedGames: number;
  confidenceTier: ConfidenceTier;
  riskAppetite: number; // 0..100
  practicalAlignment: number; // 0..100
  pressureInflicted: number; // 0..100
  clockFragility: number | null; // null als <50% [%clk]
  scoutingBullets: string[]; // max 2 deterministische adviezen
}

export interface ShdbStyleErrorReport {
  playerName: string;
  colorFilter: 'all' | 'white' | 'black';
  totalGames: number;
  dimensions: DiagnosticDimensionMetric[];
  riskSignature: PracticalRiskSignature;
  phaseClockGrid: Array<{
    phase: 'opening' | 'middlegame' | 'endgame';
    clockBucket: 'normal' | 'trouble';
    accuracy: number | null;
    moveCount: number;
  }>;
}
```

### 3.4 Acceptatie- & Regressietests

* **Vitest (`playerDiagnosticReport.test.ts`):**
  1. Verifieer `wilsonCI(6, 10) = [31.3%, 83.2%]` ($\pm 0.2\text{ pp}$) en `ebShrink(9, 10, 0.60, 12) = 73.6%` ($\pm 0.2\text{ pp}$).
  2. Steekproef-dimming: bij `endgame.sampleSize = 4 < 12` $\implies$ `confidenceTier === 'insufficient'` en `shrunkValue === null`.
  3. Ontbrekende `[%clk]`: geen crash; `time_management` op `insufficient` en `clockFragility === null`.
* **Playwright (`tests/e2e/specs/14-style-error-report.spec.ts`):**
  1. `0px` horizontale/verticale overflow op `1280x720` in *Warm Studio*, *Cool Midnight* en *Warm Parchment*.
  2. Elke bullet-rij en heatmap-cel bevat directe tekstuele waarden (niet enkel kleur) en haalt contrast $\ge 4.5:1$.

---

## Deel 4: Redactionele A4-PDF Typografie (2-Koloms FAN in Electron/Chromium `printToPDF`)

### 4.1 Vector-FAN Licentie- & Uitlijningskeuze

| Optie | Licentie (MIT-compatibel?) | Oordeel voor Chromium 136 `printToPDF` |
| :--- | :--- | :--- |
| **Inline SVG-glyphs** (`Chessnut` Apache-2.0 / `Cburnett` BSD-3-Clause) | **Ja** (geen copyleft) | **Aanbevolen standaard:** exacte `em`-schaling, geen baseline-drift, haarscherp op elke DPI, kopieerbaar als SAN via verborgen tekst |
| **Noto Sans Symbols 2** | **Ja** (SIL OFL 1.1) | Fallback; optisch te monoline t.o.v. schreefletter, geen echte bold |
| **GNU FreeFont (`FreeSerif`)** | GPL-3.0 + Font Exception 2.0 | Bruikbaar met licentietekst, maar wisselende baseline t.o.v. `Inter`/`Cormorant` |
| **Chess Merida** (origineel / Unicode) | Freeware / GPLv2+ | **Afwijzen** i.v.m. MIT-licentierisico |
| **Chess Alpha** (Eric Bentzen) | Alleen niet-commercieel | **Hard afwijzen** |

**Inline SVG-FAN patroon:** Definieer één gedeelde `<svg style="display:none"><defs><symbol id="fan-N" .../></defs></svg>` bovenin het PDF-HTML-document. Render per zet `<svg class="fan-g" aria-hidden="true"><use href="#fan-N"/></svg><span class="fan-copy">N</span>` zodat tekstselectie/zoeken in PDF-viewers nog steeds `Nf3` vindt.

### 4.2 Chromium 136 `printToPDF`-Strategie (Geen Spook-Voetteksten)

* **Kies strikt Route B (voor exact `Pagina X / Y`):**
  * Zet in Electron `displayHeaderFooter: true`, `preferCSSPageSize: false`, `pageSize: 'A4'`, `margins` in **inches** (`{ top: 0.75, bottom: 0.72, left: 0.63, right: 0.63 }` $\approx 19 / 18 / 16 / 16\text{ mm}$).
  * **Onderdruk verplicht alle 16 `@page`-margevakken met `content: none !important;`** zodat Chromium 136 geen dubbele native margin-box voetteksten tekent.
* **2-koloms zetwerk & diagrammen (`~78 mm` binnen `~80 mm` kolom):**
  * Gebruik `display: inline-block; width: 100%; break-inside: avoid; page-break-inside: avoid;` op `.diagram-block` (betrouwbaarder dan `flex` in Chromium multi-column).
  * Zet **nooit** `break-inside: avoid` op lange geannoteerde tekstblokken; beperk diagrammen tot max 1 per 16–20 halve zetten en zet `orphans: 3; widows: 3;`.
* **Zwart-witbestendige `[%cal]`-pijlen:**
  * Velden: `#FFFFFF` (licht) / `#D9D4CC` (donker).
  * Hoofdlijn/plan: doorgetrokken (`stroke: #1F1F1F` of `#7A5218`, `stroke-width: 2.6`, gevulde driehoek-pijlpunt).
  * Weerlegging/dreiging: gestippeld (`stroke: #5A5A5A`, `stroke-width: 2.2`, `stroke-dasharray: 5 3`, open V-pijlpunt) + genummerde cirkelbadge (`1..4`) met `1.5px` witte halo.

### 4.3 Concrete CSS & Electron `printToPDF`-Configuratie

```css
/* pdfPrintTheme.css — Chromium 136 (Electron 36), Route B (X / Y pagina's, 0 spook-footers) */
@page {
  size: A4 portrait;
  @top-left-corner { content: none !important; }
  @top-left { content: none !important; }
  @top-center { content: none !important; }
  @top-right { content: none !important; }
  @top-right-corner { content: none !important; }
  @bottom-left-corner { content: none !important; }
  @bottom-left { content: none !important; }
  @bottom-center { content: none !important; }
  @bottom-right { content: none !important; }
  @bottom-right-corner { content: none !important; }
  @left-top { content: none !important; }
  @left-middle { content: none !important; }
  @left-bottom { content: none !important; }
  @right-top { content: none !important; }
  @right-middle { content: none !important; }
  @right-bottom { content: none !important; }
}

.scoresheet-columns {
  column-count: 2;
  column-gap: 7mm;
  column-rule: 0.5pt solid #dcd8d0;
  column-fill: balance;
  font-family: 'Georgia', 'Cormorant Garamond', serif;
  font-size: 9.2pt;
  line-height: 1.38;
  color: #161616;
  orphans: 3;
  widows: 3;
}

.move-main { font-family: 'Inter', sans-serif; font-weight: 700; font-size: 9.3pt; white-space: nowrap; }
.move-var1 { font-family: 'Inter', sans-serif; font-weight: 400; font-size: 8.7pt; color: #262626; }
.move-var2 { font-family: 'Inter', sans-serif; font-weight: 400; font-size: 8.2pt; color: #4a4a4a; }

.fan-g {
  display: inline-block;
  width: 0.94em;
  height: 0.94em;
  vertical-align: -0.13em;
  margin-right: 0.04em;
  fill: currentColor;
}
.fan-copy {
  display: inline-block;
  width: 0.01px;
  overflow: hidden;
  opacity: 0;
  font-size: 1px;
}

.diagram-block {
  display: inline-block;
  width: 100%;
  margin: 3.5mm 0;
  padding: 2mm 0;
  border-top: 0.5pt solid #d4d0c8;
  border-bottom: 0.5pt solid #d4d0c8;
  break-inside: avoid;
  page-break-inside: avoid;
}
.diagram-svg { display: block; width: 78mm; height: 78mm; margin: 0 auto; }
.diagram-caption {
  font-family: 'Inter', sans-serif;
  font-size: 7.8pt;
  color: #555555;
  text-align: center;
  margin-top: 1.5mm;
}
```

```ts
// electron/main.ts — printToPDF opties (Route B)
export const SHAMATA_A4_PDF_OPTIONS: Electron.PrintToPDFOptions = {
  pageSize: 'A4',
  landscape: false,
  printBackground: true,
  preferCSSPageSize: false,
  margins: { top: 0.75, bottom: 0.72, left: 0.63, right: 0.63 }, // inches (~19/18/16/16 mm)
  displayHeaderFooter: true,
  headerTemplate: `<div style="width:100%;padding:0 16mm;font-family:Inter,sans-serif;font-size:7.5pt;color:#666;display:flex;justify-content:space-between;border-bottom:0.5pt solid #ddd;padding-bottom:2mm;"><span>SHAMATA</span><span class="title"></span></div>`,
  footerTemplate: `<div style="width:100%;padding:0 16mm;font-family:Inter,sans-serif;font-size:7.5pt;color:#666;display:flex;justify-content:space-between;"><span>Offline Analysis Dossier</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
};
```

### 4.4 Acceptatie- & Regressietests

* **Vitest (`pdfFanAndDiagrams.test.ts`):**
  1. `formatSanToFanHtml('14. Nf3+!')` genereert `<svg class="fan-g">` + verborgen `N`, zonder legacy *Shamata Chess Studio*-strings.
  2. `[%cal]`-pijlen voor hoofdlijn en weerlegging gebruiken aantoonbaar verschillende `stroke-dasharray`- en `marker-end`-attributen.
* **Playwright / Electron (`tests/e2e/specs/15-pdf-editorial-export.spec.ts`):**
  1. Genereer een A4-PDF van een 45-zetten referentiepartij met 4 keerpuntdiagrammen en 3 geneste variantniveaus.
  2. Verifieer op de PDF-buffer: (a) paginatelling binnen `2..4` pagina's, (b) tekstextractie bevat `Nf3` en `1 / N` exact $1\times$ per pagina (geen spook-voettekst), en (c) grijswaarden-snapshotcheck van pagina 1 en 2.