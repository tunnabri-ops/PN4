# Changelog

## 1.0.0 — 2026-12-08

First release.

- Full legal move generation (castling, en passant, promotion), verified
  against published perft values including Kiwipete.
- Alpha-beta search with quiescence, MVV-LVA ordering, piece-square tables,
  iterative deepening and mate-distance scoring.
- FEN, SAN, UCI and PGN support.
- Terminal game (`pn4 play`), web board (`pn4 serve`), analysis, mate
  finder, perft and self-play commands.
- MCP stdio server with 5 tools for AI agents.
- 25 automated tests, zero dependencies.
