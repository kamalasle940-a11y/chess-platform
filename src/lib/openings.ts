export interface Opening {
  id: string;
  name: string;
  eco: string;
  moves: string[]; // SAN
  description: string;
  ideas: string[];
  forColor: "White" | "Black" | "Both";
}

export const OPENINGS: Opening[] = [
  {
    id: "italian", name: "Italian Game", eco: "C50", forColor: "White",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Bc5", "c3", "Nf6", "d3", "a6", "O-O", "Ba7"],
    description: "A classical opening aiming at the weak f7 square while building a strong centre with c3 and d4.",
    ideas: ["Target f7 with Bc4", "Prepare d4 with c3", "Castle early, then manoeuvre knights to f1-g3 or d2-f1"],
  },
  {
    id: "ruy-lopez", name: "Ruy Lopez", eco: "C60", forColor: "White",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6", "O-O", "Be7", "Re1", "b5", "Bb3", "d6", "c3", "O-O"],
    description: "One of the oldest and deepest openings. White pressures the knight defending e5 and builds slowly.",
    ideas: ["Pressure e5 indirectly via Nc6", "Keep the bishop pair with Ba4-b3", "Build the centre with c3 and d4"],
  },
  {
    id: "sicilian", name: "Sicilian Defence", eco: "B20", forColor: "Black",
    moves: ["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4", "Nf6", "Nc3", "a6", "Be3", "e5", "Nb3", "Be7"],
    description: "Black's most fighting reply to 1.e4. Asymmetric pawn structure leads to sharp, unbalanced games.",
    ideas: ["Trade a flank pawn for White's centre pawn", "Counterattack on the queenside with ...b5", "Watch the d5 square"],
  },
  {
    id: "french", name: "French Defence", eco: "C00", forColor: "Black",
    moves: ["e4", "e6", "d4", "d5", "Nc3", "Nf6", "e5", "Nfd7", "f4", "c5", "Nf3", "Nc6"],
    description: "A solid, counterpunching defence. Black challenges the centre and attacks White's pawn chain at its base.",
    ideas: ["Attack the d4 base with ...c5", "The light-squared bishop is the problem piece — trade or reroute it", "Break with ...f6 against e5"],
  },
  {
    id: "caro-kann", name: "Caro-Kann Defence", eco: "B10", forColor: "Black",
    moves: ["e4", "c6", "d4", "d5", "Nc3", "dxe4", "Nxe4", "Bf5", "Ng3", "Bg6", "h4", "h6", "Nf3", "Nd7"],
    description: "Rock-solid defence where Black develops the bishop outside the pawn chain before playing ...e6.",
    ideas: ["Develop Bf5 before ...e6 locks it in", "Solid pawn structure, good endgames", "Challenge White's centre later with ...c5"],
  },
  {
    id: "queens-gambit", name: "Queen's Gambit", eco: "D06", forColor: "White",
    moves: ["d4", "d5", "c4", "e6", "Nc3", "Nf6", "Bg5", "Be7", "e3", "O-O", "Nf3", "h6", "Bh4", "b6"],
    description: "White offers a pawn to deflect Black's centre pawn and gain space. Black usually declines and holds firm.",
    ideas: ["Pressure d5 with c4, Nc3 and Bg5", "Minority attack on the queenside in the middlegame", "Control e4 and the c-file"],
  },
  {
    id: "london", name: "London System", eco: "D02", forColor: "White",
    moves: ["d4", "d5", "Bf4", "Nf6", "e3", "e6", "Nf3", "c5", "c3", "Nc6", "Nbd2", "Bd6", "Bg3", "O-O"],
    description: "A system opening: same setup against almost anything. Easy to learn, hard to crack.",
    ideas: ["Bishop outside the chain on f4/g3", "Pyramid pawns c3-d4-e3", "Ne5 outpost supported by f4"],
  },
  {
    id: "kings-indian", name: "King's Indian Defence", eco: "E60", forColor: "Black",
    moves: ["d4", "Nf6", "c4", "g6", "Nc3", "Bg7", "e4", "d6", "Nf3", "O-O", "Be2", "e5", "O-O", "Nc6", "d5", "Ne7"],
    description: "Black lets White build a big centre, then strikes back with ...e5 and a kingside pawn storm.",
    ideas: ["Fianchetto the bishop to g7", "Counter with ...e5, then ...f5", "Kingside attack while White expands on the queenside"],
  },
  {
    id: "english", name: "English Opening", eco: "A10", forColor: "White",
    moves: ["c4", "e5", "Nc3", "Nf6", "g3", "d5", "cxd5", "Nxd5", "Bg2", "Nb6", "Nf3", "Nc6", "O-O", "Be7"],
    description: "A flank opening controlling d5 from the side. Often transposes into reversed Sicilian structures.",
    ideas: ["Control d5 with c4 and Nc3", "Fianchetto to g2 for long-diagonal pressure", "Flexible move orders"],
  },
  {
    id: "scandinavian", name: "Scandinavian Defence", eco: "B01", forColor: "Black",
    moves: ["e4", "d5", "exd5", "Qxd5", "Nc3", "Qa5", "d4", "Nf6", "Nf3", "c6", "Bc4", "Bf5", "Bd2", "e6"],
    description: "Black challenges e4 immediately. The queen comes out early but finds a safe home on a5.",
    ideas: ["Immediate central challenge", "Queen retreats to a5, then solid setup with ...c6 and ...Bf5", "Avoid White's big centre"],
  },
  {
    id: "vienna", name: "Vienna Game", eco: "C25", forColor: "White",
    moves: ["e4", "e5", "Nc3", "Nf6", "f4", "d5", "fxe5", "Nxe4", "Nf3", "Be7", "d3", "Nxc3", "bxc3", "O-O"],
    description: "A sharp, old-school attacking opening. White prepares f4 to blast open the centre and kingside.",
    ideas: ["Prepare f4 with Nc3", "Open the f-file against f7", "Rapid development and attack"],
  },
  {
    id: "petrov", name: "Petrov's Defence", eco: "C42", forColor: "Black",
    moves: ["e4", "e5", "Nf3", "Nf6", "Nxe5", "d6", "Nf3", "Nxe4", "d4", "d5", "Bd3", "Nc6", "O-O", "Be7"],
    description: "Black mirrors White's knight attack instead of defending e5. Famously solid at the top level.",
    ideas: ["Counterattack e4 rather than defend e5", "Symmetrical, drawish structures", "Watch for traps after Nxe5 — always play ...d6 first"],
  },
];
