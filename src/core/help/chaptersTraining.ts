import type { HelpChapter } from './types';

export const TRAINING_CHAPTERS_EN: HelpChapter[] = [
  {
    id: 'broadcast_analysis',
    group: 'analysis',
    title: '6. Broadcast Analysis, "First Your Plan" & 6 Archetypes',
    subtitle: 'Automated Win%-ranked game review, spoiler-free 40px practice bar, 11 clean-room tactical motifs, and null-move prophylaxis',
    badge: 'v2.1',
    blocks: [
      {
        heading: 'Shamata Broadcast Analysis Modal (4-Step Pipeline)',
        audience: 'beginner',
        controls: [
          {
            name: 'Speed Presets (Fast / Standard / Deep / Custom)',
            defaultRange: '600 ms (100–4000 ms/move)',
            description: 'Sets movetime per ply for batch evaluation. Fast = 200 ms, Standard = 600 ms, Deep / GM = 1500 ms.',
            bestPractice: 'Use Standard (600 ms) for rapid/classical post-mortems and Deep (1500 ms) for tournament games.',
          },
          {
            name: 'Engine & Side Filter',
            defaultRange: 'Both Sides / White / Black',
            description: 'Selects which enabled UCI engine evaluates the game and restricts commentary/NAGs to one or both colors.',
          },
          {
            name: 'Commentary, Eval Tags & Preserve Comments',
            defaultRange: 'On / On / On',
            description: 'Writes non-repeating GM-secondant prose, [%eval] tags, clickable 3–5 ply refutation side-variations, and preserves existing notes.',
          },
          {
            name: 'Start / Cancel / Undo',
            shortcut: 'Ctrl+Z',
            description: 'Shows live progress (X/Y moves + ETA). Cancel aborts cleanly at any ply; Ctrl+Z restores the pre-analysis GameTree.',
          },
        ],
        steps: [
          { title: '1. Evaluate', detail: 'Every ply is evaluated in sequence using the selected engine.' },
          { title: '2. Rank by Win% Drop', detail: 'Turning points are ranked by empirical Win% drop (computeMoverWinPercent), so +8.0 -> +5.5 never outranks a 0.0 -> -1.9 collapse.' },
          { title: '3. Diagnose Motifs & Variants', detail: 'Clean-room motifTagger.ts runs in < 2 ms per position and inserts 3–5 ply PGN refutation branches.' },
          { title: '4. Review Spoiler-Free', detail: 'Click the opt-in First Your Plan button to practice up to the top 3 turning points yourself.' },
        ],
      },
      {
        heading: 'Opt-In "First Your Plan" (Spoiler-Free 40px Bar)',
        audience: 'beginner',
        controls: [
          {
            name: 'First Your Plan Button (EvalGraph / Broadcast Modal)',
            description: 'Strictly opt-in secondary button—never pops up automatically. Loads up to 3 turning points at the position immediately BEFORE the mistake.',
          },
          {
            name: 'Spoiler-Locked Eval Bar',
            description: 'Sets data-spoiler-locked="true" and aria-hidden="true" with zero numerical cp score in the DOM until you play a candidate or click Reveal.',
          },
          {
            name: '1-Click Thinking Tags (Zero Typing)',
            description: 'Optional chips inside the 40px bar: Threat (Missed threat), Plan (Wrong plan), Tactics (Calculation), and Clock (Time trouble).',
          },
          {
            name: 'Reveal -> / Next / Close (×)',
            description: 'Unlocks the 3-column comparison card (Played | Your plan | Best line) in UnifiedInsightPanel with archetype & primary motif badges plus 1-click + Add to 360 Drill.',
          },
        ],
      },
      {
        heading: 'Clean-Room 11 Tactical Motifs & 6 SHAMATA_JSON Archetypes',
        audience: 'technical',
        table: {
          headers: ['Motif ID', 'Detection Basis (4–6 ply PV + SEE)'],
          rows: [
            ['backRankMate', 'Back-rank slider checkmate with friendly shield blockers'],
            ['zugzwang', 'Confirmed by guarded null-move probe (evaluation collapses when passing)'],
            ['interference', 'Interposed piece severs enemy slider defense line with follow-up'],
            ['attraction', 'Sacrifice/forcing move lures king or queen into fork/skewer/mate'],
            ['deflection', 'Forces defender away from guarding target square'],
            ['capturingDefender', 'Captures piece defending tactical target with >= +150cp net gain'],
            ['trappedPiece', 'Zero safe escape squares (SEE >= -50) after trapping move'],
            ['fork / skewer / pin', 'Ray- & SEE-verified multi-target or X-ray alignments (mutually exclusive on same ray)'],
            ['quietMove', 'Non-checking, non-capturing ply-1 move setting up mate or >= +200cp gain'],
          ],
        },
        technicalNote: 'Enforces THEME_EXCLUSIONS (e.g. pin vs skewer on same ray, attraction vs deflection on same piece, backRankMate/zugzwang vs quietMove) and caps badges at max 2 motifs per turning point. Avg V8 runtime < 2.0 ms / P95 < 5.0 ms.',
      },
    ],
  },
  {
    id: 'database',
    group: 'prep',
    title: '7. SHDB v3 Database, Opening Explorer & Scouting',
    subtitle: 'Disk-backed 1M+ virtual scroll, 2-stage bitboard indexing, Compact Opening Explorer, Polyglot .bin & Syzygy 3-4-5/7',
    blocks: [
      {
        heading: 'SHDB v3 Disk-Backed Storage Architecture',
        audience: 'technical',
        diagram: {
          id: 'shdb-v3-architecture',
          caption: 'Two-stage streaming import keeps the UI responsive and leaves full PGN/SAN blobs on disk with O(1) random-access paging.',
        },
        paragraphs: [
          'Every PGN imported via + PGN DB is stored permanently in Shamata\'s seekable binary SHDB v3 container (~/.shamata-databases/manifest.json + *.shdb). Legacy .shdb.gz and .json.gz caches stay readable.',
        ],
      },
      {
        heading: 'Compact Opening Explorer Strip (Prep) & Database Browser (Ctrl+D)',
        audience: 'beginner',
        controls: [
          {
            name: 'Source & Elo Filter Chip',
            defaultRange: 'All Sources / All Elo (2000+ / 2200+ / 2400+)',
            description: 'Queries dbQueryPosition directly and displays the active Source | Elo >= X filter chip.',
          },
          {
            name: 'Explorer Table Columns (N, W/D/L%, Perf, Avg Elo, Last Year)',
            description: 'Click any SAN row to play it immediately. Rows with N < 10 games are dimmed (opacity-50) to prevent overfitting on tiny samples.',
          },
          {
            name: 'Search Scopes (All / Position / Pawns / Annotated)',
            description: 'Switches between full library, 53-bit EPD transposition match, pawn-structure match, or annotated-only games.',
          },
          {
            name: 'Material / Endgame Patterns & ECO Filter',
            description: 'Filters Rook Endgames, Opposite Bishops, Q vs 2R, Exchange Imbalance, IQP, Bishop Pair, Minor/Queen Endgames, or ECO codes (e.g. B90).',
          },
          {
            name: 'Opponent Scouting Dossier & Style & Error Report (Scout)',
            description: 'Generates White/Black ECO winrates, weak target lines (<= 42%), exact choices at the current FEN, Markdown/PDF export, plus the offline SHDB v3 Style & Error Report tab (6 Stephen Few horizontal bullet charts with Wilson 95% CI, Empirical Bayes shrinkage, 3-tier sample dimming, optional Okabe-Ito comparison, 4 Practical Risk Signature meters, 3x2 Phase × Clock heatmap, and 1-click 360-drill generation).',
          },
          {
            name: 'Polyglot .BIN Book & Syzygy 7 Tab',
            description: 'O(log N) binary lookup across bundled gm2001.bin and custom .bin books, plus Syzygy 7-man online/local WDL+DTZ tablebase probing.',
          },
        ],
      },
    ],
  },
  {
    id: 'repertoire',
    group: 'prep',
    title: '8. Repertoire Studio, FSRS-6 & 360 Decision Drill',
    subtitle: '21-parameter FSRS-6 memory scheduling, SM-2 backup migration, Target Retention, and neutral-header 360 Drills',
    badge: 'v2.1',
    blocks: [
      {
        heading: 'FSRS-6 Scheduling & Deterministic Chess Auto-Grading',
        audience: 'advanced',
        diagram: {
          id: 'fsrs6-flow',
          caption: 'Safe one-time SM-2 backup, transposition-aware tx::side::epd keys, AFK-protected think timer, and 2.5s [1..4] override.',
        },
        controls: [
          {
            name: 'Target Retention (Repertoire Studio)',
            defaultRange: '0.90 (0.85 / 0.90 / 0.94)',
            description: 'Per-chapter FSRS-6 desired retention. 85% = Casual, 90% = Club, 94% = Tournament. Values > 0.96 are blocked to prevent review explosion.',
          },
          {
            name: 'Progressive Hints (Piece Hint / Reveal)',
            description: 'First hint reveals the moving piece letter (counts as Hard [2]); second hint reveals the full move (counts as Again [1]).',
          },
          {
            name: 'Good Alternative Free Retry',
            description: 'Playing a strong non-repertoire alternative triggers a free retry notice without penalizing card stability or adding a lapse.',
          },
          {
            name: '1-Click FSRS Override Bar ([1..4])',
            defaultRange: 'Visible 2.5s post-move',
            description: 'Press keys 1 (Again), 2 (Hard), 3 (Good), or 4 (Easy) to override the auto-grade. Brand-new cards block Easy [4].',
          },
          {
            name: 'Novelty Scanner (minElo / minYear + Add)',
            description: 'Compares your chapter against the SHDB v3 library to find your novelties (0 DB games) and uncovered opponent deviations with 1-click + Add.',
          },
        ],
        technicalNote: 'On first load of a legacy SM-2 repertoire-state.json, electron/main.ts writes a one-time backup to repertoire_srs_sm2_backup_v1.json inside Electron userData before memoryStateFromSm2() migrates cards without bulk dueAt rescheduling.',
      },
      {
        heading: '360 Decision Drill / Blunder Preventer',
        audience: 'beginner',
        diagram: {
          id: 'drill360-mix',
          caption: 'Mixes ~75% 2-choice Blunder Preventer positions with 20%–30% quiet control positions under a uniform neutral header.',
        },
        controls: [
          {
            name: '360 Decision Drill Button (Prep -> Repertoire)',
            description: 'Launches a mixed session combining your saved First Your Plan turning points with the curated clean-room drill bank.',
          },
          {
            name: 'Choice A / Choice B Cards',
            description: 'Shuffled deterministically via EPD hash so position A never leaks the safe move. Trivial 1-ply hanging piece drops are excluded automatically.',
          },
          {
            name: 'Quiet Control ("Solid / No Immediate Tactic")',
            description: '20%–30% of every session is a quiet position accepting either the quiet confirmation button or any move within ΔWin% <= 2.5pp.',
          },
        ],
      },
    ],
  },
  {
    id: 'arena',
    group: 'play',
    title: '9. Play & Spar, Rating Dossier & Engine Match Arena',
    subtitle: 'Adaptive Elo, Blunder Coach, FIDE-style rating ledger, Pentanomial SPRT, and Gauntlet / Round-Robin tournaments',
    blocks: [
      {
        heading: 'Play & Spar Controls (Arena Pillar, Alt+3)',
        audience: 'beginner',
        controls: [
          {
            name: 'Opponent & Adaptive Mode',
            defaultRange: 'Adaptive (Mild -75 / Equal 0 / Stretch +75)',
            description: 'Matches engine strength automatically to your live Rating Ledger Elo, or pick any fixed UCI Elo (1350–2850) or Cloud Engine.',
          },
          {
            name: 'Rated Game Toggle',
            description: 'Updates your local Player Elo (shamata.ratingLedger.v1) after >= 8 plies using FIDE 400-pt cap and dynamic K-factor (40/24/20/10). Hint/Takeback converts to Unrated.',
          },
          {
            name: 'Blunder Coach (Unrated Mode)',
            description: 'Intercepts mistakes (>= 1.2) and blunders (>= 2.2) so you can reconsider and retry immediately.',
          },
          {
            name: 'Start from Current Board Position',
            description: 'Practices any loaded endgame, tabiya, or sacrificed middlegame directly against the engine with warm persistent hash.',
          },
          {
            name: 'Analyze in Studio CTA',
            description: '1-click transfer into Analysis preserving full move tree, [%clk], and [TimeControl].',
          },
        ],
      },
      {
        heading: 'Engine Match Arena: SPRT & Tournament Mode',
        audience: 'technical',
        controls: [
          {
            name: 'Contender A / B & Paired Book Openings',
            description: 'Compares two UCI engines (or two Shamata styles) on alternating colors from Polyglot book lines to remove opening color bias.',
          },
          {
            name: 'Pentanomial SPRT Toggle',
            defaultRange: 'H0 / H1 Elo bounds, α=0.05, β=0.05',
            description: 'Computes live Log-Likelihood Ratio (LLR) progress bar with automatic early stopping on PASS H1 or FAIL H0.',
          },
          {
            name: 'Gauntlet / Round-Robin & Bradley-Terry MLE',
            description: 'Runs multi-engine tournaments displaying live ΔElo ± error, LOS %, and exports multi-game .PGN and vector-SVG .PDF reports.',
          },
        ],
      },
    ],
  },
];

