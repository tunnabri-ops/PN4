# PN4

A complete chess engine in one zero-dependency JavaScript file — full legal
move generation, alpha-beta search, a terminal game, a web board, and an MCP
server so AI agents can analyse positions. Runs anywhere Node 18+ runs, and
the same engine file runs unmodified in the browser.

Inspired by [d3xvn/pawn](https://github.com/d3xvn/pawn), a tiny chess model
that plays without search. PN4 takes the opposite route to the same idea — a
small chess brain you can drop anywhere — with classical search instead of a
neural net, so it needs no model download and no GPU.

## Quick start

No install step and no dependencies. Clone and run:

```bash
git clone https://github.com/tunnabri-ops/PN4.git
cd PN4

node bin/pn4.js play                 # play against the engine in your terminal
node bin/pn4.js serve                # web board at http://localhost:4174
node bin/pn4.js analyze              # analyse the start position
node bin/pn4.js analyze "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3" --depth 4
node bin/pn4.js mate "r5k1/5ppp/8/8/8/3R4/5PPP/3Q2K1 w - - 0 1"
node bin/pn4.js perft 4              # move-generation check: 197281
node bin/pn4.js selfplay --depth 3   # engine vs engine, prints PGN
node bin/pn4.js mcp                  # MCP stdio server for AI agents
npm test                             # 25 tests
```

## What it does

- **Full rules, verified.** Legal move generation covers castling (including
  through-check rules), en passant (including the pinned-pawn edge case),
  promotion/underpromotion, checkmate, stalemate, insufficient material and
  the fifty-move rule. Correctness is checked against published perft values:
  start position depth 3 = 8,902; Kiwipete depth 3 = 97,862; two further
  standard test positions included in the suite.
- **Search.** Negamax alpha-beta with quiescence search, MVV-LVA move
  ordering, piece-square tables, bishop-pair bonus, endgame king table,
  iterative deepening under a time budget, and mate-distance scoring.
- **Notation.** FEN parse/serialise with validation, SAN generation with
  disambiguation and check/mate suffixes, SAN and UCI move parsing, PGN
  import (comments, NAGs, results, `[FEN]` header) and export.
- **Terminal game.** Unicode board, SAN or UCI input, `moves`, `hint`,
  `undo`, `fen`, `pgn` commands, play as either colour, any FEN start.
- **Web board.** Click-to-move with legal-move dots, promotion picker, flip,
  undo, hint, depth selector, FEN load/copy, PGN copy, live eval readout.
  The engine runs in the page; the server only serves two static files.
- **MCP server.** Five tools for AI agents — `analyze_position`,
  `legal_moves`, `make_move`, `find_mate`, `perft` — over stdio JSON-RPC.
  See [SKILL.md](SKILL.md) for agent usage.
- **Library.** `require('./lib/chess.js')` (or `window.PN4` in a browser)
  exposes `parseFEN`, `legalMoves`, `findBestMove`, `perft`, `evaluate`,
  `importPGN` and friends.

## Example

```text
$ node bin/pn4.js mate "r5k1/5ppp/8/8/8/3R4/5PPP/3Q2K1 w - - 0 1"
Mate in 2: Rd8+ Rxd8 Qxd8#
```

## Honest limits

- This is a small classical engine, not Stockfish. At depth 4 it plays
  reasonable club-level tactics but has no opening book, no endgame
  tablebases, no transposition table and no null-move pruning, so it will
  miss deep positional plans and long mates beyond its search depth.
- `find_mate` only proves mates within the requested depth; "no forced mate
  found" does not prove none exists deeper.
- PGN import replays the main line only; variations in parentheses are
  skipped, not analysed.
- The web board's depth 4 can take a few seconds in complex positions
  because the search runs on the page's main thread.

## Layout

```text
lib/chess.js     engine: movegen, FEN/SAN/PGN, evaluation, search
lib/mcp.js       MCP stdio server (5 tools)
lib/server.js    static server for the web board
bin/pn4.js       command line: play, analyze, mate, moves, perft, selfplay, serve, mcp
public/index.html  web board (engine runs client-side)
test/            node:test suite (25 tests)
examples/demo.sh guided tour of the CLI
```

## License

MIT — see [LICENSE](LICENSE).
