'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const chess = require('../lib/chess.js');
const mcp = require('../lib/mcp.js');
const { createServer } = require('../lib/server.js');

function get(port, path) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

test('web server serves board, engine and health', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    const index = await get(port, '/');
    assert.strictEqual(index.status, 200);
    assert.match(index.body, /PN/);
    assert.match(index.body, /chess\.js/);
    const engine = await get(port, '/chess.js');
    assert.strictEqual(engine.status, 200);
    assert.match(engine.body, /findBestMove/);
    const health = await get(port, '/health');
    assert.deepStrictEqual(JSON.parse(health.body), { ok: true, name: 'pn4' });
    assert.strictEqual((await get(port, '/nope')).status, 404);
  } finally {
    server.close();
  }
});

test('MCP initialize and tools/list', () => {
  const init = mcp.handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.strictEqual(init.result.serverInfo.name, 'pn4');
  const list = mcp.handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const names = list.result.tools.map((t) => t.name);
  assert.deepStrictEqual(names, ['analyze_position', 'legal_moves', 'make_move', 'find_mate', 'perft']);
  assert.strictEqual(mcp.handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('MCP tools work end to end', () => {
  const call = (name, args) => {
    const res = mcp.handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name, arguments: args } });
    assert.strictEqual(res.result.isError, false, res.result.content[0].text);
    return JSON.parse(res.result.content[0].text);
  };
  const legal = call('legal_moves', { fen: chess.START_FEN });
  assert.strictEqual(legal.count, 20);
  const moved = call('make_move', { fen: chess.START_FEN, move: 'e4' });
  assert.strictEqual(moved.san, 'e4');
  assert.match(moved.fen, / b KQkq e3 /);
  const mate = call('find_mate', { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1' });
  assert.strictEqual(mate.mate, true);
  assert.strictEqual(mate.mateIn, 1);
  const analysis = call('analyze_position', { fen: chess.START_FEN, depth: 2 });
  assert.ok(analysis.bestMoveSan);
  const perft = call('perft', { fen: chess.START_FEN, depth: 2 });
  assert.strictEqual(perft.nodes, 400);
});

test('MCP tool errors are reported, not thrown', () => {
  const res = mcp.handleMessage({
    jsonrpc: '2.0', id: 4, method: 'tools/call',
    params: { name: 'make_move', arguments: { fen: chess.START_FEN, move: 'Ke2' } },
  });
  assert.strictEqual(res.result.isError, true);
  assert.match(res.result.content[0].text, /not a legal move/);
  const bad = mcp.handleMessage({ jsonrpc: '2.0', id: 5, method: 'nope/nope' });
  assert.strictEqual(bad.error.code, -32601);
});
