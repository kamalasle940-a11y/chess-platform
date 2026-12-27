# ChessSynth ♞

A complete chess.com-style web app with original branding: play vs computer,
puzzles, opening lessons and an analysis board. No backend — stats live in
your browser's localStorage.

## Run it

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # production build
npm start       # serve the production build
```

## Features

- **Play vs Computer** — 8 difficulty levels (400–2500) powered by an
  original minimax engine (alpha-beta pruning, piece-square tables,
  quiescence search). Bullet 1/3, Blitz 5, Rapid 10 and Unlimited time
  controls with clocks, play as White/Black/Random, resign, draw offers,
  rematch, flip board, captured pieces, SAN move list, PGN copy/download,
  and a post-game review with accuracy + blunder/mistake detection.
- **Puzzles** — 34 curated mate and tactic puzzles with solution checking,
  hints, 3 attempts, puzzle rating + streak, theme filters and a daily puzzle.
- **Lessons / Openings Explorer** — 12 classic openings you can step or
  auto-play through move by move, with key ideas for each.
- **Analysis Board** — free-play both sides with a live evaluation bar,
  best-move arrow, undo, flip, and FEN load/copy.
- **Board** — click-click and drag-and-drop moves, legal-move dots,
  capture rings, last-move/check highlights, promotion picker, coordinates,
  6 board themes, WebAudio sound effects with toggle, fully responsive.
- **Stats** — game rating (Elo vs computer level), W/L/D record, puzzle
  rating/streak/solved list, all persisted in localStorage.

## Tech

Next.js 15, React 19, TypeScript, chess.js for move rules. The engine
(`src/lib/engine.ts`) is hand-written — no external engine binary.
