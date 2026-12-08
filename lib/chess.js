'use strict';
/*
 * PN4 chess core: full legal move generation, FEN/SAN/PGN, evaluation and
 * alpha-beta search. Zero dependencies; runs in Node and in the browser.
 *
 * Board model: board[64], index 0 = a1, 63 = h8. Pieces are single letters,
 * uppercase = White, lowercase = Black, null = empty square.
 */

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FILES = 'abcdefgh';
const VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
const MATE = 100000;

// Piece-square tables, written rank 8 first (row 0) down to rank 1.
const PST = {
  p: [
     0,  0,  0,  0,  0,  0,  0,  0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
     5,  5, 10, 25, 25, 10,  5,  5,
     0,  0,  0, 20, 20,  0,  0,  0,
     5, -5,-10,  0,  0,-10, -5,  5,
     5, 10, 10,-20,-20, 10, 10,  5,
     0,  0,  0,  0,  0,  0,  0,  0],
  n: [
    -50,-40,-30,-30,-30,-30,-40,-50,
    -40,-20,  0,  0,  0,  0,-20,-40,
    -30,  0, 10, 15, 15, 10,  0,-30,
    -30,  5, 15, 20, 20, 15,  5,-30,
    -30,  0, 15, 20, 20, 15,  0,-30,
    -30,  5, 10, 15, 15, 10,  5,-30,
    -40,-20,  0,  5,  5,  0,-20,-40,
    -50,-40,-30,-30,-30,-30,-40,-50],
  b: [
    -20,-10,-10,-10,-10,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5, 10, 10,  5,  0,-10,
    -10,  5,  5, 10, 10,  5,  5,-10,
    -10,  0, 10, 10, 10, 10,  0,-10,
    -10, 10, 10, 10, 10, 10, 10,-10,
    -10,  5,  0,  0,  0,  0,  5,-10,
    -20,-10,-10,-10,-10,-10,-10,-20],
  r: [
     0,  0,  0,  0,  0,  0,  0,  0,
     5, 10, 10, 10, 10, 10, 10,  5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
    -5,  0,  0,  0,  0,  0,  0, -5,
     0,  0,  0,  5,  5,  0,  0,  0],
  q: [
    -20,-10,-10, -5, -5,-10,-10,-20,
    -10,  0,  0,  0,  0,  0,  0,-10,
    -10,  0,  5,  5,  5,  5,  0,-10,
     -5,  0,  5,  5,  5,  5,  0, -5,
      0,  0,  5,  5,  5,  5,  0, -5,
    -10,  5,  5,  5,  5,  5,  0,-10,
    -10,  0,  5,  0,  0,  0,  0,-10,
    -20,-10,-10, -5, -5,-10,-10,-20],
  k: [
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20,
    -10,-20,-20,-20,-20,-20,-20,-10,
     20, 20,  0,  0,  0,  0, 20, 20,
     20, 30, 10,  0,  0, 10, 30, 20],
};
const KING_ENDGAME = [
    -50,-40,-30,-20,-20,-30,-40,-50,
    -30,-20,-10,  0,  0,-10,-20,-30,
    -30,-10, 20, 30, 30, 20,-10,-30,
    -30,-10, 30, 40, 40, 30,-10,-30,
    -30,-10, 30, 40, 40, 30,-10,-30,
    -30,-10, 20, 30, 30, 20,-10,-30,
    -30,-30,  0,  0,  0,  0,-30,-30,
    -50,-30,-30,-30,-30,-30,-30,-50];

const KNIGHT_DELTAS = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const KING_DELTAS = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const BISHOP_DIRS = [[1,1],[1,-1],[-1,1],[-1,-1]];
const ROOK_DIRS = [[1,0],[-1,0],[0,1],[0,-1]];

