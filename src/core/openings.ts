import type { OpeningInfo } from '../types/chess';
import { INITIAL_FEN, normalizeEpd, playSanOnFen } from './chessRules';

interface RawOpeningDef {
  eco: string;
  name: string;
  moves: string;
}

const RAW_OPENINGS: RawOpeningDef[] = [
  // Open Games (1.e4 e5)
  { eco: 'B00', name: "King's Pawn Opening", moves: 'e4' },
  { eco: 'C20', name: 'Open Game', moves: 'e4 e5' },
  { eco: 'C40', name: "King's Knight Opening", moves: 'e4 e5 Nf3' },
  { eco: 'C42', name: "Petrov's Defense", moves: 'e4 e5 Nf3 Nf6' },
  { eco: 'C44', name: 'Scotch Game', moves: 'e4 e5 Nf3 Nc6 d4' },
  { eco: 'C45', name: 'Scotch Game: Main Line', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4' },
  { eco: 'C50', name: 'Italian Game', moves: 'e4 e5 Nf3 Nc6 Bc4' },
  { eco: 'C50', name: 'Giuoco Piano', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5' },
  { eco: 'C53', name: 'Giuoco Pianissimo', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3' },
  { eco: 'C55', name: 'Two Knights Defense', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6' },
  { eco: 'C60', name: 'Ruy Lopez (Spanish Opening)', moves: 'e4 e5 Nf3 Nc6 Bb5' },
  { eco: 'C65', name: 'Ruy Lopez: Berlin Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6' },
  { eco: 'C67', name: 'Ruy Lopez: Berlin Endgame ("Berlin Wall")', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8' },
  { eco: 'C70', name: 'Ruy Lopez: Morphy Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4' },
  { eco: 'C78', name: 'Ruy Lopez: Archangel Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 Bb7' },
  { eco: 'C84', name: 'Ruy Lopez: Closed System', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7' },
  { eco: 'C88', name: 'Ruy Lopez: Anti-Marshall', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O a4' },
  { eco: 'C89', name: 'Ruy Lopez: Marshall Attack', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5' },
  { eco: 'C95', name: 'Ruy Lopez: Breyer Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8' },
  { eco: 'C30', name: "King's Gambit", moves: 'e4 e5 f4' },
  { eco: 'C25', name: 'Vienna Game', moves: 'e4 e5 Nc3' },

  // Sicilian Defense (1.e4 c5)
  { eco: 'B20', name: 'Sicilian Defense', moves: 'e4 c5' },
  { eco: 'B22', name: 'Sicilian: Alapin Variation', moves: 'e4 c5 c3' },
  { eco: 'B23', name: 'Closed Sicilian', moves: 'e4 c5 Nc3' },
  { eco: 'B30', name: 'Sicilian: Rossolimo Variation', moves: 'e4 c5 Nf3 Nc6 Bb5' },
  { eco: 'B32', name: 'Sicilian: Kalashnikov Variation', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5' },
  { eco: 'B33', name: 'Sicilian: Sveshnikov Variation', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5' },
  { eco: 'B40', name: 'Sicilian: 2...e6 System', moves: 'e4 c5 Nf3 e6' },
  { eco: 'B42', name: 'Sicilian: Kan Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6' },
  { eco: 'B48', name: 'Sicilian: Taimanov Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7' },
  { eco: 'B50', name: 'Sicilian: 2...d6', moves: 'e4 c5 Nf3 d6' },
  { eco: 'B52', name: 'Sicilian: Moscow Variation', moves: 'e4 c5 Nf3 d6 Bb5+' },
  { eco: 'B56', name: 'Open Sicilian', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3' },
  { eco: 'B60', name: 'Sicilian: Richter-Rauzer', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5' },
  { eco: 'B70', name: 'Sicilian: Dragon Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6' },
  { eco: 'B76', name: 'Sicilian: Yugoslav Attack (Dragon)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6' },
  { eco: 'B80', name: 'Sicilian: Scheveningen Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6' },
  { eco: 'B90', name: 'Sicilian: Najdorf Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6' },
  { eco: 'B90', name: 'Sicilian: Najdorf English Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3' },
  { eco: 'B96', name: 'Sicilian: Najdorf 6.Bg5', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4' },

  // French, Caro-Kann, Pirc, Alekhine, Scandinavian
  { eco: 'C00', name: 'French Defense', moves: 'e4 e6' },
  { eco: 'C02', name: 'French: Advance Variation', moves: 'e4 e6 d4 d5 e5' },
  { eco: 'C03', name: 'French: Tarrasch Variation', moves: 'e4 e6 d4 d5 Nd2' },
  { eco: 'C11', name: 'French: Classical (3.Nc3 Nf6)', moves: 'e4 e6 d4 d5 Nc3 Nf6' },
  { eco: 'C15', name: 'French: Winawer Variation', moves: 'e4 e6 d4 d5 Nc3 Bb4' },
  { eco: 'B10', name: 'Caro-Kann Defense', moves: 'e4 c6' },
  { eco: 'B12', name: 'Caro-Kann: Advance Variation', moves: 'e4 c6 d4 d5 e5' },
  { eco: 'B13', name: 'Caro-Kann: Exchange / Panov Attack', moves: 'e4 c6 d4 d5 exd5 cxd5' },
  { eco: 'B18', name: 'Caro-Kann: Classical Variation', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5' },
  { eco: 'B01', name: 'Scandinavian Defense', moves: 'e4 d5' },
  { eco: 'B02', name: "Alekhine's Defense", moves: 'e4 Nf6' },
  { eco: 'B06', name: 'Modern Defense', moves: 'e4 g6 d4 Bg7' },
  { eco: 'B07', name: 'Pirc Defense', moves: 'e4 d6 d4 Nf6 Nc3 g6' },

  // Queen's Pawn & Queen's Gambit (1.d4 d5)
  { eco: 'A40', name: "Queen's Pawn Opening", moves: 'd4' },
  { eco: 'D00', name: 'Closed Game', moves: 'd4 d5' },
  { eco: 'D02', name: 'London System', moves: 'd4 d5 Nf3 Nf6 Bf4' },
  { eco: 'A45', name: 'Trompowsky Attack', moves: 'd4 Nf6 Bg5' },
  { eco: 'D06', name: "Queen's Gambit", moves: 'd4 d5 c4' },
  { eco: 'D10', name: 'Slav Defense', moves: 'd4 d5 c4 c6' },
  { eco: 'D15', name: 'Slav Defense: Main Line', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3' },
  { eco: 'D20', name: "Queen's Gambit Accepted (QGA)", moves: 'd4 d5 c4 dxc4' },
  { eco: 'D30', name: "Queen's Gambit Declined (QGD)", moves: 'd4 d5 c4 e6' },
  { eco: 'D35', name: "Queen's Gambit: Exchange Variation", moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5' },
  { eco: 'D37', name: "Queen's Gambit: Ragozin Defense", moves: 'd4 d5 c4 e6 Nf3 Nf6 Nc3 Bb4' },
  { eco: 'D43', name: 'Semi-Slav Defense', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6' },
  { eco: 'D45', name: 'Semi-Slav: Meran Variation', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5' },
  { eco: 'D44', name: 'Semi-Slav: Botvinnik System', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 dxc4' },

  // Catalan & Indian Defenses
  { eco: 'E00', name: 'Catalan Opening', moves: 'd4 Nf6 c4 e6 g3' },
  { eco: 'E04', name: 'Open Catalan', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3' },
  { eco: 'E06', name: 'Closed Catalan', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O' },
  { eco: 'E12', name: "Queen's Indian Defense", moves: 'd4 Nf6 c4 e6 Nf3 b6' },
  { eco: 'E11', name: 'Bogo-Indian Defense', moves: 'd4 Nf6 c4 e6 Nf3 Bb4+' },
  { eco: 'E20', name: 'Nimzo-Indian Defense', moves: 'd4 Nf6 c4 e6 Nc3 Bb4' },
  { eco: 'E32', name: 'Nimzo-Indian: Classical (4.Qc2)', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2' },
  { eco: 'E46', name: 'Nimzo-Indian: Rubinstein (4.e3)', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O' },
  { eco: 'D80', name: 'Grünfeld Defense', moves: 'd4 Nf6 c4 g6 Nc3 d5' },
  { eco: 'D85', name: 'Grünfeld: Exchange Variation', moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7' },
  { eco: 'E60', name: "King's Indian Defense", moves: 'd4 Nf6 c4 g6' },
  { eco: 'E70', name: "King's Indian: Main Line", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6' },
  { eco: 'E80', name: "King's Indian: Sämisch Variation", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3' },
  { eco: 'E97', name: "King's Indian: Mar del Plata", moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6' },
  { eco: 'A56', name: 'Benoni Defense', moves: 'd4 Nf6 c4 c5 d5' },
  { eco: 'A57', name: 'Benko Gambit', moves: 'd4 Nf6 c4 c5 d5 b5' },
  { eco: 'A80', name: 'Dutch Defense', moves: 'd4 f5' },

  // Flank Openings
  { eco: 'A10', name: 'English Opening', moves: 'c4' },
  { eco: 'A20', name: 'English: Reversed Sicilian', moves: 'c4 e5' },
  { eco: 'A30', name: 'Symmetrical English', moves: 'c4 c5' },
  { eco: 'A04', name: 'Réti Opening', moves: 'Nf3' },
  { eco: 'A07', name: "King's Indian Attack (KIA)", moves: 'Nf3 d5 g3' },
  { eco: 'A01', name: 'Nimzo-Larsen Attack', moves: 'b3' },
];

let cachedOpeningMap: Map<string, OpeningInfo> | null = null;
let cachedOpeningBookFens: Set<string> | null = null;

function buildOpeningCaches(): { map: Map<string, OpeningInfo>; bookFens: Set<string> } {
  if (cachedOpeningMap && cachedOpeningBookFens) {
    return { map: cachedOpeningMap, bookFens: cachedOpeningBookFens };
  }
  const map = new Map<string, OpeningInfo>();
  const bookFens = new Set<string>();

  for (const def of RAW_OPENINGS) {
    let fen = INITIAL_FEN;
    const tokens = def.moves.trim().split(/\s+/);
    let ok = true;
    for (const san of tokens) {
      const res = playSanOnFen(fen, san);
      if (!res) {
        ok = false;
        break;
      }
      fen = res.fen;
      bookFens.add(normalizeEpd(fen));
    }
    if (ok) {
      map.set(normalizeEpd(fen), { eco: def.eco, name: def.name });
    }
  }

  cachedOpeningMap = map;
  cachedOpeningBookFens = bookFens;
  return { map, bookFens };
}

export function isOpeningBookFen(fen: string): boolean {
  return buildOpeningCaches().bookFens.has(normalizeEpd(fen));
}

export function detectOpeningForFenSequence(fensInOrder: string[]): OpeningInfo | null {
  const { map } = buildOpeningCaches();
  let latest: OpeningInfo | null = null;
  for (const fen of fensInOrder) {
    const hit = map.get(normalizeEpd(fen));
    if (hit) latest = hit;
  }
  return latest;
}
