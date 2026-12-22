import { INITIAL_FEN, evaluateGameEnd, getTurnFromFen } from '../chessRules';
import type { LanguageId } from '../../types/chess';
import type { EBoardResolvedMove, EBoardSquareMap } from './types';

export interface OtbSessionState {
  active: boolean;
  startedAtIso: string;
  fens: string[];
  uciMoves: string[];
  sanMoves: string[];
  tags: {
    Event: string;
    Site: string;
    Date: string;
    Round: string;
    White: string;
    Black: string;
    TimeControl: string;
    Result: '*' | '1-0' | '0-1' | '1/2-1/2';
  };
  claimableDraw: 'threefold' | 'fifty-move' | null;
  autoDrawReason: string | null;
  physicalResultGesture: '1-0' | '0-1' | '1/2-1/2' | null;
}

function formatPgnDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}.${mm}.${dd}`;
}

function escapePgnTagValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function detectDgtKingInCenterResult(
  squareMap: EBoardSquareMap
): '1-0' | '0-1' | '1/2-1/2' | null {
  const e4 = squareMap.e4;
  const d4 = squareMap.d4;
  const e5 = squareMap.e5;
  const d5 = squareMap.d5;

  // DGT standard king-in-center result gestures (PR piece identities required):
  // - White King e4 + Black King d5 (both light squares) -> 1-0
  // - White King d4 + Black King e5 (both dark squares)  -> 0-1
  // - Mixed center squares (e4+e5 or d4+d5)              -> 1/2-1/2
  if (e4 === 'K' && d5 === 'k') return '1-0';
  if (d4 === 'K' && e5 === 'k') return '0-1';
  if ((e4 === 'K' && e5 === 'k') || (d4 === 'K' && d5 === 'k')) return '1/2-1/2';

  return null;
}

export function createOtbSession(
  tags?: Partial<OtbSessionState['tags']>,
  initialFen: string = INITIAL_FEN
): OtbSessionState {
  const now = new Date();
  return {
    active: true,
    startedAtIso: now.toISOString(),
    fens: [initialFen],
    uciMoves: [],
    sanMoves: [],
    tags: {
      Event: tags?.Event ?? 'OTB Recorded Game',
      Site: tags?.Site ?? 'Shamata Studio',
      Date: tags?.Date ?? formatPgnDate(now),
      Round: tags?.Round ?? '1',
      White: tags?.White ?? 'White',
      Black: tags?.Black ?? 'Black',
      TimeControl: tags?.TimeControl ?? '-',
      Result: tags?.Result ?? '*',
    },
    claimableDraw: null,
    autoDrawReason: null,
    physicalResultGesture: null,
  };
}

export function appendOtbMove(
  session: OtbSessionState,
  move: EBoardResolvedMove,
  lang: LanguageId = 'en'
): OtbSessionState {
  const nextFens = [...session.fens, move.nextFen];
  const nextUcis = [...session.uciMoves, move.uci];
  const nextSans = [...session.sanMoves, move.san];

  const evaluation = evaluateGameEnd(nextFens, lang, { mode: 'otb-fide' });

  let nextResult = session.tags.Result;
  let claimableDraw: 'threefold' | 'fifty-move' | null = null;
  let autoDrawReason: string | null = null;

  if (evaluation.isOver) {
    if (
      evaluation.resultPgn === '1-0' ||
      evaluation.resultPgn === '0-1' ||
      evaluation.resultPgn === '1/2-1/2'
    ) {
      nextResult = evaluation.resultPgn;
    }
    if (evaluation.status === 'draw' || evaluation.status === 'stalemate') {
      autoDrawReason = evaluation.reason ?? null;
    }
  } else {
    claimableDraw = evaluation.claimableDraw ?? null;
  }

  return {
    ...session,
    fens: nextFens,
    uciMoves: nextUcis,
    sanMoves: nextSans,
    tags: {
      ...session.tags,
      Result: nextResult,
    },
    claimableDraw,
    autoDrawReason,
  };
}

export function claimOtbDraw(session: OtbSessionState): OtbSessionState {
  const reason =
    session.claimableDraw === 'threefold'
      ? 'Draw claimed by threefold repetition.'
      : session.claimableDraw === 'fifty-move'
        ? 'Draw claimed by 50-move rule.'
        : 'Draw agreed / claimed.';
  return {
    ...session,
    tags: {
      ...session.tags,
      Result: '1/2-1/2',
    },
    claimableDraw: null,
    autoDrawReason: reason,
  };
}

export function setOtbResult(
  session: OtbSessionState,
  result: OtbSessionState['tags']['Result'],
  fromPhysicalGesture = false
): OtbSessionState {
  return {
    ...session,
    tags: {
      ...session.tags,
      Result: result,
    },
    physicalResultGesture:
      fromPhysicalGesture && result !== '*' ? result : session.physicalResultGesture,
  };
}

export function exportOtbPgn(session: OtbSessionState): string {
  const headers: string[] = [
    `[Event "${escapePgnTagValue(session.tags.Event)}"]`,
    `[Site "${escapePgnTagValue(session.tags.Site)}"]`,
    `[Date "${escapePgnTagValue(session.tags.Date)}"]`,
    `[Round "${escapePgnTagValue(session.tags.Round)}"]`,
    `[White "${escapePgnTagValue(session.tags.White)}"]`,
    `[Black "${escapePgnTagValue(session.tags.Black)}"]`,
    `[TimeControl "${escapePgnTagValue(session.tags.TimeControl)}"]`,
    `[Result "${escapePgnTagValue(session.tags.Result)}"]`,
  ];

  const startFen = session.fens[0] ?? INITIAL_FEN;
  if (startFen !== INITIAL_FEN) {
    headers.push('[SetUp "1"]');
    headers.push(`[FEN "${escapePgnTagValue(startFen)}"]`);
  }

  const startTurn = getTurnFromFen(startFen);
  const startParts = startFen.trim().split(/\s+/);
  const initialFullmove = Number.parseInt(startParts[5] ?? '1', 10);
  let moveNum = Number.isFinite(initialFullmove) && initialFullmove > 0 ? initialFullmove : 1;
  let turn: 'w' | 'b' = startTurn;

  const tokens: string[] = [];
  for (let i = 0; i < session.sanMoves.length; i++) {
    const san = session.sanMoves[i];
    if (turn === 'w') {
      tokens.push(`${moveNum}. ${san}`);
      turn = 'b';
    } else {
      if (i === 0) {
        tokens.push(`${moveNum}... ${san}`);
      } else {
        tokens.push(san);
      }
      moveNum += 1;
      turn = 'w';
    }
  }
  tokens.push(session.tags.Result);

  return `${headers.join('\n')}\n\n${tokens.join(' ')}\n`;
}
