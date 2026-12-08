'use strict';
const test = require('node:test');
const assert = require('node:assert');
const chess = require('../lib/chess.js');

test('perft start position matches known values', () => {
  const s = chess.parseFEN(chess.START_FEN);
  assert.strictEqual(chess.perft(s, 1), 20);
  assert.strictEqual(chess.perft(s, 2), 400);
  assert.strictEqual(chess.perft(s, 3), 8902);
});

test('perft Kiwipete (castling, pins, captures)', () => {
  const s = chess.parseFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  assert.strictEqual(chess.perft(s, 2), 2039);
  assert.strictEqual(chess.perft(s, 3), 97862);
});

test('perft en-passant pin position', () => {
  const s = chess.parseFEN('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
  assert.strictEqual(chess.perft(s, 3), 2812);
});

test('perft promotion/castling position', () => {
  const s = chess.parseFEN('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1');
  assert.strictEqual(chess.perft(s, 3), 9467);
});

test('FEN round-trips', () => {
  for (const fen of [
    chess.START_FEN,
    'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 b - - 12 40',
  ]) {
    assert.strictEqual(chess.toFEN(chess.parseFEN(fen)), fen);
  }
  const afterE4 = chess.parseFEN(chess.START_FEN);
  chess.makeMove(afterE4, chess.parseMove(afterE4, 'e4'));
  assert.strictEqual(chess.toFEN(afterE4), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
});

test('invalid FEN is rejected with a clear error', () => {
  assert.throws(() => chess.parseFEN('8/8/8/8/8/8/8/8 w - - 0 1'), /one king/);
  assert.throws(() => chess.parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x - - 0 1'), /side to move/);
  assert.throws(() => chess.parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w - - 0 1'), /8 ranks/);
});

test('SAN generation: opening moves, castling, check and mate suffixes', () => {
  const s = chess.parseFEN(chess.START_FEN);
  const play = (san) => {
    const m = chess.parseMove(s, san);
    assert.ok(m, `expected ${san} to be legal`);
    assert.strictEqual(chess.moveToSAN(s, m), san);
    chess.makeMove(s, m);
  };
  play('e4'); play('e5'); play('Nf3'); play('Nc6'); play('Bb5'); play('a6');
  play('Ba4'); play('Nf6'); play('O-O'); play('Be7'); play('Re1'); play('b5'); play('Bb3'); play('O-O');

  const fools = chess.parseFEN(chess.START_FEN);
  for (const san of ['f3', 'e5', 'g4']) chess.makeMove(fools, chess.parseMove(fools, san));
  const mate = chess.parseMove(fools, 'Qh4');
  assert.strictEqual(chess.moveToSAN(fools, mate), 'Qh4#');
  chess.makeMove(fools, mate);
  const status = chess.gameStatus(fools);
  assert.strictEqual(status.status, 'checkmate');
  assert.strictEqual(status.winner, 'black');
});

test('SAN disambiguation and promotion', () => {
  const knights = chess.parseFEN('4k3/8/8/8/8/2N3N1/8/4K3 w - - 0 1');
  const sans = chess.legalMoves(knights).map((m) => chess.moveToSAN(knights, m));
  assert.ok(sans.includes('Nce2') && sans.includes('Nge2'), sans.join(' '));

  const promo = chess.parseFEN('8/P7/8/8/8/8/k6K/8 w - - 0 1');
  const m = chess.parseMove(promo, 'a8=Q');
  assert.ok(m);
  assert.strictEqual(chess.moveToSAN(promo, m), 'a8=Q+');
  assert.ok(chess.parseMove(promo, 'a7a8n'), 'UCI underpromotion parses');
});

test('UCI parsing and illegal moves', () => {
  const s = chess.parseFEN(chess.START_FEN);
  assert.ok(chess.parseMove(s, 'e2e4'));
  assert.strictEqual(chess.parseMove(s, 'e2e5'), null);
  assert.strictEqual(chess.parseMove(s, 'Ke2'), null);
  assert.strictEqual(chess.parseMove(s, 'banana'), null);
});

test('castling through check is illegal, castling rights update', () => {
  // Black rook on f8 covers f1, so O-O is illegal but O-O-O is fine.
  const s = chess.parseFEN('5rk1/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const sans = chess.legalMoves(s).map((m) => chess.moveToSAN(s, m));
  assert.ok(!sans.includes('O-O'));
  assert.ok(sans.includes('O-O-O'));
  chess.makeMove(s, chess.parseMove(s, 'Rh2'));
  assert.strictEqual(chess.toFEN(s).split(' ')[2], 'Q');
});

test('en passant capture removes the right pawn', () => {
  const s = chess.parseFEN(chess.START_FEN);
  for (const san of ['e4', 'a6', 'e5', 'd5']) chess.makeMove(s, chess.parseMove(s, san));
  const ep = chess.parseMove(s, 'exd6');
  assert.ok(ep && ep.epCapture);
  chess.makeMove(s, ep);
  assert.strictEqual(chess.toFEN(s), 'rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3');
});

test('stalemate, insufficient material and fifty-move draws', () => {
  const stale = chess.parseFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.strictEqual(chess.gameStatus(stale).status, 'stalemate');
  const bare = chess.parseFEN('8/8/4k3/8/8/3NK3/8/8 w - - 0 1');
  assert.strictEqual(chess.gameStatus(bare).status, 'draw');
  const fifty = chess.parseFEN('8/8/4k3/8/8/3RK3/8/6r1 w - - 100 60');
  const st = chess.gameStatus(fifty);
  assert.strictEqual(st.status, 'draw');
  assert.match(st.reason, /fifty/);
});

test('search finds mate in 1', () => {
  const s = chess.parseFEN('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
  const r = chess.findBestMove(s, { depth: 3 });
  assert.strictEqual(r.san, 'Ra8#');
  assert.strictEqual(r.mateIn, 1);
});

test('search finds a forced mate in 2', () => {
  // Back-rank mate in 2: Qd8+ Rxd8 (forced), Rxd8#. No mate in 1 exists.
  const s = chess.parseFEN('r5k1/5ppp/8/8/8/3R4/5PPP/3Q2K1 w - - 0 1');
  const r = chess.findBestMove(s, { depth: 4 });
  assert.strictEqual(r.mateIn, 2, JSON.stringify(r.pvSan));
});

test('search wins a hanging queen', () => {
  const s = chess.parseFEN('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
  const r = chess.findBestMove(s, { depth: 3 });
  assert.strictEqual(r.san, 'Rxd5');
  assert.ok(r.scoreCp > 400);
});

test('search avoids hanging its own queen to a pawn', () => {
  // White queen on d1 can grab the pawn on d5? No: pawn is defended by e6 pawn
  // and the queen would be lost. Engine must not play Qxd5.
  const s = chess.parseFEN('4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1');
  const r = chess.findBestMove(s, { depth: 3 });
  assert.notStrictEqual(r.san, 'Qxd5');
});

test('evaluation is symmetric at the start and favours material', () => {
  assert.strictEqual(chess.evaluate(chess.parseFEN(chess.START_FEN)), 0);
  const upQueen = chess.parseFEN('4k3/8/8/8/8/8/8/3QK3 w - - 0 1');
  assert.ok(chess.evaluate(upQueen) > 800);
  const downQueen = chess.parseFEN('3qk3/8/8/8/8/8/8/4K3 w - - 0 1');
  assert.ok(chess.evaluate(downQueen) < -800);
});

test('time-budget search returns a legal move quickly', () => {
  const s = chess.parseFEN(chess.START_FEN);
  const t0 = Date.now();
  const r = chess.findBestMove(s, { timeMs: 300 });
  assert.ok(Date.now() - t0 < 1500);
  assert.ok(chess.parseMove(s, r.uci));
  assert.ok(r.depth >= 3);
});

test('PGN export/import round-trip', () => {
  const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7'];
  const pgn = chess.exportPGN(sans, { White: 'Ada', Black: 'Alan', Result: '*' });
  const imported = chess.importPGN(pgn);
  assert.deepStrictEqual(imported.sans, sans);
  const s = chess.parseFEN(chess.START_FEN);
  for (const san of sans) chess.makeMove(s, chess.parseMove(s, san));
  assert.strictEqual(chess.toFEN(imported.state), chess.toFEN(s));
});

test('PGN import handles comments, NAGs and results', () => {
  const pgn = '[Event "Test"]\n\n1. e4 {best by test} e5 $1 2. Nf3 Nc6 3. Bb5 a6 1/2-1/2\n';
  const imported = chess.importPGN(pgn);
  assert.deepStrictEqual(imported.sans, ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
  assert.strictEqual(imported.result, '1/2-1/2');
  assert.throws(() => chess.importPGN('1. e4 e5 2. Ke3'), /cannot parse/);
});

test('make/unmake restores the position exactly', () => {
  const s = chess.parseFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  const before = chess.toFEN(s);
  for (const m of chess.legalMoves(s)) {
    const undo = chess.makeMove(s, m);
    chess.unmakeMove(s, m, undo);
    assert.strictEqual(chess.toFEN(s), before);
  }
});
