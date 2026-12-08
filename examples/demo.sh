#!/usr/bin/env bash
# PN4 guided tour — run from the repo root: bash examples/demo.sh
set -e
cd "$(dirname "$0")/.."

echo "== Analyse the start position (depth 4) =="
node bin/pn4.js analyze --depth 4

echo
echo "== Find the mate in 2 =="
node bin/pn4.js mate "r5k1/5ppp/8/8/8/3R4/5PPP/3Q2K1 w - - 0 1"

echo
echo "== Legal moves after 1.e4 e5 2.Nf3 =="
node bin/pn4.js moves "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2"

echo
echo "== Perft: move-generation verification =="
node bin/pn4.js perft 3
node bin/pn4.js perft 3 "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1"

echo
echo "== Engine vs engine (depth 2, first moves) =="
node bin/pn4.js selfplay --depth 2 --max 24 | head -12

echo
echo "Play a game:  node bin/pn4.js play"
echo "Web board:    node bin/pn4.js serve   ->  http://localhost:4174"
