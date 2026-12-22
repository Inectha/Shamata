import { describe, expect, it } from 'vitest';
import { INITIAL_FEN, evaluateGameEnd, playMoveOnFen } from '../../chessRules';
import { getMainlineNodes, importPgnToTree } from '../../gameTree';
import {
  appendOtbMove,
  claimOtbDraw,
  createOtbSession,
  detectDgtKingInCenterResult,
  exportOtbPgn,
  setOtbResult,
} from '../otbRecordMode';
import type { EBoardResolvedMove } from '../types';

function makeMove(fen: string, from: string, to: string): EBoardResolvedMove {
  const played = playMoveOnFen(fen, from, to);
  if (!played) throw new Error(`Illegal test move ${from}->${to} on ${fen}`);
  return {
    from,
    to,
    uci: played.uci,
    san: played.san,
    isCapture: false,
    isCastle: false,
    isEnPassant: false,
    nextFen: played.fen,
  };
}

describe('OTB Record Mode & FIDE Rules (otbRecordMode.ts)', () => {
  it('treats 3-fold repetition as claimable without locking and 5-fold as automatic draw in otb-fide mode', () => {
    let session = createOtbSession({ White: 'Alice', Black: 'Bob' });
    // Cycle knights Nf3/Ng1 and Nf6/Ng8 to hit 3-fold, then 5-fold
    const cycle = () => {
      const m1 = makeMove(session.fens[session.fens.length - 1], 'g1', 'f3');
      session = appendOtbMove(session, m1);
      const m2 = makeMove(session.fens[session.fens.length - 1], 'g8', 'f6');
      session = appendOtbMove(session, m2);
      const m3 = makeMove(session.fens[session.fens.length - 1], 'f3', 'g1');
      session = appendOtbMove(session, m3);
      const m4 = makeMove(session.fens[session.fens.length - 1], 'f6', 'g8');
      session = appendOtbMove(session, m4);
    };

    cycle(); // repetition 2
    expect(session.claimableDraw).toBeNull();
    expect(session.tags.Result).toBe('*');

    cycle(); // repetition 3 -> claimable, NOT locked
    expect(session.claimableDraw).toBe('threefold');
    expect(session.autoDrawReason).toBeNull();
    expect(session.tags.Result).toBe('*');

    // Standard mode would lock at 3-fold, otb-fide does not
    expect(evaluateGameEnd(session.fens, 'en', { mode: 'standard' }).isOver).toBe(true);
    expect(evaluateGameEnd(session.fens, 'en', { mode: 'otb-fide' }).isOver).toBe(false);

    // Explicit claim locks Result to 1/2-1/2
    const claimed = claimOtbDraw(session);
    expect(claimed.tags.Result).toBe('1/2-1/2');
    expect(claimed.claimableDraw).toBeNull();

    // Continue original un-claimed session to 5-fold -> automatic FIDE draw
    cycle(); // 4
    expect(session.tags.Result).toBe('*');
    cycle(); // 5
    expect(session.tags.Result).toBe('1/2-1/2');
    expect(session.autoDrawReason).toMatch(/fivefold/i);
    expect(session.claimableDraw).toBeNull();
  });

  it('treats 50-move rule as claimable without locking and 75-move rule as automatic draw', () => {
    // 99 halfmoves -> playing 1 quiet king move reaches halfmove 100 (50-move claimable)
    const fen99 = 'k7/8/8/8/8/8/4R3/4K3 w - - 99 60';
    let session = createOtbSession({}, fen99);
    const m100 = makeMove(fen99, 'e1', 'd1');
    session = appendOtbMove(session, m100);
    expect(session.claimableDraw).toBe('fifty-move');
    expect(session.tags.Result).toBe('*');
    expect(session.autoDrawReason).toBeNull();

    // 149 halfmoves -> playing 1 quiet king move reaches halfmove 150 (75-move automatic draw)
    const fen149 = 'k7/8/8/8/8/8/4R3/4K3 w - - 149 85';
    let autoSession = createOtbSession({}, fen149);
    const m150 = makeMove(fen149, 'e1', 'd1');
    autoSession = appendOtbMove(autoSession, m150);
    expect(autoSession.tags.Result).toBe('1/2-1/2');
    expect(autoSession.autoDrawReason).toMatch(/75-move/i);
    expect(autoSession.claimableDraw).toBeNull();
  });

  it('detects DGT king-in-center physical result gestures and records physicalResultGesture', () => {
    expect(detectDgtKingInCenterResult({ e4: 'K', d5: 'k' })).toBe('1-0');
    expect(detectDgtKingInCenterResult({ d4: 'K', e5: 'k' })).toBe('0-1');
    expect(detectDgtKingInCenterResult({ e4: 'K', e5: 'k' })).toBe('1/2-1/2');
    expect(detectDgtKingInCenterResult({ d4: 'K', d5: 'k' })).toBe('1/2-1/2');
    expect(detectDgtKingInCenterResult({ e4: '?', d5: '?' })).toBeNull();
    expect(detectDgtKingInCenterResult({ e1: 'K', e8: 'k' })).toBeNull();

    const session = createOtbSession();
    const updated = setOtbResult(session, '1-0', true);
    expect(updated.tags.Result).toBe('1-0');
    expect(updated.physicalResultGesture).toBe('1-0');
  });

  it('round-trips exportOtbPgn through importPgnToTree for standard and custom FEN sessions', () => {
    let session = createOtbSession({
      Event: 'Club Championship',
      Site: 'Amsterdam',
      Date: '2026.12.21',
      Round: '4',
      White: 'Player A',
      Black: 'Player B',
    });
    session = appendOtbMove(session, makeMove(INITIAL_FEN, 'e2', 'e4'));
    session = appendOtbMove(session, makeMove(session.fens[session.fens.length - 1], 'c7', 'c5'));
    session = appendOtbMove(session, makeMove(session.fens[session.fens.length - 1], 'g1', 'f3'));
    session = setOtbResult(session, '1-0', true);

    const pgn = exportOtbPgn(session);
    expect(pgn).toContain('[Event "Club Championship"]');
    expect(pgn).toContain('1. e4 c5 2. Nf3 1-0');

    const tree = importPgnToTree(pgn);
    expect(tree).not.toBeNull();
    const mainline = getMainlineNodes(tree!);
    expect(mainline.slice(1).map((n) => n.san)).toEqual(['e4', 'c5', 'Nf3']);
    expect(tree!.headers.Result).toBe('1-0');

    // Custom FEN starting with Black to move
    const customFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    let blackStart = createOtbSession({ Result: '*' }, customFen);
    blackStart = appendOtbMove(blackStart, makeMove(customFen, 'e7', 'e5'));
    const customPgn = exportOtbPgn(blackStart);
    expect(customPgn).toContain('[SetUp "1"]');
    expect(customPgn).toContain('1... e5 *');
    const customTree = importPgnToTree(customPgn);
    expect(customTree).not.toBeNull();
    expect(getMainlineNodes(customTree!).slice(1).map((n) => n.san)).toEqual(['e5']);
  });
});
