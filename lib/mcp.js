'use strict';
/* PN4 MCP stdio server: lets an AI agent analyse chess positions.
 * Speaks newline-delimited JSON-RPC 2.0 (MCP protocol 2024-11-05). */

const chess = require('./chess.js');

const TOOLS = [
  {
    name: 'analyze_position',
    description: 'Analyse a chess position given as FEN. Returns the best move (SAN+UCI), evaluation in centipawns from the side-to-move perspective, mate distance if forced, and the principal variation.',
    inputSchema: {
      type: 'object',
      properties: {
        fen: { type: 'string', description: 'Position in FEN notation' },
        depth: { type: 'number', description: 'Search depth in plies (default 4, max 6)' },
      },
      required: ['fen'],
    },
  },
  {
    name: 'legal_moves',
    description: 'List every legal move in a FEN position, in SAN and UCI.',
    inputSchema: {
      type: 'object',
      properties: { fen: { type: 'string', description: 'Position in FEN notation' } },
      required: ['fen'],
    },
  },
  {
    name: 'make_move',
    description: 'Apply a move (SAN like "Nf3" or UCI like "g1f3") to a FEN position. Returns the new FEN, the move in SAN, and the game status.',
    inputSchema: {
      type: 'object',
      properties: {
        fen: { type: 'string', description: 'Position in FEN notation' },
        move: { type: 'string', description: 'Move in SAN or UCI notation' },
      },
      required: ['fen', 'move'],
    },
  },
  {
    name: 'find_mate',
    description: 'Search a FEN position for a forced checkmate for the side to move, up to the given depth in plies (default 7). Returns the mating line in SAN, or reports that none was found.',
    inputSchema: {
      type: 'object',
      properties: {
        fen: { type: 'string', description: 'Position in FEN notation' },
        depth: { type: 'number', description: 'Search depth in plies (default 7, max 9)' },
      },
      required: ['fen'],
    },
  },
  {
    name: 'perft',
    description: 'Count legal move-tree leaf nodes at a depth from a FEN position (move-generation verification).',
    inputSchema: {
      type: 'object',
      properties: {
        fen: { type: 'string', description: 'Position in FEN notation' },
        depth: { type: 'number', description: 'Depth in plies (default 3, max 5)' },
      },
      required: ['fen'],
    },
  },
];

function callTool(name, args) {
  const a = args || {};
  switch (name) {
    case 'analyze_position': {
      const s = chess.parseFEN(a.fen);
      const status = chess.gameStatus(s);
      if (status.status !== 'ongoing') return { fen: chess.toFEN(s), status: status.status, winner: status.winner };
      const depth = Math.min(6, Math.max(1, Number(a.depth || 4)));
      const r = chess.findBestMove(s, { depth });
      return {
        fen: chess.toFEN(s), sideToMove: s.turn, inCheck: status.check,
        bestMoveSan: r.san, bestMoveUci: r.uci, scoreCp: r.scoreCp,
        mateIn: r.mateIn, principalVariationSan: r.pvSan, depth: r.depth, nodes: r.nodes,
      };
    }
    case 'legal_moves': {
      const s = chess.parseFEN(a.fen);
      const moves = chess.legalMoves(s).map((m) => ({ san: chess.moveToSAN(s, m), uci: chess.moveToUCI(m) }));
      return { fen: chess.toFEN(s), count: moves.length, moves };
    }
    case 'make_move': {
      const s = chess.parseFEN(a.fen);
      const move = chess.parseMove(s, a.move);
      if (!move) throw new Error(`"${a.move}" is not a legal move in this position`);
      const san = chess.moveToSAN(s, move);
      chess.makeMove(s, move);
      const status = chess.gameStatus(s);
      return { san, fen: chess.toFEN(s), status: status.status, winner: status.winner, inCheck: status.check };
    }
    case 'find_mate': {
      const s = chess.parseFEN(a.fen);
      const depth = Math.min(9, Math.max(1, Number(a.depth || 7)));
      const r = chess.findBestMove(s, { depth });
      if (!r) return { mate: false, note: 'No legal moves in this position.' };
      if (r.mateIn !== null && r.mateIn > 0) return { mate: true, mateIn: r.mateIn, lineSan: r.pvSan };
      return { mate: false, note: `No forced mate within depth ${depth}.`, bestMoveSan: r.san, scoreCp: r.scoreCp };
    }
    case 'perft': {
      const s = chess.parseFEN(a.fen);
      const depth = Math.min(5, Math.max(0, Number(a.depth === undefined ? 3 : a.depth)));
      return { fen: chess.toFEN(s), depth, nodes: chess.perft(s, depth) };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function handleMessage(msg) {
  if (!msg || msg.jsonrpc !== '2.0') return null;
  const { id, method, params } = msg;
  const reply = (result) => (id === undefined ? null : { jsonrpc: '2.0', id, result });
  const fail = (code, message) => (id === undefined ? null : { jsonrpc: '2.0', id, error: { code, message } });
  switch (method) {
    case 'initialize':
      return reply({
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'pn4', version: '1.0.0' },
      });
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null;
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS });
    case 'tools/call': {
      try {
        const result = callTool(params && params.name, params && params.arguments);
        return reply({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], isError: false });
      } catch (err) {
        return reply({ content: [{ type: 'text', text: 'Error: ' + err.message }], isError: true });
      }
    }
    default:
      return fail(-32601, `Method not found: ${method}`);
  }
}

function start() {
  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    buffer += chunk;
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      const response = handleMessage(msg);
      if (response) process.stdout.write(JSON.stringify(response) + '\n');
    }
  });
}

module.exports = { start, handleMessage, callTool, TOOLS };
