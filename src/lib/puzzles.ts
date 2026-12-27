export interface Puzzle {
  id: string;
  title: string;
  fen: string;
  solution: string[]; // UCI moves, alternating player / opponent
  rating: number;
  theme: string;
  hint: string;
  mate?: boolean;
}

export const PUZZLES: Puzzle[] = [
  // ---- Mate in 1 ----
  { id: "m1-backrank", title: "Back-rank finish", fen: "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1", solution: ["a1a8"], rating: 600, theme: "Mate in 1", hint: "The king is trapped behind its own pawns.", mate: true },
  { id: "m1-queen-corner", title: "Queen and king squeeze", fen: "7k/8/5KQ1/8/8/8/8/8 w - - 0 1", solution: ["g6g7"], rating: 650, theme: "Mate in 1", hint: "Your king protects the queen up close.", mate: true },
  { id: "m1-smothered", title: "Smothered knight", fen: "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1", solution: ["g5f7"], rating: 900, theme: "Mate in 1", hint: "The knight mates a king boxed in by its own pieces.", mate: true },
  { id: "m1-fools", title: "The fastest mate", fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 1", solution: ["d8h4"], rating: 500, theme: "Mate in 1", hint: "Black to move. The diagonal to the king is wide open.", mate: true },
  { id: "m1-scholars", title: "Scholar's strike", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1", solution: ["h5f7"], rating: 700, theme: "Mate in 1", hint: "f7 is defended only by the king.", mate: true },
  { id: "m1-ladder", title: "Ladder mate", fen: "7k/R7/1R6/8/8/8/8/6K1 w - - 0 1", solution: ["b6b8"], rating: 650, theme: "Mate in 1", hint: "One rook cuts off the escape rank.", mate: true },
  { id: "m1-promotion", title: "Promotion mate", fen: "7k/5Ppp/8/8/8/8/8/6K1 w - - 0 1", solution: ["f7f8q"], rating: 750, theme: "Mate in 1", hint: "A new queen on the back rank ends it.", mate: true },
  { id: "m1-arabian", title: "Arabian mate", fen: "7k/5R1p/5N2/8/8/8/8/6K1 w - - 0 1", solution: ["f7h7"], rating: 950, theme: "Mate in 1", hint: "Knight covers g8 and protects the rook on h7.", mate: true },
  { id: "m1-queen-back", title: "Queen on the back rank", fen: "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", solution: ["d1d8"], rating: 600, theme: "Mate in 1", hint: "Same back-rank idea, with the queen.", mate: true },
  { id: "m1-knight-rook", title: "Knight and rook net", fen: "7k/7p/8/6N1/8/8/8/6RK w - - 0 1", solution: ["g5f7"], rating: 900, theme: "Mate in 1", hint: "The rook guards the g-file escape.", mate: true },
  { id: "m1-anastasia", title: "Anastasia's mate", fen: "7k/4Nppp/8/6N1/8/8/8/6KR w - - 0 1", solution: ["h1h7"], rating: 1000, theme: "Mate in 1", hint: "Knights cover g8 and protect the rook on h7.", mate: true },
  { id: "m1-queen-h7", title: "Queen takes h7", fen: "7k/6pp/8/6N1/8/8/8/6KQ w - - 0 1", solution: ["h1h7"], rating: 850, theme: "Mate in 1", hint: "The knight protects the queen on h7.", mate: true },

  // ---- Mate in 2 / 3 ----
  { id: "m2-opera", title: "Opera mate", fen: "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w - - 0 1", solution: ["b3b8", "d7b8", "d1d8"], rating: 1400, theme: "Mate in 2", hint: "Sacrifice the queen to drag the knight away.", mate: true },
  { id: "m2-queen-knight", title: "Queen and knight net", fen: "7k/8/4N3/8/8/8/8/1Q4K1 w - - 0 1", solution: ["b1b7", "h8g8", "b7g7"], rating: 1100, theme: "Mate in 2", hint: "Queen to b7 forces the king out; the knight guards g7.", mate: true },
  { id: "m2-rook-queen", title: "Rook check, queen mate", fen: "6k1/5pp1/8/8/8/8/8/3QR1K1 w - - 0 1", solution: ["e1e8", "g8h7", "d1h5"], rating: 1150, theme: "Mate in 2", hint: "Rook check drives the king to h7, where the queen mates.", mate: true },
  { id: "m2-smothered-sac", title: "Queen sac, smothered mate", fen: "5r1k/4N1pp/8/6N1/2Q5/8/8/6K1 w - - 0 1", solution: ["c4g8", "f8g8", "g5f7"], rating: 1500, theme: "Mate in 2", hint: "Sacrifice the queen on g8; the rook must take and block the king in.", mate: true },
  { id: "m2-battery", title: "Bishop battery mate", fen: "6k1/5pB1/8/4N3/8/8/8/3Q2K1 w - - 0 1", solution: ["d1d8", "g8h7", "d8h8"], rating: 1100, theme: "Mate in 2", hint: "Check drives the king to h7; the bishop protects mate on h8.", mate: true },
  { id: "m3-legal", title: "Legal's mate", fen: "r1bqkbnr/ppp2p1p/2np2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1", solution: ["f3e5", "g4d1", "c4f7", "e8e7", "c3d5"], rating: 1600, theme: "Mate in 3", hint: "Ignore the queen. Take on e5 and let them grab it.", mate: true },
  { id: "m2-damiano", title: "Damiano's mate", fen: "7k/6pp/6P1/5N2/8/8/8/6KQ w - - 0 1", solution: ["h1b7", "h8g8", "b7g7"], rating: 1300, theme: "Mate in 2", hint: "Queen to b7 threatens mate on g7, guarded by the knight.", mate: true },
  { id: "m2-discovered", title: "Quiet bishop, loud rook", fen: "7k/7p/5PP1/3B4/8/8/8/4R1K1 w - - 0 1", solution: ["d5f7", "h7h6", "e1e8"], rating: 1250, theme: "Mate in 2", hint: "Bishop to f7 takes away g8 and h7.", mate: true },
  { id: "m2-queen-drive", title: "Bishop seals the exits", fen: "7k/6p1/8/5B2/8/8/6P1/3Q2K1 w - - 0 1", solution: ["f5g6", "h8g8", "d1d8"], rating: 1350, theme: "Mate in 2", hint: "Bishop to g6 covers f7 and h7, then mate on the back rank.", mate: true },
  { id: "m2-rook-drive", title: "Queen cuts off, rook mates", fen: "7k/8/8/5B2/8/8/8/3QR1K1 w - - 0 1", solution: ["d1d7", "h8g8", "e1e8"], rating: 1200, theme: "Mate in 2", hint: "Queen to d7 covers the seventh rank; then the rook mates.", mate: true },

  // ---- Tactics: win material ----
  { id: "t-royal-fork", title: "Royal fork", fen: "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", solution: ["d5c7", "e8d7", "c7a8"], rating: 900, theme: "Fork", hint: "Check the king and attack the rook at once." },
  { id: "t-skewer", title: "Rook skewer", fen: "4k2r/8/8/8/8/8/8/R3K3 w - - 0 1", solution: ["a1a8", "e8e7", "a8h8"], rating: 950, theme: "Skewer", hint: "Check through the king to the rook behind." },
  { id: "t-pin-pawn", title: "Pinned knight", fen: "4k3/8/2n5/1B1P4/8/8/8/4K3 w - - 0 1", solution: ["d5c6"], rating: 1000, theme: "Pin", hint: "The knight is pinned to the king by the bishop." },
  { id: "t-queen-fork", title: "Queen fork", fen: "r3k3/8/8/8/8/8/8/3Q2K1 w - - 0 1", solution: ["d1a4", "e8e7", "a4a8"], rating: 1050, theme: "Fork", hint: "Check on the diagonal, then take the rook." },
  { id: "t-pin-queen", title: "Pawn takes pinned queen", fen: "4k3/4q3/5P2/8/8/8/8/4R1K1 w - - 0 1", solution: ["f6e7"], rating: 1100, theme: "Pin", hint: "The queen can't leave the e-file." },
  { id: "t-deflect-queen", title: "Win the queen", fen: "3q1rk1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1", solution: ["d1d8", "f8d8"], rating: 900, theme: "Deflection", hint: "Rook for queen is a great trade." },
  { id: "t-pawn-fork", title: "Pawn fork choice", fen: "4k3/8/3n1r2/4P3/8/8/8/4K3 w - - 0 1", solution: ["e5f6"], rating: 850, theme: "Fork", hint: "Your pawn attacks two pieces. Take the more valuable one." },
  { id: "t-knight-fork-qr", title: "Knight forks queen and rook", fen: "3qk2r/8/8/4N3/8/8/8/4K3 w - - 0 1", solution: ["e5f7", "d8d6", "f7h8"], rating: 1150, theme: "Fork", hint: "One knight attacks both heavy pieces." },
  { id: "t-zwischenzug", title: "Check first, then take", fen: "r3k3/8/8/3q4/8/8/8/R2R2K1 w - - 0 1", solution: ["a1a8", "e8e7", "d1d5"], rating: 1200, theme: "Zwischenzug", hint: "An in-between check wins the queen for free." },
  { id: "t-enpassant", title: "En passant", fen: "4k3/8/8/3Pp3/8/8/8/4K3 w - e6 0 1", solution: ["d5e6"], rating: 700, theme: "Special move", hint: "The pawn just jumped two squares past yours." },
  { id: "t-pin-knight-pawn", title: "Attack the pinned knight", fen: "4k3/4n3/5P2/8/8/8/8/4R1K1 w - - 0 1", solution: ["f6e7"], rating: 1000, theme: "Pin", hint: "The knight is pinned; your pawn can just take it." },
  { id: "t-backrank-queen", title: "Free queen?", fen: "6k1/5ppp/3q4/8/8/8/8/3R2K1 w - - 0 1", solution: ["d1d6"], rating: 600, theme: "Hanging piece", hint: "Always check if a piece is defended." },
];

export function dailyPuzzle(date = new Date()): Puzzle {
  const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return PUZZLES[hash % PUZZLES.length];
}