const fileOf = (sq) => sq % 8;
const rankOf = (sq) => (sq / 8) | 0;
const sqName = (sq) => FILES[fileOf(sq)] + (rankOf(sq) + 1);
const parseSq = (name) => {
  if (!/^[a-h][1-8]$/.test(name)) return -1;
  return (name.charCodeAt(1) - 49) * 8 + (name.charCodeAt(0) - 97);
};
const isWhite = (piece) => piece !== null && piece === piece.toUpperCase();

function emptyState() {
  return {
    board: new Array(64).fill(null),
    turn: 'w',
    castling: { K: false, Q: false, k: false, q: false },
    ep: -1,
    halfmove: 0,
    fullmove: 1,
  };
}

function cloneState(s) {
  return {
    board: s.board.slice(),
    turn: s.turn,
    castling: { ...s.castling },
    ep: s.ep,
    halfmove: s.halfmove,
    fullmove: s.fullmove,
  };
}

function parseFEN(fen) {
  const parts = String(fen).trim().split(/\s+/);
  if (parts.length < 2) throw new Error('Invalid FEN: expected at least board and side to move');
  const s = emptyState();
  const rows = parts[0].split('/');
  if (rows.length !== 8) throw new Error('Invalid FEN: board must have 8 ranks');
  let whiteKings = 0, blackKings = 0;
  for (let r = 0; r < 8; r++) {
    const rank = 7 - r;
    let file = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') { file += Number(ch); continue; }
      if (!'pnbrqkPNBRQK'.includes(ch)) throw new Error(`Invalid FEN: bad piece "${ch}"`);
      if (file > 7) throw new Error('Invalid FEN: rank overflows');
      s.board[rank * 8 + file] = ch;
      if (ch === 'K') whiteKings++;
      if (ch === 'k') blackKings++;
      file++;
    }
    if (file !== 8) throw new Error(`Invalid FEN: rank ${rank + 1} does not sum to 8`);
  }
  if (whiteKings !== 1 || blackKings !== 1) throw new Error('Invalid FEN: exactly one king per side is required');
  if (parts[1] !== 'w' && parts[1] !== 'b') throw new Error('Invalid FEN: side to move must be w or b');
  s.turn = parts[1];
  const cast = parts[2] || '-';
  s.castling = { K: cast.includes('K'), Q: cast.includes('Q'), k: cast.includes('k'), q: cast.includes('q') };
  s.ep = parts[3] && parts[3] !== '-' ? parseSq(parts[3]) : -1;
  if (parts[3] && parts[3] !== '-' && s.ep < 0) throw new Error('Invalid FEN: bad en-passant square');
  s.halfmove = parts[4] !== undefined ? Number(parts[4]) : 0;
  s.fullmove = parts[5] !== undefined ? Number(parts[5]) : 1;
  if (!Number.isInteger(s.halfmove) || s.halfmove < 0) throw new Error('Invalid FEN: bad halfmove clock');
  if (!Number.isInteger(s.fullmove) || s.fullmove < 1) throw new Error('Invalid FEN: bad fullmove number');
  return s;
}

function toFEN(s) {
  const rows = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = '', empty = 0;
    for (let file = 0; file < 8; file++) {
      const p = s.board[rank * 8 + file];
      if (!p) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      row += p;
    }
    if (empty) row += empty;
    rows.push(row);
  }
  const cast = ['K', 'Q', 'k', 'q'].filter((c) => s.castling[c]).join('') || '-';
  return `${rows.join('/')} ${s.turn} ${cast} ${s.ep >= 0 ? sqName(s.ep) : '-'} ${s.halfmove} ${s.fullmove}`;
}

function positionKey(s) {
  return toFEN(s).split(' ').slice(0, 4).join(' ');
}

function findKing(board, white) {
  const target = white ? 'K' : 'k';
  for (let i = 0; i < 64; i++) if (board[i] === target) return i;
  return -1;
}

