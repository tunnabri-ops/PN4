#!/usr/bin/env node
'use strict';
/* PN4 command line: play, analyze, perft, mate, selfplay, serve, mcp. */

const readline = require('readline');
const chess = require('../lib/chess.js');

const GLYPH = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙', k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };

function renderBoard(s, flip) {
  const lines = [];
  const ranks = flip ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const files = flip ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  for (const rank of ranks) {
    let row = ` ${rank + 1} `;
    for (const file of files) {
      const p = s.board[rank * 8 + file];
      row += p ? ` ${GLYPH[p]} ` : ((file + rank) % 2 ? ' · ' : '   ');
    }
    lines.push(row);
  }
  lines.push('    ' + files.map((f) => 'abcdefgh'[f]).join('  '));
  return lines.join('\n');
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) args[key] = argv[++i];
      else args[key] = true;
    } else args._.push(a);
  }
  return args;
}

function fmtScore(result, sideToMove) {
  if (result.mateIn !== null) return `mate in ${Math.abs(result.mateIn)}${result.mateIn < 0 ? ' (against)' : ''}`;
  const pawns = (result.scoreCp / 100).toFixed(2);
  return `${result.scoreCp >= 0 ? '+' : ''}${pawns} pawns for ${sideToMove === 'w' ? 'White' : 'Black'} to move`;
}

function cmdAnalyze(args) {
  const fen = args._.join(' ') || args.fen || chess.START_FEN;
  const s = chess.parseFEN(fen);
  const status = chess.gameStatus(s);
  console.log(renderBoard(s, s.turn === 'b'));
  console.log(`FEN: ${chess.toFEN(s)}`);
  console.log(`Status: ${status.status}${status.check ? ' (check)' : ''}, ${status.legalMoves} legal moves`);
  if (status.status !== 'ongoing') return;
  const depth = Number(args.depth || 4);
  const t0 = Date.now();
  const result = chess.findBestMove(s, args.time ? { timeMs: Number(args.time) } : { depth });
  console.log(`Best move: ${result.san} (${result.uci})  eval ${fmtScore(result, s.turn)}`);
  console.log(`Line: ${result.pvSan.join(' ')}`);
  console.log(`Depth ${result.depth}, ${result.nodes} nodes, ${Date.now() - t0} ms`);
}

function cmdPerft(args) {
  const depth = Number(args._[0] || 3);
  const fen = args._.slice(1).join(' ') || args.fen || chess.START_FEN;
  const s = chess.parseFEN(fen);
  const t0 = Date.now();
  const nodes = chess.perft(s, depth);
  console.log(`perft(${depth}) = ${nodes}  (${Date.now() - t0} ms)`);
}

function cmdMoves(args) {
  const fen = args._.join(' ') || args.fen || chess.START_FEN;
  const s = chess.parseFEN(fen);
  const sans = chess.legalMoves(s).map((m) => chess.moveToSAN(s, m)).sort();
  console.log(`${sans.length} legal moves: ${sans.join(' ')}`);
}

function cmdMate(args) {
  const fen = args._.join(' ') || args.fen;
  if (!fen) { console.error('Usage: pn4 mate "<fen>" [--depth 7]'); process.exit(1); }
  const s = chess.parseFEN(fen);
  const depth = Number(args.depth || 7);
  const result = chess.findBestMove(s, { depth });
  if (!result) { console.log('No legal moves.'); return; }
  if (result.mateIn !== null && result.mateIn > 0) {
    console.log(`Mate in ${result.mateIn}: ${result.pvSan.join(' ')}`);
  } else {
    console.log(`No forced mate within depth ${depth}. Best move ${result.san}, eval ${fmtScore(result, s.turn)}`);
  }
}

function cmdSelfplay(args) {
  const depth = Number(args.depth || 3);
  const maxPlies = Number(args.max || 200);
  const s = chess.parseFEN(args.fen || chess.START_FEN);
  const sans = [];
  const seen = new Map();
  let result = '*';
  for (let ply = 0; ply < maxPlies; ply++) {
    const status = chess.gameStatus(s);
    if (status.status === 'checkmate') { result = status.winner === 'white' ? '1-0' : '0-1'; break; }
    if (status.status !== 'ongoing') { result = '1/2-1/2'; break; }
    const key = chess.positionKey(s);
    seen.set(key, (seen.get(key) || 0) + 1);
    if (seen.get(key) >= 3) { result = '1/2-1/2'; break; }
    const best = chess.findBestMove(s, { depth });
    sans.push(best.san);
    chess.makeMove(s, best.move);
  }
  console.log(chess.exportPGN(sans, { White: `PN4 depth ${depth}`, Black: `PN4 depth ${depth}`, Result: result }));
  console.log(renderBoard(s, false));
}

