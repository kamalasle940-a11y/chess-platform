export interface Stats {
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  puzzleRating: number;
  puzzleStreak: number;
  puzzleBestStreak: number;
  solvedPuzzles: string[];
  dailySolvedDate: string;
  sound: boolean;
  theme: string;
  /** Set once the user explicitly picks a board theme. */
  themeChosen?: boolean;
}

const KEY = "chesssynth-stats-v1";

export const DEFAULT_STATS: Stats = {
  rating: 800,
  wins: 0,
  losses: 0,
  draws: 0,
  puzzleRating: 800,
  puzzleStreak: 0,
  puzzleBestStreak: 0,
  solvedPuzzles: [],
  dailySolvedDate: "",
  sound: true,
  theme: "green",
};

export function loadStats(): Stats {
  if (typeof window === "undefined") return DEFAULT_STATS;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw);
    // Classic green is the default board. Older saves may carry the old
    // brown default — migrate those to green unless the user explicitly
    // picked a theme (themeChosen), so a deliberate brown choice sticks.
    if (parsed.theme === "brown" && !parsed.themeChosen) {
      parsed.theme = "green";
    }
    return { ...DEFAULT_STATS, ...parsed };
  } catch {
    return DEFAULT_STATS;
  }
}

export function saveStats(stats: Stats) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(stats));
  } catch {
    // storage unavailable; ignore
  }
}

export function eloChange(player: number, opponent: number, score: 0 | 0.5 | 1, k = 32): number {
  const expected = 1 / (1 + Math.pow(10, (opponent - player) / 400));
  return Math.round(k * (score - expected));
}