function isSquareAttacked(board, sq, byWhite) {
  const f = fileOf(sq), r = rankOf(sq);
  // Pawns: a white pawn attacks from one rank below the target.
  const pawn = byWhite ? 'P' : 'p';
  const pr = byWhite ? r - 1 : r + 1;
  if (pr >= 0 && pr < 8) {
    for (const df of [-1, 1]) {
      const pf = f + df;
      if (pf >= 0 && pf < 8 && board[pr * 8 + pf] === pawn) return true;
    }
  }
  const knight = byWhite ? 'N' : 'n';
  for (const [df, dr] of KNIGHT_DELTAS) {
    const nf = f + df, nr = r + dr;
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && board[nr * 8 + nf] === knight) return true;
  }
  const king = byWhite ? 'K' : 'k';
  for (const [df, dr] of KING_DELTAS) {
    const nf = f + df, nr = r + dr;
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && board[nr * 8 + nf] === king) return true;
  }
  const bishop = byWhite ? 'B' : 'b', rook = byWhite ? 'R' : 'r', queen = byWhite ? 'Q' : 'q';
  for (const [df, dr] of BISHOP_DIRS) {
    let nf = f + df, nr = r + dr;
    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      const p = board[nr * 8 + nf];
      if (p) { if (p === bishop || p === queen) return true; break; }
      nf += df; nr += dr;
    }
  }
  for (const [df, dr] of ROOK_DIRS) {
    let nf = f + df, nr = r + dr;
    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      const p = board[nr * 8 + nf];
      if (p) { if (p === rook || p === queen) return true; break; }
      nf += df; nr += dr;
    }
  }
  return false;
}

function inCheck(s, white) {
  return isSquareAttacked(s.board, findKing(s.board, white), !white);
}

function pseudoMoves(s) {
  const moves = [];
  const white = s.turn === 'w';
  const board = s.board;
  const push = (from, to, extra) => moves.push(Object.assign(
    { from, to, piece: board[from], captured: board[to] || null, promotion: null, castle: null, epCapture: false, doublePush: false },
    extra || {}));

  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (!piece || isWhite(piece) !== white) continue;
    const f = fileOf(sq), r = rankOf(sq);
    const type = piece.toLowerCase();

    if (type === 'p') {
      const dir = white ? 1 : -1;
      const startRank = white ? 1 : 6;
      const promoRank = white ? 7 : 0;
      const oneR = r + dir;
      if (oneR >= 0 && oneR < 8 && !board[oneR * 8 + f]) {
        if (oneR === promoRank) {
          for (const pr of ['q', 'r', 'b', 'n']) push(sq, oneR * 8 + f, { promotion: white ? pr.toUpperCase() : pr });
        } else {
          push(sq, oneR * 8 + f);
          const twoR = r + 2 * dir;
          if (r === startRank && !board[twoR * 8 + f]) push(sq, twoR * 8 + f, { doublePush: true });
        }
      }
      for (const df of [-1, 1]) {
        const nf = f + df, nr = r + dir;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const to = nr * 8 + nf;
        const target = board[to];
        if (target && isWhite(target) !== white) {
          if (nr === promoRank) {
            for (const pr of ['q', 'r', 'b', 'n']) push(sq, to, { promotion: white ? pr.toUpperCase() : pr });
          } else push(sq, to);
        } else if (!target && to === s.ep) {
          push(sq, to, { captured: white ? 'p' : 'P', epCapture: true });
        }
      }
    } else if (type === 'n' || type === 'k') {
      const deltas = type === 'n' ? KNIGHT_DELTAS : KING_DELTAS;
      for (const [df, dr] of deltas) {
        const nf = f + df, nr = r + dr;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const to = nr * 8 + nf;
        if (!board[to] || isWhite(board[to]) !== white) push(sq, to);
      }
      if (type === 'k') addCastling(s, sq, white, push);
    } else {
      const dirs = type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : BISHOP_DIRS.concat(ROOK_DIRS);
      for (const [df, dr] of dirs) {
        let nf = f + df, nr = r + dr;
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          const to = nr * 8 + nf;
          if (!board[to]) push(sq, to);
          else { if (isWhite(board[to]) !== white) push(sq, to); break; }
          nf += df; nr += dr;
        }
      }
    }
  }
  return moves;
}

