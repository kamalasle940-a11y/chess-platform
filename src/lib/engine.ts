import { Chess, Move } from "chess.js";

// Original minimax engine: negamax + alpha-beta pruning, piece-square
// tables, MVV-LVA move ordering and a capture-only quiescence search.

const VALUES: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

// Piece-square tables from White's perspective, a8..h1 order.
const PST: Record<string, number[]> = {
  p: [
    0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10,
    5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5,
    5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0,
  ],
  n: [
    -50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40,
    -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30,
    -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30,
    -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50,
  ],
  b: [
    -20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10,
    -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10,
    -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10,
    -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20,
  ],
  r: [
    0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5,
    -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5,
    -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0,
  ],
  q: [
    -20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10,
    -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5,
    -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20,
  ],
  k: [
    -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
    -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30,
    -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10,
    20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20,
  ],
};

const MATE = 100000;

export function evaluateFen(fen: string): number {
  // Centipawns from White's perspective.
  const board = fen.split(" ")[0];
  let score = 0;
  let rank = 0;
  let file = 0;
  for (const ch of board) {
    if (ch === "/") { rank++; file = 0; continue; }
    if (/\d/.test(ch)) { file += Number(ch); continue; }
    const type = ch.toLowerCase();
    const isWhite = ch === ch.toUpperCase();
    const idx = isWhite ? rank * 8 + file : (7 - rank) * 8 + file;
    const val = VALUES[type] + (PST[type]?.[idx] ?? 0);
    score += isWhite ? val : -val;
    file++;
  }
  return score;
}

function orderedMoves(chess: Chess, capturesOnly = false): Move[] {
  let moves = chess.moves({ verbose: true });
  if (capturesOnly) moves = moves.filter((m) => m.captured || m.promotion);
  return moves.sort((a, b) => {
    const sa = (a.captured ? 10 * VALUES[a.captured] - VALUES[a.piece] / 10 : 0) + (a.promotion ? 900 : 0);
    const sb = (b.captured ? 10 * VALUES[b.captured] - VALUES[b.piece] / 10 : 0) + (b.promotion ? 900 : 0);
    return sb - sa;
  });
}

function quiescence(chess: Chess, alpha: number, beta: number, ply: number): number {
  const standPat = (chess.turn() === "w" ? 1 : -1) * evaluateFen(chess.fen());
  if (ply > 8) return standPat;
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  for (const move of orderedMoves(chess, true)) {
    chess.move(move);
    const score = -quiescence(chess, -beta, -alpha, ply + 1);
    chess.undo();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function search(chess: Chess, depth: number, alpha: number, beta: number, ply: number): number {
  if (chess.isCheckmate()) return -MATE + ply;
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) return 0;
  if (depth === 0) return quiescence(chess, alpha, beta, ply);
  let best = -Infinity;
  for (const move of orderedMoves(chess)) {
    chess.move(move);
    const score = -search(chess, depth - 1, -beta, -alpha, ply + 1);
    chess.undo();
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

export interface EngineResult {
  move: Move | null;
  scoreCp: number; // from side-to-move perspective
  depth: number;
}

export function findBestMove(fen: string, depth: number): EngineResult {
  const chess = new Chess(fen);
  const moves = orderedMoves(chess);
  if (moves.length === 0) return { move: null, scoreCp: chess.isCheckmate() ? -MATE : 0, depth };
  let best: Move | null = null;
  let bestScore = -Infinity;
  let alpha = -Infinity;
  for (const move of moves) {
    chess.move(move);
    const score = -search(chess, depth - 1, -Infinity, -alpha, 1);
    chess.undo();
    if (score > bestScore) { bestScore = score; best = move; }
    if (score > alpha) alpha = score;
  }
  return { move: best, scoreCp: bestScore, depth };
}

export interface Level {
  level: number;
  name: string;
  rating: number;
  depth: number;
  blunderChance: number; // probability of picking a weaker move
  topN: number; // choose randomly among top N moves
}

export const LEVELS: Level[] = [
  { level: 1, name: "Beginner", rating: 400, depth: 1, blunderChance: 0.55, topN: 8 },
  { level: 2, name: "Casual", rating: 700, depth: 1, blunderChance: 0.35, topN: 5 },
  { level: 3, name: "Club", rating: 1000, depth: 2, blunderChance: 0.22, topN: 4 },
  { level: 4, name: "Intermediate", rating: 1300, depth: 2, blunderChance: 0.12, topN: 3 },
  { level: 5, name: "Advanced", rating: 1600, depth: 3, blunderChance: 0.06, topN: 2 },
  { level: 6, name: "Expert", rating: 1900, depth: 3, blunderChance: 0.02, topN: 1 },
  { level: 7, name: "Master", rating: 2200, depth: 3, blunderChance: 0, topN: 1 },
  { level: 8, name: "Grandmaster", rating: 2500, depth: 4, blunderChance: 0, topN: 1 },
];

export function findLevelMove(fen: string, level: Level): Move | null {
  const chess = new Chess(fen);
  const moves = orderedMoves(chess);
  if (moves.length === 0) return null;
  // Opening variety: early on, weaker levels sometimes play a random sane move.
  const scored = moves.map((move) => {
    chess.move(move);
    const score = -search(chess, level.depth - 1, -Infinity, Infinity, 1);
    chess.undo();
    return { move, score };
  }).sort((a, b) => b.score - a.score);

  if (Math.random() < level.blunderChance && scored.length > 2) {
    // Pick from the weaker half, but avoid instant mate-against if possible.
    const pool = scored.slice(Math.floor(scored.length / 3));
    const safe = pool.filter((s) => s.score > -MATE + 1000);
    const pickFrom = safe.length ? safe : pool;
    return pickFrom[Math.floor(Math.random() * pickFrom.length)].move;
  }
  const n = Math.min(level.topN, scored.length);
  // Weight toward the best move.
  const idx = Math.min(n - 1, Math.floor(Math.pow(Math.random(), 1.6) * n));
  return scored[idx].move;
}

export function formatEval(cpWhite: number): string {
  if (Math.abs(cpWhite) > MATE - 1000) {
    const mateIn = Math.ceil((MATE - Math.abs(cpWhite)) / 2);
    return (cpWhite > 0 ? "M" : "-M") + mateIn;
  }
  const pawns = cpWhite / 100;
  return (pawns > 0 ? "+" : "") + pawns.toFixed(1);
}