export const TRAINING_CHAPTERS_NL: HelpChapter[] = [
  {
    id: 'broadcast_analysis',
    group: 'analysis',
    title: '6. Broadcast Analyse, "Eerst Jouw Plan" & 6 Archetypen',
    subtitle: 'Win%-gerankte partijreview, spoilervrije 40px oefenbalk, 11 clean-room tactische motieven en null-move profylaxe',
    badge: 'v2.1',
    blocks: [
      {
        heading: 'Shamata Broadcast Analyse Modal (4-Staps Pijplijn)',
        audience: 'beginner',
        controls: [
          {
            name: 'Snelheidspresets (Snel / Standaard / Diep / Aangepast)',
            defaultRange: '600 ms (100–4000 ms/zet)',
            description: 'Stelt de rekentijd per ply in. Snel = 200 ms, Standaard = 600 ms, Diep / GM = 1500 ms.',
            bestPractice: 'Gebruik Standaard (600 ms) voor gewone partijanalyses en Diep (1500 ms) voor belangrijke toernooipartijen.',
          },
          {
            name: 'Engine & Kleurfilter',
            defaultRange: 'Beide kleuren / Wit / Zwart',
            description: 'Kiest welke actieve UCI-engine rekent en of annotaties voor één of beide kanten worden geschreven.',
          },
          {
            name: 'Commentaar, Eval-tags & Eigen tekst behouden',
            defaultRange: 'Aan / Aan / Aan',
            description: 'Schrijft niet-repeterende GM-secondanttekst, [%eval]-tags, klikbare 3–5 ply weerleggingsvarianten en bewaart bestaande notities.',
          },
          {
            name: 'Start / Annuleren / Ongedaan maken',
            shortcut: 'Ctrl+Z',
            description: 'Toont voortgang (X/Y zetten + ETA). Annuleren stopt direct schoon; Ctrl+Z herstelt de vorige GameTree.',
          },
        ],
        steps: [
          { title: '1. Evalueer', detail: 'Elke ply wordt sequentieel doorgerekend door de gekozen engine.' },
          { title: '2. Rank op Win%-verlies', detail: 'Keerpunten worden gesorteerd op Win%-daling (computeMoverWinPercent), zodat +8.0 -> +5.5 nooit een echte 0.0 -> -1.9 collapse verdringt.' },
          { title: '3. Motieven & Varianten', detail: 'Clean-room motifTagger.ts draait in < 2 ms per stelling en voegt 3–5 ply PGN-zijvarianten toe.' },
          { title: '4. Oefen Spoilervrij', detail: 'Klik opt-in op Eerst jouw plan om de top-3 keerpunten eerst zelf op te lossen.' },
        ],
      },
      {
        heading: 'Opt-in "Eerst Jouw Plan" (Spoilervrije 40px Balk)',
        audience: 'beginner',
        controls: [
          {
            name: 'Knop Eerst jouw plan (EvalGraph / Broadcast Modal)',
            description: 'Strikt opt-in secundaire knop — verschijnt nooit als ongevraagde pop-up. Laadt tot 3 keerpunten op de stelling VÓÓR de fout.',
          },
          {
            name: 'Spoiler-vergrendelde EvalBar',
            description: 'Zet data-spoiler-locked="true" en aria-hidden="true" zonder numerieke cp-scores in de DOM tot je een zet speelt of op Toon klikt.',
          },
          {
            name: '1-Klik Denk-tags (Zonder typen)',
            description: 'Optionele chips in de 40px balk: Dreiging, Plan, Tactiek en Tijd.',
          },
          {
            name: 'Toon → / Volgende / Sluit (×)',
            description: 'Ontgrendelt de 3-koloms kaart (Gespeeld | Jouw plan | Beste lijn) in UnifiedInsightPanel met archetype- en motiefbadge + 1-klik + Add to 360 Drill.',
          },
        ],
      },
      {
        heading: '11 Clean-Room Tactische Motieven & 6 Archetypen',
        audience: 'technical',
        table: {
          headers: ['Motief-ID', 'Detectielogica (4–6 ply PV + SEE)'],
          rows: [
            ['backRankMate', 'Achtersterij-mat door toren/dame achter eigen pionnenschild'],
            ['zugzwang', 'Bevestigd door beveiligde null-move probe (passeren verslechtert flink)'],
            ['interference', 'Tussenplaatsing snijdt verdedigingslijn van vijandelijk schuifstuk af'],
            ['attraction', 'Offer lokt koning/dame naar veld met vork, spies of mat'],
            ['deflection', 'Dwingt verdediger weg van zijn verdedigende taak'],
            ['capturingDefender', 'Slaat de verdediger van een doelstuk met >= +150cp netto winst'],
            ['trappedPiece', 'Nul veilige vluchtvelden (SEE >= -50) na insluiting'],
            ['fork / skewer / pin', 'Straal- en SEE-geverifieerde aanvalspatronen (wederzijds uitgesloten op dezelfde lijn)'],
            ['quietMove', 'Stille zet (geen schaak/slag) die mat of >= +200cp voorbereidt'],
          ],
        },
        technicalNote: 'Handhaaft THEME_EXCLUSIONS (o.a. penning vs. spies op dezelfde lijn) en beperkt badges tot maximaal 2 motieven. Gemiddelde V8-rekentijd < 2.0 ms / P95 < 5.0 ms.',
      },
    ],
  },
  {
    id: 'database',
    group: 'prep',
    title: '7. SHDB v3 Database, Opening Explorer & Scouting',
    subtitle: 'Disk-backed 1M+ virtueel scrollen, 2-fase bitboard-indexering, Compact Opening Explorer, Polyglot .bin & Syzygy 3-4-5/7',
    blocks: [
      {
        heading: 'SHDB v3 Disk-Backed Opslagarchitectuur',
        audience: 'technical',
        diagram: {
          id: 'shdb-v3-architecture',
          caption: 'Twee-fase streaming import houdt de UI vloeiend en bewaart volledige PGN/SAN-blobs op schijf met O(1) toegang.',
        },
        paragraphs: [
          'Elke PGN geïmporteerd via + PGN DB wordt blijvend opgeslagen in het binaire SHDB v3 formaat (~/.shamata-databases/manifest.json + *.shdb). Oudere .shdb.gz en .json.gz caches blijven leesbaar.',
        ],
      },
      {
        heading: 'Compacte Openingsexplorer (Prep) & Database Browser (Ctrl+D)',
        audience: 'beginner',
        controls: [
          {
            name: 'Bron & Elo Filter-chip',
            defaultRange: 'Alle Bronnen / Alle Elo (2000+ / 2200+ / 2400+)',
            description: 'Bevraagt dbQueryPosition direct en toont altijd de actieve Bron | Elo >= X filter-chip.',
          },
          {
            name: 'Explorer-kolommen (N, W/D/L%, Perf, Avg Elo, Last Year)',
            description: 'Klik een SAN-rij om direct te spelen. Rijen met N < 10 partijen worden gedimd (opacity-50) tegen kleine steekproefbias.',
          },
          {
            name: 'Zoekscopes (Alles / Stelling / Pionnen / Geannoteerd)',
            description: 'Wisselt tussen volledige bibliotheek, 53-bits EPD-transpositie, pionnenstructuur of geannoteerde partijen.',
          },
          {
            name: 'Materiaal- / Eindspelpatronen & ECO-filter',
            description: 'Filtert Toreneindspel, Ongelijke Lopers, Dame vs 2 Torens, Kwaliteitsoffer, IQP, Loperpaar, Lichte/Dame-eindspelen of ECO (bijv. B90).',
          },
          {
            name: 'Tegenstander Scouting Dossier & Stijl- & Foutenrapport (Scout)',
            description: 'Bouwt Wit/Zwart ECO-winrates, zwakke lijnen (<= 42%), actuele keuzes, Markdown/PDF-export én het offline SHDB v3 Stijl- & Foutenrapport tabblad (6 Stephen Few bullet charts met Wilson 95%-BI, Empirical Bayes shrinkage, 3-traps dimming, optionele Okabe-Ito vergelijking, 4 Praktische-Risico-Signatuur meters, 3×2 Fase × Klok heatmap en 1-klik 360-drill generatie).',
          },
          {
            name: 'Polyglot .BIN Boek & Syzygy 7 Tab',
            description: 'O(log N) binaire lookup in gm2001.bin en eigen .bin-boeken plus Syzygy 7-man eindspeltabellen.',
          },
        ],
      },
    ],
  },
  {
    id: 'repertoire',
    group: 'prep',
    title: '8. Repertoire Studio, FSRS-6 & 360 Decision Drill',
    subtitle: '21-parameter FSRS-6 planning, SM-2 backup-migratie, Doelretentie en neutrale 360 Drills',
    badge: 'v2.1',
    blocks: [
      {
        heading: 'FSRS-6 Planning & Deterministische Schaak-Auto-Grading',
        audience: 'advanced',
        diagram: {
          id: 'fsrs6-flow',
          caption: 'Veilige eenmalige SM-2 backup, transpositie-bewuste tx::side::epd sleutels, AFK-timer en 2.5s [1..4] override.',
        },
        controls: [
          {
            name: 'Doelretentie (Repertoire Studio)',
            defaultRange: '0.90 (0.85 / 0.90 / 0.94)',
            description: 'Per-hoofdstuk FSRS-6 doelretentie: 85% Casual, 90% Club, 94% Toernooi. Waarden > 0.96 worden geblokkeerd.',
          },
          {
            name: 'Progressieve Hints (Stuk-hint / Toon zet)',
            description: 'Eerste hint geeft de stukletter (telt als Hard [2]); tweede hint toont de volledige zet (Again [1]).',
          },
          {
            name: 'Gratis Herkansing bij Goed Alternatief',
            description: 'Een sterke alternatieve zet geeft gratis herkansing zonder straf of lapse.',
          },
          {
            name: '1-Klik FSRS Override-balk ([1..4])',
            defaultRange: '2.5s zichtbaar na zet',
            description: 'Toetsen 1 (Again), 2 (Hard), 3 (Good) of 4 (Easy) corrigeren de automatische score. Nieuwe kaarten blokkeren Easy [4].',
          },
          {
            name: 'Nieuwtjes-scanner (minElo / minYear + Add)',
            description: 'Vergelijkt je hoofdstuk met SHDB v3 voor eigen nieuwtjes (0 DB-partijen) en ongedekte afwijkingen met 1-klik + Add.',
          },
        ],
        technicalNote: 'Bij het laden van een oud SM-2 repertoire-state.json maakt electron/main.ts eenmalig repertoire_srs_sm2_backup_v1.json aan voordat memoryStateFromSm2() migreert zonder bulk dueAt-herplanning.',
      },
      {
        heading: '360 Decision Drill / Blunder Preventer',
        audience: 'beginner',
        diagram: {
          id: 'drill360-mix',
          caption: 'Mengt ~75% 2-keuze Blunder Preventer stellingen met 20%–30% rustige controlestellingen onder een neutrale header.',
        },
        controls: [
          {
            name: 'Knop 360 Decision Drill (Prep -> Repertoire)',
            description: 'Start een gemengde sessie van jouw opgeslagen keerpunten en de clean-room oefenbank.',
          },
          {
            name: 'Keuze A / Keuze B Kaarten',
            description: 'Deterministisch geschud op EPD-hash zodat positie A nooit de veilige zet verraadt. Triviale 1-ply weggevers worden gefilterd.',
          },
          {
            name: 'Rustige Controle ("Stabiel / Geen directe tactiek")',
            description: '20%–30% van elke sessie accepteert de rustige knop óf elke zet binnen ΔWin% <= 2.5pp.',
          },
        ],
      },
    ],
  },
  {
    id: 'arena',
    group: 'play',
    title: '9. Spelen & Sparren, Rating Dossier & Engine Match Arena',
    subtitle: 'Adaptieve Elo, Blunder Coach, FIDE-ratingledger, Pentanomial SPRT en Gauntlet / Round-Robin toernooien',
    blocks: [
      {
        heading: 'Spelen & Sparren (Arena-pijler, Alt+3)',
        audience: 'beginner',
        controls: [
          {
            name: 'Tegenstander & Adaptieve Modus',
            defaultRange: 'Adaptive (Mild -75 / Equal 0 / Stretch +75)',
            description: 'Stemt engine-sterkte automatisch af op je Rating Ledger Elo, of kies een vaste Elo (1350–2850) of Cloud Engine.',
          },
          {
            name: 'Gekwalificeerde Partij (Rated Game)',
            description: 'Werkt je lokale Spelers-Elo bij na >= 8 plies (FIDE 400-pt cap, K=40/24/20/10). Hint/Takeback maakt de partij ongerated.',
          },
          {
            name: 'Blunder Coach (Ongerated)',
            description: 'Onderschept fouten (>= 1.2) en blunders (>= 2.2) zodat je direct opnieuw kunt proberen.',
          },
          {
            name: 'Speel vanaf huidige bordstelling',
            description: 'Oefen elk eindspel, tabiya of offer direct tegen de engine met warme hashtabel.',
          },
          {
            name: 'Analyseer in Studio CTA',
            description: 'Stuurt je partij met 1 klik naar Analyse inclusief zettenboom, [%clk] en [TimeControl].',
          },
        ],
      },
      {
        heading: 'Engine Match Arena: SPRT & Toernooimodus',
        audience: 'technical',
        controls: [
          {
            name: 'Contender A / B & Gepaarde Boekopeningen',
            description: 'Vergelijkt twee UCI-engines (of stijlen) met wisselende kleuren vanuit Polyglot-openingslijnen.',
          },
          {
            name: 'Pentanomial SPRT-schakelaar',
            defaultRange: 'H0 / H1 Elo-grenzen, α=0.05, β=0.05',
            description: 'Toont live LLR-voortgangsbalk met automatische vroege stop bij PASS H1 of FAIL H0.',
          },
          {
            name: 'Gauntlet / Round-Robin & Bradley-Terry MLE',
            description: 'Draait multi-engine toernooien met ΔElo ± err, LOS % en export naar .PGN en vector-SVG .PDF.',
          },
        ],
      },
    ],
  },
];