function addCastling(s, kingSq, white, push) {
  const board = s.board;
  const home = white ? 0 : 56; // a1 / a8
  if (kingSq !== home + 4) return;
  const enemy = !white;
  const rights = white ? ['K', 'Q'] : ['k', 'q'];
  const rook = white ? 'R' : 'r';
  // King side: f,g empty; e,f,g not attacked; rook on h.
  if (s.castling[rights[0]] && board[home + 7] === rook && !board[home + 5] && !board[home + 6]
      && !isSquareAttacked(board, home + 4, enemy)
      && !isSquareAttacked(board, home + 5, enemy)
      && !isSquareAttacked(board, home + 6, enemy)) {
    push(kingSq, home + 6, { castle: rights[0] });
  }
  // Queen side: b,c,d empty; e,d,c not attacked; rook on a.
  if (s.castling[rights[1]] && board[home + 0] === rook && !board[home + 1] && !board[home + 2] && !board[home + 3]
      && !isSquareAttacked(board, home + 4, enemy)
      && !isSquareAttacked(board, home + 3, enemy)
      && !isSquareAttacked(board, home + 2, enemy)) {
    push(kingSq, home + 2, { castle: rights[1] });
  }
}

// Applies a move in place; returns an undo record for unmakeMove.
function makeMove(s, m) {
  const undo = {
    captured: m.captured, ep: s.ep, halfmove: s.halfmove,
    castling: { ...s.castling }, fullmove: s.fullmove,
  };
  const white = s.turn === 'w';
  s.board[m.from] = null;
  if (m.epCapture) s.board[m.to + (white ? -8 : 8)] = null;
  s.board[m.to] = m.promotion || m.piece;
  if (m.castle) {
    const home = white ? 0 : 56;
    if (m.to === home + 6) { s.board[home + 5] = s.board[home + 7]; s.board[home + 7] = null; }
    else { s.board[home + 3] = s.board[home + 0]; s.board[home + 0] = null; }
  }
  // Castling rights.
  if (m.piece === 'K') { s.castling.K = false; s.castling.Q = false; }
  if (m.piece === 'k') { s.castling.k = false; s.castling.q = false; }
  const rookHomes = { 0: 'Q', 7: 'K', 56: 'q', 63: 'k' };
  if (rookHomes[m.from]) s.castling[rookHomes[m.from]] = false;
  if (rookHomes[m.to]) s.castling[rookHomes[m.to]] = false;
  s.ep = m.doublePush ? (m.from + m.to) / 2 : -1;
  s.halfmove = (m.piece.toLowerCase() === 'p' || m.captured) ? 0 : s.halfmove + 1;
  if (!white) s.fullmove++;
  s.turn = white ? 'b' : 'w';
  return undo;
}

function unmakeMove(s, m, undo) {
  const white = s.turn === 'b'; // side that just moved
  s.turn = white ? 'w' : 'b';
  s.ep = undo.ep;
  s.halfmove = undo.halfmove;
  s.castling = undo.castling;
  s.fullmove = undo.fullmove;
  if (m.castle) {
    const home = white ? 0 : 56;
    if (m.to === home + 6) { s.board[home + 7] = s.board[home + 5]; s.board[home + 5] = null; }
    else { s.board[home + 0] = s.board[home + 3]; s.board[home + 3] = null; }
  }
  s.board[m.from] = m.piece;
  s.board[m.to] = m.epCapture ? null : (undo.captured || null);
  if (m.epCapture) s.board[m.to + (white ? -8 : 8)] = undo.captured;
}

function legalMoves(s) {
  const white = s.turn === 'w';
  const result = [];
  for (const m of pseudoMoves(s)) {
    const undo = makeMove(s, m);
    if (!isSquareAttacked(s.board, findKing(s.board, white), !white)) result.push(m);
    unmakeMove(s, m, undo);
  }
  return result;
}

