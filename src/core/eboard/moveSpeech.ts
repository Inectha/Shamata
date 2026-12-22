export interface MoveSpeechOptions {
  lang: 'en' | 'nl';
  natoPhonetic?: boolean;
  evalSpoilerLocked?: boolean;
}

const NATO_PHONETIC: Record<string, string> = {
  a: 'Alpha',
  b: 'Bravo',
  c: 'Charlie',
  d: 'Delta',
  e: 'Echo',
  f: 'Foxtrot',
  g: 'Golf',
  h: 'Hotel',
};

const EN_PIECE_NAME: Record<string, string> = {
  K: 'king',
  Q: 'queen',
  R: 'rook',
  B: 'bishop',
  N: 'knight',
  P: 'pawn',
};

const NL_PIECE_NOUN: Record<string, string> = {
  K: 'koning',
  Q: 'dame',
  R: 'toren',
  B: 'loper',
  N: 'paard',
  P: 'pion',
};

function formatFileLetter(fileChar: string, natoPhonetic?: boolean): string {
  const lower = fileChar.toLowerCase();
  if (natoPhonetic && NATO_PHONETIC[lower]) {
    return NATO_PHONETIC[lower];
  }
  return lower.toUpperCase();
}

function formatSquareSpeech(square: string, natoPhonetic?: boolean): string {
  const s = square.trim().toLowerCase();
  if (s.length !== 2) return square;
  return `${formatFileLetter(s[0], natoPhonetic)} ${s[1]}`;
}

function formatDisambiguator(disambig: string, natoPhonetic?: boolean): string {
  if (!disambig) return '';
  if (disambig.length === 2 && /^[a-h][1-8]$/i.test(disambig)) {
    return formatSquareSpeech(disambig, natoPhonetic);
  }
  return disambig
    .split('')
    .map((ch) => (/^[a-h]$/i.test(ch) ? formatFileLetter(ch, natoPhonetic) : ch))
    .join(' ');
}

function formatColoredPiece(
  pieceLetter: string,
  color: 'w' | 'b',
  lang: 'en' | 'nl'
): string {
  const upper = pieceLetter.toUpperCase();
  if (lang === 'nl') {
    const noun = NL_PIECE_NOUN[upper] ?? 'stuk';
    // Dutch neuter noun "het paard" takes uninflected "wit paard" / "zwart paard";
    // "de"-nouns (koning, dame, toren, loper, pion) take inflected "witte" / "zwarte".
    if (upper === 'N') {
      return `${color === 'w' ? 'wit' : 'zwart'} ${noun}`;
    }
    return `${color === 'w' ? 'witte' : 'zwarte'} ${noun}`;
  }
  const noun = EN_PIECE_NAME[upper] ?? 'piece';
  return `${color === 'w' ? 'White' : 'Black'} ${noun}`;
}

