# ChessSynth ♞

A complete chess.com-style web app with original branding: play vs computer,
puzzles, opening lessons and an analysis board. Accounts + ratings via Supabase (optional — without env vars it runs
guest-only with stats in localStorage).

## Run it

```bash
npm install
npm run dev     # http://localhost:3000
npm run build   # production build
npm start       # serve the production build
```

## Features

- **Play Online** — rated Bullet 1/3, Blitz 5, Rapid 10 vs real people
  (sign-in required): matchmaking queue (oldest waiter matched), challenge
  code/link to play a friend, live clocks with flagging, resign, draw
  offers, rematch with colours swapped, disconnect detection + claim win.
  Moves sync via Supabase Realtime with polling fallback; Elo (K=32) is
  applied to both players exactly once by a server-side RPC — bot games
  stay unrated.
- **Friends + in-game chat** — search players by username, send/accept/
  decline/cancel friend requests (pending-count badge in the nav), friends
  list with rating + online presence (`profiles.last_seen` heartbeat),
  unfriend, view a friend's profile stats + head-to-head, and challenge a
  friend directly to a rated game (pending challenge shows in Friends and
  the Play Online lobby; accepting starts the clocks). Online games have a
  chat panel: realtime + polling fallback, quick phrases, basic profanity
  filter, 280-char cap; only the two players can read/post (RLS).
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
- **Accounts + ratings** — email/password and Google sign-in (Supabase
  Auth), auto-created profile (username, 1200 starting rating), game
  results vs the computer saved unrated (history + W/L/D, rating_change 0 —
  game rating is reserved for online multiplayer), puzzle rating
  saved on every rated puzzle, top-50 leaderboard (game + puzzle), and a
  profile page with stats + recent games. Guest localStorage progress
  merges into a new account on first sign-in; without Supabase env vars
  the app stays fully playable in guest mode.

## Tech

Next.js 15, React 19, TypeScript, chess.js for move rules. The engine
(`src/lib/engine.ts`) is hand-written — no external engine binary.

## Accounts setup (Supabase)

1. Create a Supabase project and run `supabase/schema.sql`, then
   `supabase/schema2.sql`, then `supabase/schema3.sql`, in the SQL editor
   (profiles/games, then matchmaking/online_games + rating RPCs, then
   friendships/game_chat/presence + friend-challenge RPCs, all with
   row-level security; schema2/3 also add tables to the Realtime
   publication).
2. Copy `.env.example` to `.env.local` and fill in
   `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   (Project Settings → API). Set the same vars in Vercel for production.
3. For Google sign-in: enable Authentication → Providers → Google, and add
   `https://<your-domain>/auth/callback` (plus `http://localhost:3000/auth/callback`
   for local dev) under Authentication → URL Configuration → Redirect URLs.
