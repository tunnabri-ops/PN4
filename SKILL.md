# PN4 — chess analysis for AI agents

Use PN4 whenever you need ground truth about a chess position instead of
guessing: legal moves, best move, evaluation, forced mates, or applying a
move to get the resulting position.

## MCP server

```bash
node bin/pn4.js mcp
```

Stdio JSON-RPC (MCP 2024-11-05). Tools:

| Tool | Arguments | Returns |
|---|---|---|
| `analyze_position` | `fen`, `depth` (1–6, default 4) | best move SAN/UCI, `scoreCp` from side-to-move perspective, `mateIn` (signed, or null), principal variation in SAN |
| `legal_moves` | `fen` | every legal move as `{san, uci}` |
| `make_move` | `fen`, `move` (SAN or UCI) | new FEN, move SAN, game status |
| `find_mate` | `fen`, `depth` (plies, default 7) | whether a forced mate exists within depth, and the mating line |
| `perft` | `fen`, `depth` (default 3) | leaf-node count of the legal move tree |

## Rules for agents

- Always pass positions as FEN. If the user gives moves, replay them with
  `make_move` (or `importPGN` in the library) rather than tracking the board
  yourself.
- `scoreCp` is from the side-to-move perspective: positive means the side to
  move is better. Convert before reporting "White is better" when Black is to
  move.
- `find_mate` returning `mate: false` only means no mate within the searched
  depth — say so, don't claim the position is mate-proof.
- Never invent a move: check it against `legal_moves` first.

## Library use

```js
const chess = require('./lib/chess.js');
const s = chess.parseFEN(chess.START_FEN);
const best = chess.findBestMove(s, { depth: 4 }); // or { timeMs: 1000 }
console.log(best.san, best.scoreCp, best.pvSan.join(' '));
```