function stripEvalSpoilers(text: string): string {
  return text
    .replace(/\(\s*[+-]?\d+(?:\.\d+)?\s*\)/g, '')
    .replace(/\[\s*[+-]?\d+(?:\.\d+)?\s*\]/g, '')
    .replace(/\(\s*[+-]?#\d+\s*\)/g, '')
    .replace(/\[\s*[+-]?#\d+\s*\]/g, '')
    .replace(/\beval\s*[:=]?\s*[+-]?\d+(?:\.\d+)?/gi, '')
    .replace(/\bcp\s*[:=]?\s*[+-]?\d+/gi, '')
    .replace(/\s+[+-]\d+(?:\.\d+)?\b/g, '')
    .replace(/\s+#\d+\b/g, '')
    .trim();
}

function cleanMoveToken(raw: string, evalSpoilerLocked?: boolean): string {
  let text = raw.trim();
  if (evalSpoilerLocked) {
    text = stripEvalSpoilers(text);
  }
  // Strip NAGs and annotation glyphs while preserving + / # / =
  text = text.replace(/\$\d+/g, '').replace(/[!?]+/g, '').trim();
  // Take first whitespace-delimited token if extra text remains
  const firstToken = text.split(/\s+/)[0] ?? '';
  return firstToken;
}

export function formatMoveSpeechText(
  san: string,
  uci: string,
  color: 'w' | 'b',
  options: MoveSpeechOptions
): string {
  const { lang, natoPhonetic = false, evalSpoilerLocked = false } = options;
  const cleanedSan = cleanMoveToken(san, evalSpoilerLocked);
  const cleanedUci = cleanMoveToken(uci, evalSpoilerLocked).toLowerCase();

  const colorWord =
    lang === 'nl' ? (color === 'w' ? 'Wit' : 'Zwart') : color === 'w' ? 'White' : 'Black';

  // Detect check / checkmate suffix
  const isMate = cleanedSan.endsWith('#');
  const isCheck = !isMate && cleanedSan.endsWith('+');
  const sanCore = cleanedSan.replace(/[+#]+$/, '');

  const checkSuffix = isMate
    ? lang === 'nl'
      ? ', schaakmat'
      : ', checkmate'
    : isCheck
      ? lang === 'nl'
        ? ', schaak'
        : ', check'
      : '';

  // Castling
  if (/^(?:O-O-O|0-0-0)$/i.test(sanCore)) {
    const base =
      lang === 'nl' ? `${colorWord} rokeert lang` : `${colorWord} castles queenside`;
    return `${base}${checkSuffix}`;
  }
  if (/^(?:O-O|0-0)$/i.test(sanCore)) {
    const base =
      lang === 'nl' ? `${colorWord} rokeert kort` : `${colorWord} castles kingside`;
    return `${base}${checkSuffix}`;
  }

  // SAN piece move: e.g. Nf3, Nbd2, Nxf3, R1e1, Qh4xe1
  const pieceMatch = /^([KQRBN])([a-h]?[1-8]?)(x?)([a-h][1-8])(?:=([QRBN]))?$/.exec(sanCore);
  if (pieceMatch) {
    const [, pieceChar, disambig, capture, targetSq, promoChar] = pieceMatch;
    const pieceLabel = formatColoredPiece(pieceChar, color, lang);
    const disambigLabel = formatDisambiguator(disambig, natoPhonetic);
    const targetLabel = formatSquareSpeech(targetSq, natoPhonetic);

    const parts: string[] = [pieceLabel];
    if (disambigLabel) {
      parts.push(disambigLabel);
    }
    if (capture === 'x') {
      parts.push(lang === 'nl' ? 'slaat' : 'takes');
    } else if (disambigLabel) {
      parts.push(lang === 'nl' ? 'naar' : 'to');
    }
    parts.push(targetLabel);

    if (promoChar) {
      const promoNoun =
        lang === 'nl'
          ? (NL_PIECE_NOUN[promoChar] ?? 'dame')
          : (EN_PIECE_NAME[promoChar] ?? 'queen');
      parts.push(lang === 'nl' ? `promoveert tot ${promoNoun}` : `promotes to ${promoNoun}`);
    }

    return `${parts.join(' ')}${checkSuffix}`;
  }

  // SAN pawn move: e.g. e4, exd5, e8=Q, dxe8=N
  const pawnMatch = /^(?:([a-h])x)?([a-h][1-8])(?:=([QRBN]))?$/.exec(sanCore);
  if (pawnMatch) {
    const [, captureFile, targetSq, promoChar] = pawnMatch;
    const targetLabel = formatSquareSpeech(targetSq, natoPhonetic);
    const parts: string[] = [colorWord];

    if (captureFile) {
      parts.push(formatFileLetter(captureFile, natoPhonetic));
      parts.push(lang === 'nl' ? 'slaat' : 'takes');
    }
    parts.push(targetLabel);

    if (promoChar) {
      const promoNoun =
        lang === 'nl'
          ? (NL_PIECE_NOUN[promoChar] ?? 'dame')
          : (EN_PIECE_NAME[promoChar] ?? 'queen');
      parts.push(lang === 'nl' ? `promoveert tot ${promoNoun}` : `promotes to ${promoNoun}`);
    }

    return `${parts.join(' ')}${checkSuffix}`;
  }

  // Fallback to UCI format: e.g. g1f3, e7e8q
  const uciMatch = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(cleanedUci);
  if (uciMatch) {
    const [, fromSq, toSq, promoLower] = uciMatch;
    const fromLabel = formatSquareSpeech(fromSq, natoPhonetic);
    const toLabel = formatSquareSpeech(toSq, natoPhonetic);
    const connector = lang === 'nl' ? 'naar' : 'to';
    let out = `${colorWord} ${fromLabel} ${connector} ${toLabel}`;
    if (promoLower) {
      const promoUpper = promoLower.toUpperCase();
      const promoNoun =
        lang === 'nl'
          ? (NL_PIECE_NOUN[promoUpper] ?? 'dame')
          : (EN_PIECE_NAME[promoUpper] ?? 'queen');
      out += lang === 'nl' ? ` promoveert tot ${promoNoun}` : ` promotes to ${promoNoun}`;
    }
    return `${out}${checkSuffix}`;
  }

  return cleanedSan || cleanedUci;
}
