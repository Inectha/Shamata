import React from 'react';
import type { HelpDiagramId } from '../core/help/types';
import type { LanguageId } from '../types/chess';

interface HelpDiagramProps {
  id: HelpDiagramId;
  lang: LanguageId;
}

const BOX = 'fill-[var(--sh-bg-elevated)] stroke-[var(--sh-border-strong)]';
const BOX_SUBTLE = 'fill-[var(--sh-bg-surface)] stroke-[var(--sh-border-subtle)]';
const BOX_ACCENT = 'fill-[var(--sh-bg-elevated)] stroke-[var(--sh-accent-text)]';
const TXT_MAIN = 'fill-[var(--sh-text-primary)]';
const TXT_SEC = 'fill-[var(--sh-text-secondary)]';
const TXT_MUTED = 'fill-[var(--sh-text-muted)]';
const TXT_ACCENT = 'fill-[var(--sh-accent-text)]';

export const HelpDiagram: React.FC<HelpDiagramProps> = ({ id, lang }) => {
  const nl = lang === 'nl';

  switch (id) {
    case 'workbench-topology':
      return (
        <svg viewBox="0 0 760 230" className="w-full h-auto" role="img" aria-label={nl ? '4-Pijler werkbanktopologie' : '4-Pillar workbench topology'}>
          <rect x="6" y="6" width="748" height="218" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          {/* Topbar */}
          <rect x="18" y="18" width="724" height="28" rx="4" className={BOX} strokeWidth="1" />
          <text x="30" y="36" fontSize="10" fontWeight="600" className={TXT_MUTED}>File · Board · Analysis · Workspace · Help</text>
          <rect x="275" y="23" width="210" height="18" rx="3" className={BOX_ACCENT} strokeWidth="1" />
          <text x="380" y="35" textAnchor="middle" fontSize="10" fontWeight="700" className={TXT_ACCENT}>Analysis | Prep | Arena | Live &amp; Bot</text>
          <text x="728" y="36" textAnchor="end" fontSize="10" className={TXT_SEC}>F11 · TV · Ctrl+K</text>

          {/* Left Full-Height Board */}
          <rect x="18" y="56" width="205" height="156" rx="4" className={BOX} strokeWidth="1" />
          <text x="30" y="74" fontSize="10.5" fontWeight="700" className={TXT_MAIN}>{nl ? 'Schaakbord (Volle hoogte)' : 'Chessboard (Full height)'}</text>
          <rect x="30" y="84" width="14" height="88" rx="2" className={BOX_SUBTLE} strokeWidth="1" />
          <rect x="52" y="84" width="110" height="88" rx="2" className={BOX_SUBTLE} strokeWidth="1" />
          <line x1="52" y1="128" x2="162" y2="128" stroke="var(--sh-border-subtle)" strokeWidth="1" />
          <line x1="107" y1="84" x2="107" y2="172" stroke="var(--sh-border-subtle)" strokeWidth="1" />
          <text x="107" y="132" textAnchor="middle" fontSize="9.5" className={TXT_SEC}>8×8 + SVG</text>
          <rect x="170" y="84" width="42" height="88" rx="2" className={BOX_ACCENT} strokeWidth="1" strokeDasharray="3 2" />
          <text x="191" y="124" textAnchor="middle" fontSize="8" className={TXT_ACCENT}>Side</text>
          <text x="191" y="136" textAnchor="middle" fontSize="8" className={TXT_ACCENT}>Rail</text>
          <rect x="30" y="180" width="182" height="22" rx="3" className={BOX_SUBTLE} strokeWidth="1" />
          <text x="121" y="194" textAnchor="middle" fontSize="9" className={TXT_MUTED}>{'|<  <  >  >|  ·  T / X / B / F'}</text>

          {/* Center Dynamic Area */}
          <rect x="235" y="56" width="290" height="106" rx="4" className={BOX_ACCENT} strokeWidth="1.2" />
          <text x="249" y="75" fontSize="10.5" fontWeight="700" className={TXT_ACCENT}>{nl ? 'Middenpaneel (Pijler-specifiek)' : 'Center Pane (Pillar-scoped)'}</text>
          <text x="249" y="95" fontSize="9.5" className={TXT_MAIN}>Alt+1 Analysis: UnifiedInsightPanel (Story / PV)</text>
          <text x="249" y="111" fontSize="9.5" className={TXT_MAIN}>Alt+2 Prep: DB Explorer / Repertoire Studio</text>
          <text x="249" y="127" fontSize="9.5" className={TXT_MAIN}>Alt+3 Arena: Play &amp; Spar / Engine Match (SPRT)</text>
          <text x="249" y="143" fontSize="9.5" className={TXT_MAIN}>Alt+4 Live &amp; Bot: Lichess Bot + Broadcast Strip</text>

          {/* Bottom Center EvalGraph */}
          <rect x="235" y="170" width="290" height="42" rx="4" className={BOX} strokeWidth="1" />
          <text x="249" y="186" fontSize="9.5" fontWeight="600" className={TXT_MAIN}>Evaluation Graph · Last Book Move · Sharpness</text>
          <polyline points="249,204 295,198 340,201 385,190 430,205 475,194 510,196" fill="none" stroke="var(--sh-accent-text)" strokeWidth="1.5" />

          {/* Right Full-Height Move Tree */}
          <rect x="537" y="56" width="205" height="156" rx="4" className={BOX} strokeWidth="1" />
          <text x="549" y="74" fontSize="10.5" fontWeight="700" className={TXT_MAIN}>Move Tree &amp; Notation</text>
          <rect x="549" y="84" width="181" height="22" rx="3" className={BOX_SUBTLE} strokeWidth="1" />
          <text x="639" y="98" textAnchor="middle" fontSize="9" className={TXT_MUTED}>{nl ? 'Compacte toolbar (< 410px)' : 'Compact toolbar (< 410px)'}</text>
          <text x="553" y="125" fontSize="9.5" fontFamily="monospace" className={TXT_MAIN}>1. e4       e5</text>
          <text x="553" y="141" fontSize="9.5" fontFamily="monospace" className={TXT_MAIN}>2. Nf3      Nc6</text>
          <text x="563" y="157" fontSize="9" fontFamily="monospace" className={TXT_SEC}>(2... d6 3. d4)</text>
          <text x="553" y="173" fontSize="9.5" fontFamily="monospace" className={TXT_MAIN}>3. Bb5 !    a6</text>
          <rect x="549" y="184" width="181" height="18" rx="3" className={BOX_ACCENT} strokeWidth="1" />
          <text x="639" y="196" textAnchor="middle" fontSize="8.5" fontWeight="600" className={TXT_ACCENT}>Live: 30...Rfe8 (+2) · [G]</text>
        </svg>
      );

    case 'topbar-annotated':
      return (
        <svg viewBox="0 0 760 135" className="w-full h-auto" role="img" aria-label={nl ? 'Topbar onderdelen' : 'Annotated StudioTopBar'}>
          <rect x="6" y="6" width="748" height="123" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          <rect x="20" y="34" width="720" height="36" rx="4" className={BOX} strokeWidth="1" />
          {/* Left menus */}
          <text x="34" y="56" fontSize="10.5" fontWeight="600" className={TXT_MAIN}>[Crown]  File   Board   Analysis   Workspace   Help</text>
          {/* Center pillars */}
          <rect x="304" y="40" width="182" height="24" rx="3" className={BOX_ACCENT} strokeWidth="1" />
          <text x="395" y="55" textAnchor="middle" fontSize="10" fontWeight="700" className={TXT_ACCENT}>Analysis  Prep  Arena  Live</text>
          {/* Right toggles */}
          <text x="615" y="55" textAnchor="middle" fontSize="9.5" className={TXT_SEC}>[F11] [Pres.] [Ctrl+K] [Theme]</text>

          {/* Callouts */}
          <line x1="115" y1="34" x2="115" y2="18" stroke="var(--sh-accent-text)" strokeWidth="1" />
          <text x="115" y="15" textAnchor="middle" fontSize="9" fontWeight="600" className={TXT_ACCENT}>{nl ? '2-koloms menu’s (zonder scroll)' : '2-column scroll-free menus'}</text>

          <line x1="395" y1="70" x2="395" y2="90" stroke="var(--sh-accent-text)" strokeWidth="1" />
          <text x="395" y="103" textAnchor="middle" fontSize="9.5" fontWeight="600" className={TXT_MAIN}>Alt+1..4</text>
          <text x="395" y="116" textAnchor="middle" fontSize="8.5" className={TXT_MUTED}>{nl ? '4 hoofd-werkbanken' : '4 primary workbenches'}</text>

          <line x1="590" y1="70" x2="590" y2="90" stroke="var(--sh-border-strong)" strokeWidth="1" />
          <text x="590" y="103" textAnchor="middle" fontSize="9" fontWeight="600" className={TXT_MAIN}>{nl ? 'Focus & Broadcast' : 'Focus & Broadcast'}</text>
          <text x="590" y="116" textAnchor="middle" fontSize="8.5" className={TXT_MUTED}>{nl ? 'Behoudt actieve pijler' : 'Preserves active pillar'}</text>

          <line x1="690" y1="34" x2="690" y2="18" stroke="var(--sh-border-strong)" strokeWidth="1" />
          <text x="690" y="15" textAnchor="middle" fontSize="9" className={TXT_SEC}>{nl ? '8 thema’s + venster' : '8 themes + window'}</text>
        </svg>
      );

    case 'board-controls-annotated':
      return (
        <svg viewBox="0 0 760 190" className="w-full h-auto" role="img" aria-label={nl ? 'Schaakbord lagen en balken' : 'Chessboard layers and inline bars'}>
          <rect x="6" y="6" width="748" height="178" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          {/* Eval bar */}
          <rect x="24" y="24" width="28" height="106" rx="3" className={BOX} strokeWidth="1" />
          <text x="38" y="80" textAnchor="middle" fontSize="8.5" fontWeight="700" className={TXT_ACCENT} transform="rotate(-90 38 80)">Eval / Lock</text>
          {/* Board layers */}
          <rect x="66" y="24" width="210" height="106" rx="4" className={BOX} strokeWidth="1" />
          <text x="171" y="45" textAnchor="middle" fontSize="10" fontWeight="700" className={TXT_MAIN}>{nl ? 'SVG-Pijllagen (prioriteit)' : 'SVG Arrow Layers (priority)'}</text>
          <text x="80" y="66" fontSize="9" className={TXT_SEC}>1. refutation-arrows-layer [W] (3–4 ply)</text>
          <text x="80" y="82" fontSize="9" className={TXT_SEC}>2. user [%cal] / [%csl] (G/R/Y/B)</text>
          <text x="80" y="98" fontSize="9" className={TXT_SEC}>3. engine PV arrows (dim &lt;=15% on W)</text>
          <text x="80" y="114" fontSize="9" className={TXT_SEC}>4. null-move Threat [T] &amp; X-Ray [X]</text>
          {/* 40px FirstYourPlan bar */}
          <rect x="24" y="138" width="252" height="32" rx="3" className={BOX_ACCENT} strokeWidth="1" />
          <text x="150" y="158" textAnchor="middle" fontSize="9" fontWeight="600" className={TXT_ACCENT}>FirstYourPlanBar (40px) · extraBottomBarHeight</text>

          {/* Right legend: Board Bar Modes */}
          <rect x="300" y="24" width="436" height="146" rx="4" className={BOX} strokeWidth="1" />
          <text x="316" y="45" fontSize="10.5" fontWeight="700" className={TXT_MAIN}>{nl ? '4 Bordbalk-modi (Board-menu)' : '4 Board Bar Modes (Board menu)'}</text>
          <rect x="316" y="58" width="196" height="44" rx="3" className={BOX_SUBTLE} strokeWidth="1" />
          <text x="326" y="75" fontSize="9.5" fontWeight="700" className={TXT_ACCENT}>Auto</text>
          <text x="326" y="91" fontSize="8.5" className={TXT_SEC}>{nl ? 'Side-Rail bij W-H >= 200px (28px hysterese)' : 'Side-Rail when W-H >= 200px (28px hysteresis)'}</text>

          <rect x="524" y="58" width="196" height="44" rx="3" className={BOX_SUBTLE} strokeWidth="1" />
          <text x="534" y="75" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>Top / Bottom</text>
          <text x="534" y="91" fontSize="8.5" className={TXT_SEC}>{nl ? 'Klassiek boven/onder (Broadcast Pres.)' : 'Classic stacked (Broadcast Pres.)'}</text>

          <rect x="316" y="112" width="196" height="44" rx="3" className={BOX_SUBTLE} strokeWidth="1" />
          <text x="326" y="129" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>Side-Rail</text>
          <text x="326" y="145" fontSize="8.5" className={TXT_SEC}>{nl ? 'Altijd maximale verticale bordhoogte' : 'Always maximum vertical board height'}</text>

          <rect x="524" y="112" width="196" height="44" rx="3" className={BOX_SUBTLE} strokeWidth="1" />
          <text x="534" y="129" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>Hidden</text>
          <text x="534" y="145" fontSize="8.5" className={TXT_SEC}>{nl ? 'Alleen klok/lock/refutation mini-pills' : 'Clocks/lock/refutation mini-pills remain'}</text>
        </svg>
      );

    case 'movetree-annotated':
      return (
        <svg viewBox="0 0 760 150" className="w-full h-auto" role="img" aria-label={nl ? 'MoveTree onderdelen' : 'Annotated MoveTreePanel'}>
          <rect x="6" y="6" width="748" height="138" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          <rect x="24" y="22" width="712" height="30" rx="4" className={BOX} strokeWidth="1" />
          <text x="38" y="41" fontSize="9.5" fontFamily="monospace" className={TXT_MAIN}>[New] [Open] [Save] [Copy] [Tree/2-Col] [FEN/PGN] [Evals] [Comments] [Clocks] [Collapse]</text>
          <text x="720" y="41" textAnchor="end" fontSize="8.5" className={TXT_ACCENT}>&lt; 410px → icon-only</text>

          <rect x="24" y="62" width="348" height="66" rx="4" className={BOX} strokeWidth="1" />
          <text x="38" y="80" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>{nl ? 'Geneste varianten & NAG’s' : 'Nested variations & NAGs'}</text>
          <text x="38" y="98" fontSize="9" fontFamily="monospace" className={TXT_SEC}>1. e4 e5  2. Nf3! {`{[%eval 0.28] [%clk 0:04:55]}`}</text>
          <text x="38" y="114" fontSize="9" fontFamily="monospace" className={TXT_ACCENT}>   A  2. f3?? (3–5 ply refutation branch)</text>

          <rect x="388" y="62" width="348" height="66" rx="4" className={BOX_ACCENT} strokeWidth="1" />
          <text x="402" y="80" fontSize="9.5" fontWeight="700" className={TXT_ACCENT}>{nl ? 'Navigatie & Schaduw-Sync' : 'Navigation & Shadow-Sync'}</text>
          <text x="402" y="98" fontSize="9" className={TXT_MAIN}>→ {nl ? 'bij splitsing: inline Variation Picker (1–9)' : 'at branch fork: inline Variation Picker (1–9)'}</text>
          <text x="402" y="114" fontSize="9" className={TXT_MAIN}>G: {nl ? 'spring terug naar live-zet (+N achter)' : 'jump back to live tip (+N behind)'}</text>
        </svg>
      );

    case 'fsrs6-flow':
      return (
        <svg viewBox="0 0 760 190" className="w-full h-auto" role="img" aria-label={nl ? 'FSRS-6 stroomdiagram' : 'FSRS-6 scheduling flowchart'}>
          <rect x="6" y="6" width="748" height="178" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          {/* Step 1 */}
          <rect x="20" y="24" width="142" height="58" rx="4" className={BOX} strokeWidth="1" />
          <text x="91" y="43" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>1. Legacy SM-2</text>
          <text x="91" y="58" textAnchor="middle" fontSize="8" className={TXT_SEC}>backup_v1.json</text>
          <text x="91" y="71" textAnchor="middle" fontSize="8" className={TXT_MUTED}>zero dueAt flood</text>

          <line x1="162" y1="53" x2="188" y2="53" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
          {/* Step 2 */}
          <rect x="188" y="24" width="160" height="58" rx="4" className={BOX_ACCENT} strokeWidth="1" />
          <text x="268" y="43" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_ACCENT}>2. FSRS-6 (21 params)</text>
          <text x="268" y="58" textAnchor="middle" fontSize="8" className={TXT_MAIN}>key: tx::side::epd</text>
          <text x="268" y="71" textAnchor="middle" fontSize="8" className={TXT_SEC}>R = 85% / 90% / 94%</text>

          <line x1="348" y1="53" x2="374" y2="53" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
          {/* Step 3 */}
          <rect x="374" y="24" width="174" height="58" rx="4" className={BOX} strokeWidth="1" />
          <text x="461" y="43" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>3. Active Think Timer</text>
          <text x="461" y="58" textAnchor="middle" fontSize="8" className={TXT_SEC}>AFK_CAP_MS = 35,000</text>
          <text x="461" y="71" textAnchor="middle" fontSize="8" className={TXT_MUTED}>Good alt = free retry</text>

          <line x1="548" y1="53" x2="574" y2="53" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
          {/* Step 4 */}
          <rect x="574" y="24" width="166" height="58" rx="4" className={BOX_ACCENT} strokeWidth="1" />
          <text x="657" y="43" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_ACCENT}>4. Auto-Grade + [1..4]</text>
          <text x="657" y="58" textAnchor="middle" fontSize="8" className={TXT_MAIN}>2.5s override bar</text>
          <text x="657" y="71" textAnchor="middle" fontSize="8" className={TXT_SEC}>new card blocks Easy</text>

          {/* Bottom grading table */}
          <rect x="20" y="102" width="720" height="64" rx="4" className={BOX} strokeWidth="1" />
          <text x="36" y="121" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>{nl ? 'Deterministische Schaak-Auto-Grading' : 'Deterministic Chess Auto-Grading'}</text>
          <text x="36" y="140" fontSize="8.8" fontFamily="monospace" className={TXT_SEC}>[1] Again: wrong / reveal hint   ·   [2] Hard: piece hint or &gt; 1.8x ref time</text>
          <text x="36" y="155" fontSize="8.8" fontFamily="monospace" className={TXT_SEC}>[3] Good : clean hit (&lt;= 1.8x)   ·   [4] Easy: fast hit (existing card only)</text>
        </svg>
      );

    case 'shamata-json-pipeline':
      return (
        <svg viewBox="0 0 760 185" className="w-full h-auto" role="img" aria-label={nl ? 'SHAMATA_JSON en 6 archetypen pijplijn' : 'SHAMATA_JSON and 6-archetype pipeline'}>
          <rect x="6" y="6" width="748" height="173" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          <rect x="20" y="24" width="160" height="62" rx="4" className={BOX} strokeWidth="1" />
          <text x="100" y="45" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>Shamata-NNUE</text>
          <text x="100" y="60" textAnchor="middle" fontSize="8" className={TXT_SEC}>SHAMATA_JSON 2.0</text>
          <text x="100" y="74" textAnchor="middle" fontSize="8" className={TXT_MUTED}>ObjWDL · HumanWDL · Sharp</text>

          <line x1="180" y1="55" x2="206" y2="55" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
          <rect x="206" y="24" width="175" height="62" rx="4" className={BOX_ACCENT} strokeWidth="1" />
          <text x="293" y="45" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_ACCENT}>motifTagger.ts (&lt; 2 ms)</text>
          <text x="293" y="60" textAnchor="middle" fontSize="8" className={TXT_MAIN}>11 motifs · 4–6 ply + SEE</text>
          <text x="293" y="74" textAnchor="middle" fontSize="8" className={TXT_SEC}>exclusions · max 2 badges</text>

          <line x1="381" y1="55" x2="407" y2="55" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
          <rect x="407" y="24" width="155" height="62" rx="4" className={BOX} strokeWidth="1" />
          <text x="484" y="45" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>Null-Move Probe</text>
          <text x="484" y="60" textAnchor="middle" fontSize="8" className={TXT_SEC}>Prophylaxis · Threat</text>
          <text x="484" y="74" textAnchor="middle" fontSize="8" className={TXT_MUTED}>Zugzwang guard</text>

          <line x1="562" y1="55" x2="588" y2="55" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
          <rect x="588" y="24" width="152" height="62" rx="4" className={BOX_ACCENT} strokeWidth="1" />
          <text x="664" y="45" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_ACCENT}>6 Archetypes</text>
          <text x="664" y="60" textAnchor="middle" fontSize="8" className={TXT_MAIN}>Top-down classifier</text>
          <text x="664" y="74" textAnchor="middle" fontSize="8" className={TXT_SEC}>Win% + motif facts</text>

          {/* 6 archetypes row */}
          {[
            'Only Lifeline',
            'Computer Tightrope',
            'Practical Trap',
            'Practical Preference',
            'Fragile Equilibrium',
            'Quiet Structural Flaw',
          ].map((label, idx) => (
            <g key={label} transform={`translate(${20 + idx * 121}, 108)`}>
              <rect x="0" y="0" width="114" height="52" rx="3" className={BOX} strokeWidth="1" />
              <text x="57" y="22" textAnchor="middle" fontSize="8.5" fontWeight="700" className={TXT_ACCENT}>#{idx + 1}</text>
              <text x="57" y="38" textAnchor="middle" fontSize="7.8" className={TXT_MAIN}>{label}</text>
            </g>
          ))}
        </svg>
      );

    case 'shdb-v3-architecture':
      return (
        <svg viewBox="0 0 760 155" className="w-full h-auto" role="img" aria-label={nl ? 'SHDB v3 2-fase indexering' : 'SHDB v3 2-stage indexing'}>
          <rect x="6" y="6" width="748" height="143" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          <rect x="24" y="30" width="136" height="94" rx="4" className={BOX} strokeWidth="1" />
          <text x="92" y="60" textAnchor="middle" fontSize="10" fontWeight="700" className={TXT_MAIN}>.PGN / TWIC</text>
          <text x="92" y="78" textAnchor="middle" fontSize="8.5" className={TXT_SEC}>&gt; 25 MB →</text>
          <text x="92" y="92" textAnchor="middle" fontSize="8.5" className={TXT_SEC}>streaming split</text>

          <line x1="160" y1="77" x2="196" y2="77" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
          <rect x="196" y="30" width="166" height="94" rx="4" className={BOX_ACCENT} strokeWidth="1" />
          <text x="279" y="54" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_ACCENT}>Stage 1 (Instant)</text>
          <text x="279" y="72" textAnchor="middle" fontSize="8.5" className={TXT_MAIN}>Headers + move preview</text>
          <text x="279" y="88" textAnchor="middle" fontSize="8.5" className={TXT_SEC}>Atomic .shdb write</text>
          <text x="279" y="104" textAnchor="middle" fontSize="8" className={TXT_MUTED}>Cancelable anytime</text>

          <line x1="362" y1="77" x2="398" y2="77" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
          <rect x="398" y="30" width="176" height="94" rx="4" className={BOX} strokeWidth="1" />
          <text x="486" y="54" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>Stage 2 (Worker)</text>
          <text x="486" y="72" textAnchor="middle" fontSize="8.5" className={TXT_SEC}>53-bit EPD hashes</text>
          <text x="486" y="88" textAnchor="middle" fontSize="8.5" className={TXT_SEC}>Pawn-structure index</text>
          <text x="486" y="104" textAnchor="middle" fontSize="8" className={TXT_MUTED}>Material / endgame tags</text>

          <line x1="574" y1="77" x2="604" y2="77" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
          <rect x="604" y="30" width="132" height="94" rx="4" className={BOX_ACCENT} strokeWidth="1" />
          <text x="670" y="58" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_ACCENT}>O(1) Paging</text>
          <text x="670" y="76" textAnchor="middle" fontSize="8.5" className={TXT_MAIN}>1M+ rows</text>
          <text x="670" y="92" textAnchor="middle" fontSize="8" className={TXT_SEC}>200-row virtual</text>
          <text x="670" y="105" textAnchor="middle" fontSize="8" className={TXT_SEC}>slices</text>
        </svg>
      );

    case 'drill360-mix':
      return (
        <svg viewBox="0 0 760 120" className="w-full h-auto" role="img" aria-label={nl ? '360 Decision Drill verdeling' : '360 Decision Drill mix'}>
          <rect x="6" y="6" width="748" height="108" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          <text x="26" y="30" fontSize="10" fontWeight="700" className={TXT_MAIN}>
            {nl ? 'Neutrale header: "360 Decision Drill · Stelling k/N" (geen spoiler)' : 'Neutral header: "360 Decision Drill · Position k/N" (spoiler-free)'}
          </text>
          <rect x="26" y="44" width="530" height="32" rx="4" className={BOX_ACCENT} strokeWidth="1.2" />
          <text x="291" y="64" textAnchor="middle" fontSize="10" fontWeight="700" className={TXT_ACCENT}>
            ~75% Blunder Preventer (2-choice · EPD-hash A/B · !isTrivialOnePlyHangingDrop)
          </text>
          <rect x="564" y="44" width="170" height="32" rx="4" className={BOX} strokeWidth="1" />
          <text x="649" y="64" textAnchor="middle" fontSize="9.5" fontWeight="600" className={TXT_MAIN}>
            20–30% Quiet Control
          </text>
          <text x="26" y="96" fontSize="8.8" className={TXT_SEC}>
            {nl
              ? 'Verwijdert triviale 1-ply weggevers · Accepteert bij rustige stellingen elke zet binnen ΔWin% <= 2.5pp'
              : 'Filters out trivial 1-ply hanging drops · Quiet controls accept any solid move within ΔWin% <= 2.5pp'}
          </text>
        </svg>
      );

    case 'broadcast-drama-triage':
      return (
        <svg viewBox="0 0 760 155" className="w-full h-auto" role="img" aria-label={nl ? '4-Edge Broadcast Strip en Drama-Triage' : '4-Edge Broadcast Strip and Drama-Triage'}>
          <rect x="6" y="6" width="748" height="143" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          {/* 4-edge diagram */}
          <rect x="26" y="24" width="210" height="106" rx="4" className={BOX} strokeWidth="1" />
          <rect x="36" y="32" width="190" height="14" rx="2" className={BOX_ACCENT} strokeWidth="1" />
          <rect x="36" y="108" width="190" height="14" rx="2" className={BOX_SUBTLE} strokeWidth="1" />
          <rect x="36" y="50" width="20" height="54" rx="2" className={BOX_SUBTLE} strokeWidth="1" />
          <rect x="206" y="50" width="20" height="54" rx="2" className={BOX_SUBTLE} strokeWidth="1" />
          <text x="131" y="75" textAnchor="middle" fontSize="9.5" fontWeight="700" className={TXT_MAIN}>4-Edge Dock</text>
          <text x="131" y="90" textAnchor="middle" fontSize="8" className={TXT_SEC}>top · right · bottom · left</text>

          {/* Drama Formula & Auto-Expire */}
          <rect x="260" y="24" width="476" height="106" rx="4" className={BOX} strokeWidth="1" />
          <text x="278" y="46" fontSize="10" fontWeight="700" className={TXT_ACCENT}>Drama Score = f(ΔWin% × sharpness × clock pressure) → D0..D100</text>
          <text x="278" y="70" fontSize="9" className={TXT_MAIN}>
            {nl ? 'Alarm vervalt automatisch (NOC Auto-Expiry) zodra:' : 'Alert auto-expires (NOC Auto-Expiry) when any holds:'}
          </text>
          <text x="278" y="88" fontSize="8.8" fontFamily="monospace" className={TXT_SEC}>1. pliesSinceSwing &gt;= 6   (old crisis behind live tip)</text>
          <text x="278" y="103" fontSize="8.8" fontFamily="monospace" className={TXT_SEC}>2. Win% recovery &gt;= 60%   (opponent blundered back)</text>
          <text x="278" y="118" fontSize="8.8" fontFamily="monospace" className={TXT_SEC}>3. &gt;= 3 plies within 4.5pp (position stabilized)</text>
        </svg>
      );

    case 'lichess-bot-pipeline':
      return (
        <svg viewBox="0 0 760 135" className="w-full h-auto" role="img" aria-label={nl ? 'Lichess Bot Studio architectuur' : 'Lichess Bot Studio pipeline'}>
          <rect x="6" y="6" width="748" height="123" rx="6" className={BOX_SUBTLE} strokeWidth="1" />
          {[
            { t: 'BOT Token', s: 'Electron safeStorage' },
            { t: 'Challenge Gate', s: 'TC · Rated · Variants' },
            { t: 'Book & Syzygy', s: 'Per-bot .bin + 3-4-5' },
            { t: 'UCI Worker', s: 'Move Overhead · 429 guard' },
            { t: 'Live Board', s: 'Export strips local paths' },
          ].map((node, i) => (
            <g key={node.t} transform={`translate(${20 + i * 147}, 34)`}>
              <rect x="0" y="0" width="132" height="66" rx="4" className={i === 2 ? BOX_ACCENT : BOX} strokeWidth="1" />
              <text x="66" y="29" textAnchor="middle" fontSize="9.5" fontWeight="700" className={i === 2 ? TXT_ACCENT : TXT_MAIN}>{node.t}</text>
              <text x="66" y="47" textAnchor="middle" fontSize="8" className={TXT_SEC}>{node.s}</text>
              {i < 4 && (
                <line x1="132" y1="33" x2="147" y2="33" stroke="var(--sh-accent-text)" strokeWidth="1.5" />
              )}
            </g>
          ))}
        </svg>
      );
  }
};