function insufficientMaterial(board) {
  const pieces = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p || p.toLowerCase() === 'k') continue;
    pieces.push({ p: p.toLowerCase(), sq: i, white: isWhite(p) });
  }
  if (pieces.length === 0) return true;
  if (pieces.length === 1) return pieces[0].p === 'b' || pieces[0].p === 'n';
  if (pieces.length === 2 && pieces.every((x) => x.p === 'b') && pieces[0].white !== pieces[1].white) {
    const colour = (sq) => (fileOf(sq) + rankOf(sq)) % 2;
    return colour(pieces[0].sq) === colour(pieces[1].sq);
  }
  return false;
}

// status: 'ongoing' | 'checkmate' | 'stalemate' | 'draw'
function gameStatus(s) {
  const moves = legalMoves(s);
  const check = inCheck(s, s.turn === 'w');
  if (moves.length === 0) {
    return check
      ? { status: 'checkmate', winner: s.turn === 'w' ? 'black' : 'white', check, legalMoves: 0 }
      : { status: 'stalemate', winner: null, check, legalMoves: 0 };
  }
  if (s.halfmove >= 100) return { status: 'draw', reason: 'fifty-move rule', winner: null, check, legalMoves: moves.length };
  if (insufficientMaterial(s.board)) return { status: 'draw', reason: 'insufficient material', winner: null, check, legalMoves: moves.length };
  return { status: 'ongoing', winner: null, check, legalMoves: moves.length };
}

function moveToUCI(m) {
  return sqName(m.from) + sqName(m.to) + (m.promotion ? m.promotion.toLowerCase() : '');
}

function moveToSAN(s, m) {
  let san;
  if (m.castle) {
    san = (m.castle === 'K' || m.castle === 'k') ? 'O-O' : 'O-O-O';
  } else if (m.piece.toLowerCase() === 'p') {
    san = m.captured ? FILES[fileOf(m.from)] + 'x' + sqName(m.to) : sqName(m.to);
    if (m.promotion) san += '=' + m.promotion.toUpperCase();
  } else {
    san = m.piece.toUpperCase();
    // Disambiguation against other same-type pieces that can also reach m.to.
    const others = legalMoves(s).filter((x) =>
      x.to === m.to && x.from !== m.from && x.piece === m.piece);
    if (others.length) {
      const sameFile = others.some((x) => fileOf(x.from) === fileOf(m.from));
      const sameRank = others.some((x) => rankOf(x.from) === rankOf(m.from));
      if (!sameFile) san += FILES[fileOf(m.from)];
      else if (!sameRank) san += String(rankOf(m.from) + 1);
      else san += sqName(m.from);
    }
    if (m.captured) san += 'x';
    san += sqName(m.to);
  }
  const undo = makeMove(s, m);
  const opponentWhite = s.turn === 'w';
  if (inCheck(s, opponentWhite)) san += legalMoves(s).length === 0 ? '#' : '+';
  unmakeMove(s, m, undo);
  return san;
}