function cmdPlay(args) {
  const humanWhite = (args.color || 'white') !== 'black';
  const depth = Number(args.depth || 3);
  let s = chess.parseFEN(args.fen || chess.START_FEN);
  const history = []; // { state fen before, san }
  const sans = [];
  const seen = new Map();

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log(`PN4 — you play ${humanWhite ? 'White' : 'Black'}, engine depth ${depth}.`);
  console.log('Type a move in SAN (Nf3, exd5, O-O) or UCI (g1f3). Commands: moves, board, undo, fen, pgn, hint, quit');

  function statusLine() {
    const status = chess.gameStatus(s);
    if (status.status === 'checkmate') return `Checkmate — ${status.winner} wins.`;
    if (status.status === 'stalemate') return 'Stalemate — draw.';
    if (status.status === 'draw') return `Draw (${status.reason}).`;
    const key = chess.positionKey(s);
    if ((seen.get(key) || 0) >= 3) return 'Draw by threefold repetition.';
    return status.check ? 'Check!' : '';
  }

  function show() {
    console.log(renderBoard(s, !humanWhite));
    const line = statusLine();
    if (line) console.log(line);
  }

  function applyMove(move, san) {
    history.push(chess.toFEN(s));
    sans.push(san);
    chess.makeMove(s, move);
    const key = chess.positionKey(s);
    seen.set(key, (seen.get(key) || 0) + 1);
  }

  function engineTurn() {
    const status = chess.gameStatus(s);
    if (status.status !== 'ongoing') { show(); rl.close(); return; }
    const t0 = Date.now();
    const best = chess.findBestMove(s, { depth });
    applyMove(best.move, best.san);
    console.log(`Engine plays ${best.san}  (eval ${fmtScore(best, humanWhite ? 'b' : 'w')}, ${Date.now() - t0} ms)`);
    show();
    if (chess.gameStatus(s).status !== 'ongoing') { rl.close(); return; }
    prompt();
  }

  function prompt() {
    rl.question('Your move: ', (input) => {
      const text = input.trim();
      const lower = text.toLowerCase();
      if (lower === 'quit' || lower === 'resign' || lower === 'exit') {
        console.log('Game over. PGN:\n' + chess.exportPGN(sans, { Result: humanWhite ? '0-1' : '1-0' }));
        rl.close();
        return;
      }
      if (lower === 'board') { show(); return prompt(); }
      if (lower === 'fen') { console.log(chess.toFEN(s)); return prompt(); }
      if (lower === 'pgn') { console.log(chess.exportPGN(sans)); return prompt(); }
      if (lower === 'moves') {
        console.log(chess.legalMoves(s).map((m) => chess.moveToSAN(s, m)).sort().join(' '));
        return prompt();
      }
      if (lower === 'hint') {
        const best = chess.findBestMove(s, { depth });
        console.log(`Hint: ${best.san} (${fmtScore(best, s.turn)}) — line: ${best.pvSan.join(' ')}`);
        return prompt();
      }
      if (lower === 'undo') {
        if (history.length >= 2) {
          history.pop(); sans.pop();
          s = chess.parseFEN(history.pop());
          sans.pop();
        } else if (history.length === 1) {
          s = chess.parseFEN(history.pop());
          sans.pop();
        } else {
          console.log('Nothing to undo.');
          return prompt();
        }
        show();
        return prompt();
      }
      const move = chess.parseMove(s, text);
      if (!move) {
        console.log(`"${text}" is not a legal move here. Type "moves" to list legal moves.`);
        return prompt();
      }
      applyMove(move, chess.moveToSAN(s, move));
      show();
      if (chess.gameStatus(s).status !== 'ongoing') {
        console.log(chess.exportPGN(sans));
        rl.close();
        return;
      }
      engineTurn();
    });
  }

  show();
  if ((s.turn === 'w') === humanWhite) prompt();
  else engineTurn();
}

function usage() {
  console.log(`PN4 — a zero-dependency chess engine

Usage:
  pn4 play [--color white|black] [--depth 3] [--fen "<fen>"]
  pn4 analyze ["<fen>"] [--depth 4 | --time 2000]
  pn4 mate "<fen>" [--depth 7]
  pn4 moves ["<fen>"]
  pn4 perft <depth> ["<fen>"]
  pn4 selfplay [--depth 3] [--max 200]
  pn4 serve [--port 4174]     web board at http://localhost:4174
  pn4 mcp                     MCP stdio server for AI agents`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._.shift() || 'help';
  try {
    switch (cmd) {
      case 'play': cmdPlay(args); break;
      case 'analyze': cmdAnalyze(args); break;
      case 'mate': cmdMate(args); break;
      case 'moves': cmdMoves(args); break;
      case 'perft': cmdPerft(args); break;
      case 'selfplay': cmdSelfplay(args); break;
      case 'serve': require('../lib/server.js').start(Number(args.port || 4174)); break;
      case 'mcp': require('../lib/mcp.js').start(); break;
      default: usage();
    }
  } catch (err) {
    console.error('Error: ' + err.message);
    process.exit(1);
  }
}

if (require.main === module) main();