// Accepts SAN ("Nf3", "exd8=Q+", "O-O") or UCI ("g1f3", "e7e8q").
function parseMove(s, text) {
  const input = String(text).trim();
  const moves = legalMoves(s);
  const uci = input.toLowerCase().replace(/[^a-h1-8qrbn]/g, '');
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
    const found = moves.find((m) => moveToUCI(m) === uci);
    if (found) return found;
  }
  const wanted = input.replace(/[!?]+$/, '').replace(/[+#]$/, '');
  for (const m of moves) {
    const san = moveToSAN(s, m).replace(/[+#]$/, '');
    if (san === wanted || san.replace(/=/g, '') === wanted.replace(/=/g, '')) return m;
  }
  return null;
}

function perft(s, depth) {
  if (depth === 0) return 1;
  const moves = legalMoves(s);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const m of moves) {
    const undo = makeMove(s, m);
    nodes += perft(s, depth - 1);
    unmakeMove(s, m, undo);
  }
  return nodes;
}

// Static evaluation in centipawns, from White's perspective.
function evaluate(s) {
  let score = 0;
  let whiteBishops = 0, blackBishops = 0, queens = 0, rooks = 0, minors = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = s.board[sq];
    if (!p) continue;
    const type = p.toLowerCase();
    if (type === 'q') queens++;
    else if (type === 'r') rooks++;
    else if (type === 'b' || type === 'n') minors++;
  }
  const endgame = queens === 0 || (queens === 2 && rooks === 0 && minors <= 2);
  for (let sq = 0; sq < 64; sq++) {
    const p = s.board[sq];
    if (!p) continue;
    const type = p.toLowerCase();
    const white = isWhite(p);
    const table = (type === 'k' && endgame) ? KING_ENDGAME : PST[type];
    const idx = white ? (7 - rankOf(sq)) * 8 + fileOf(sq) : rankOf(sq) * 8 + fileOf(sq);
    const value = VALUES[type] + table[idx];
    score += white ? value : -value;
    if (type === 'b') { if (white) whiteBishops++; else blackBishops++; }
  }
  if (whiteBishops >= 2) score += 30;
  if (blackBishops >= 2) score -= 30;
  return score;
}

function orderMoves(moves, pvMove) {
  for (const m of moves) {
    let score = 0;
    if (pvMove && m.from === pvMove.from && m.to === pvMove.to && m.promotion === pvMove.promotion) score += 1000000;
    if (m.captured) score += 100000 + 10 * VALUES[m.captured.toLowerCase()] - VALUES[m.piece.toLowerCase()] / 10;
    if (m.promotion) score += 90000 + VALUES[m.promotion.toLowerCase()];
    m._order = score;
  }
  moves.sort((a, b) => b._order - a._order);
  return moves;
}

function quiescence(s, alpha, beta, ply, ctx) {
  ctx.nodes++;
  const standPat = (s.turn === 'w' ? 1 : -1) * evaluate(s);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  const captures = orderMoves(legalMoves(s).filter((m) => m.captured || m.promotion), null);
  for (const m of captures) {
    const undo = makeMove(s, m);
    const score = -quiescence(s, -beta, -alpha, ply + 1, ctx);
    unmakeMove(s, m, undo);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(s, depth, alpha, beta, ply, ctx, pv) {
  if (ctx.deadline && (ctx.nodes & 2047) === 0 && Date.now() > ctx.deadline) {
    ctx.aborted = true;
    return alpha;
  }
  if (depth === 0) return quiescence(s, alpha, beta, ply, ctx);
  ctx.nodes++;
  const moves = orderMoves(legalMoves(s), pv && pv[0]);
  if (moves.length === 0) {
    return inCheck(s, s.turn === 'w') ? -MATE + ply : 0;
  }
  if (s.halfmove >= 100 || insufficientMaterial(s.board)) return 0;
  let best = -Infinity;
  let bestLine = [];
  for (const m of moves) {
    const childPv = [];
    const undo = makeMove(s, m);
    const score = -negamax(s, depth - 1, -beta, -alpha, ply + 1, ctx, childPv);
    unmakeMove(s, m, undo);
    if (ctx.aborted) return alpha;
    if (score > best) { best = score; bestLine = [m].concat(childPv); }
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  if (pv) { pv.length = 0; pv.push(...bestLine); }
  return best;
}

/*
 * Finds the best move for the side to move.
 * Options: { depth } fixed depth, or { timeMs } iterative deepening budget.
 * Returns { move, uci, san, scoreCp, mateIn, pv (UCI list), pvSan, nodes, depth }
 * scoreCp is from the side-to-move perspective. mateIn is signed moves-to-mate
 * (positive = side to move mates), or null.
 */
function findBestMove(s, options) {
  const opts = options || {};
  const moves = legalMoves(s);
  if (moves.length === 0) return null;
  const maxDepth = opts.depth || 4;
  const ctx = { nodes: 0, aborted: false, deadline: opts.timeMs ? Date.now() + opts.timeMs : 0 };
  let best = null;
  // Always iterative-deepening: it orders moves from the previous iteration
  // and, crucially, lets a mate search stop as soon as a forced mate is
  // proven instead of searching the full requested depth.
  for (let depth = 1; depth <= (opts.timeMs ? 12 : maxDepth); depth++) {
    const pv = best ? best.pvMoves.slice() : [];
    const score = negamax(s, depth, -Infinity, Infinity, 0, ctx, pv);
    if (ctx.aborted && best) break;
    if (pv.length) {
      best = { scoreCp: score, pvMoves: pv, depth };
    }
    if (Math.abs(score) > MATE - 1000) break; // forced mate found; deeper search adds nothing
    if (ctx.deadline && Date.now() > ctx.deadline) break;
  }
  if (!best) { // time ran out before depth 1 finished (very unlikely): fall back to first move
    best = { scoreCp: 0, pvMoves: [moves[0]], depth: 0 };
  }
  const move = best.pvMoves[0];
  const pvSan = [];
  const work = cloneState(s);
  for (const m of best.pvMoves) {
    const legal = parseMove(work, moveToUCI(m));
    if (!legal) break;
    pvSan.push(moveToSAN(work, legal));
    makeMove(work, legal);
  }
  let mateIn = null;
  if (Math.abs(best.scoreCp) > MATE - 1000) {
    const plies = MATE - Math.abs(best.scoreCp);
    mateIn = Math.ceil(plies / 2) * Math.sign(best.scoreCp);
  }
  return {
    move,
    uci: moveToUCI(move),
    san: moveToSAN(s, move),
    scoreCp: best.scoreCp,
    mateIn,
    pv: best.pvMoves.map(moveToUCI),
    pvSan,
    nodes: ctx.nodes,
    depth: best.depth,
  };
}

// --- PGN -------------------------------------------------------------------

function exportPGN(sans, headers) {
  const head = Object.assign({ Event: 'Casual game', Site: 'PN4', Date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'), Round: '-', White: 'White', Black: 'Black', Result: '*' }, headers || {});
  const lines = Object.entries(head).map(([k, v]) => `[${k} "${v}"]`);
  lines.push('');
  let body = '';
  sans.forEach((san, i) => {
    if (i % 2 === 0) body += `${i / 2 + 1}. `;
    body += san + ' ';
  });
  body += head.Result;
  lines.push(body.trim());
  return lines.join('\n') + '\n';
}

// Replays a PGN from the start position (or a [FEN "..."] header if present).
// Returns { state, sans, result }.
function importPGN(pgn) {
  const fenMatch = String(pgn).match(/\[FEN\s+"([^"]+)"\]/);
  const s = fenMatch ? parseFEN(fenMatch[1]) : parseFEN(START_FEN);
  const body = String(pgn)
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\$\d+/g, ' ');
  const tokens = body.split(/\s+/).filter(Boolean);
  const sans = [];
  let result = '*';
  for (const token of tokens) {
    if (/^\d+\.(\.\.)?$/.test(token)) continue;
    const cleaned = token.replace(/^\d+\.+/, '');
    if (!cleaned) continue;
    if (['1-0', '0-1', '1/2-1/2', '*'].includes(cleaned)) { result = cleaned; continue; }
    const move = parseMove(s, cleaned);
    if (!move) throw new Error(`PGN import: cannot parse move "${cleaned}" at ${toFEN(s)}`);
    sans.push(moveToSAN(s, move));
    makeMove(s, move);
  }
  return { state: s, sans, result };
}

const api = {
  START_FEN, VALUES, MATE,
  parseFEN, toFEN, cloneState, positionKey,
  legalMoves, makeMove, unmakeMove, inCheck, isSquareAttacked, findKing,
  gameStatus, insufficientMaterial,
  moveToUCI, moveToSAN, parseMove, perft,
  evaluate, findBestMove,
  exportPGN, importPGN,
  sqName, parseSq, fileOf, rankOf, isWhite,
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.PN4 = api;
