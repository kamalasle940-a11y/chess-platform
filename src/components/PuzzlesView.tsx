"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import Board from "./Board";
import { PUZZLES, Puzzle, dailyPuzzle } from "@/lib/puzzles";
import { Stats, eloChange } from "@/lib/storage";
import { playSound } from "@/lib/sound";

export default function PuzzlesView({
  stats,
  updateStats,
  theme,
  initialDaily = false,
  onPuzzleResult,
}: {
  stats: Stats;
  updateStats: (fn: (s: Stats) => Stats) => void;
  theme: string;
  initialDaily?: boolean;
  /** Signed-in only: persist puzzle rating/solve to Supabase. */
  onPuzzleResult?: (solved: boolean, puzzleRating: number, firstSolve: boolean) => void;
}) {
  const [puzzle, setPuzzle] = useState<Puzzle>(() => (initialDaily ? dailyPuzzle() : PUZZLES[0]));
  const [isDaily, setIsDaily] = useState(initialDaily);
  const chessRef = useRef(new Chess(puzzle.fen));
  const [fen, setFen] = useState(puzzle.fen);
  const [step, setStep] = useState(0); // index into solution
  const [status, setStatus] = useState<"playing" | "solved" | "failed">("playing");
  const [message, setMessage] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [hintSquare, setHintSquare] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [themeFilter, setThemeFilter] = useState("All");
  const ratedRef = useRef(false);

  const playerColor = useMemo(() => (puzzle.fen.split(" ")[1] === "b" ? "b" : "w"), [puzzle]);
  const themes = useMemo(() => ["All", ...Array.from(new Set(PUZZLES.map((p) => p.theme)))], []);
  const filtered = themeFilter === "All" ? PUZZLES : PUZZLES.filter((p) => p.theme === themeFilter);
  const todayKey = new Date().toDateString();
  const dailyDone = stats.dailySolvedDate === todayKey;

  const loadPuzzle = useCallback((p: Puzzle, daily = false) => {
    setPuzzle(p);
    setIsDaily(daily);
    chessRef.current = new Chess(p.fen);
    setFen(p.fen);
    setStep(0);
    setStatus("playing");
    setMessage("");
    setShowHint(false);
    setHintSquare(null);
    setAttempts(0);
    ratedRef.current = false;
  }, []);

  useEffect(() => {
    if (initialDaily) loadPuzzle(dailyPuzzle(), true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDaily]);

  function ratePuzzle(solved: boolean, clean: boolean) {
    if (ratedRef.current) return;
    ratedRef.current = true;
    const score = solved ? 1 : 0;
    const change = eloChange(stats.puzzleRating, puzzle.rating, score as 0 | 1, 24);
    updateStats((s) => {
      const streak = solved && clean ? s.puzzleStreak + 1 : solved ? s.puzzleStreak : 0;
      return {
        ...s,
        puzzleRating: Math.max(100, s.puzzleRating + eloChange(s.puzzleRating, puzzle.rating, score as 0 | 1, 24)),
        puzzleStreak: streak,
        puzzleBestStreak: Math.max(s.puzzleBestStreak, streak),
        solvedPuzzles: solved && !s.solvedPuzzles.includes(puzzle.id)
          ? [...s.solvedPuzzles, puzzle.id]
          : s.solvedPuzzles,
        dailySolvedDate: solved && isDaily ? todayKey : s.dailySolvedDate,
      };
    });
    setMessage(
      solved
        ? `Solved! Puzzle rating ${change >= 0 ? "+" : ""}${change} → ${stats.puzzleRating + change}`
        : `Puzzle rating ${change} → ${stats.puzzleRating + change}`
    );
    onPuzzleResult?.(solved, puzzle.rating, solved && !stats.solvedPuzzles.includes(puzzle.id));
  }

  function handleMove(from: string, to: string, promotion?: string): boolean {
    if (status !== "playing") return false;
    const expected = puzzle.solution[step];
    const played = from + to + (promotion ?? "");
    const expectedBase = expected.slice(0, 4);
    const isCorrect =
      played === expected ||
      (from + to === expectedBase && expected.length === 5 && (promotion ?? "q") === expected[4]);
    if (!isCorrect) {
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      playSound("illegal", stats.sound);
      if (nextAttempts >= 3) {
        setStatus("failed");
        ratePuzzle(false, false);
        setMessage((m) => m || "Out of attempts. See the solution below.");
      } else {
        setMessage(`Not the move. ${3 - nextAttempts} attempt${3 - nextAttempts === 1 ? "" : "s"} left.`);
      }
      return false;
    }
    const chess = chessRef.current;
    const move = chess.move({ from, to, promotion: promotion ?? expected[4] ?? "q" });
    if (!move) return false;
    setFen(chess.fen());
    playSound(chess.inCheck() ? "check" : move.captured ? "capture" : "move", stats.sound);
    const nextStep = step + 1;
    setStep(nextStep);
    setHintSquare(null);
    if (nextStep >= puzzle.solution.length) {
      setStatus("solved");
      playSound("win", stats.sound);
      ratePuzzle(true, attempts === 0 && !showHint);
      return true;
    }
    setMessage("Correct! Keep going…");
    // Opponent reply
    setTimeout(() => {
      const reply = puzzle.solution[nextStep];
      const replyMove = chess.move({
        from: reply.slice(0, 2),
        to: reply.slice(2, 4),
        promotion: reply[4] ?? "q",
      });
      if (replyMove) {
        setFen(chess.fen());
        playSound(chess.inCheck() ? "check" : replyMove.captured ? "capture" : "move", stats.sound);
        setStep(nextStep + 1);
        if (nextStep + 1 >= puzzle.solution.length) {
          setStatus("solved");
          ratePuzzle(true, attempts === 0 && !showHint);
        }
      }
    }, 550);
    return true;
  }

  function showSolution() {
    const chess = new Chess(puzzle.fen);
    const sans: string[] = [];
    for (const uci of puzzle.solution) {
      const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? "q" });
      if (m) sans.push(m.san);
    }
    setMessage(`Solution: ${sans.join(" ")}`);
    if (status === "playing") {
      setStatus("failed");
      ratePuzzle(false, false);
    }
  }

  function nextPuzzle() {
    const idx = filtered.findIndex((p) => p.id === puzzle.id);
    const next = filtered[(idx + 1) % filtered.length] ?? PUZZLES[0];
    loadPuzzle(next, false);
  }

  function randomPuzzle() {
    const pool = filtered.filter((p) => p.id !== puzzle.id);
    loadPuzzle(pool[Math.floor(Math.random() * pool.length)] ?? PUZZLES[0], false);
  }

  const lastMove = useMemo(() => {
    const h = chessRef.current.history({ verbose: true });
    const last = h[h.length - 1];
    return last ? { from: last.from, to: last.to } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  return (
    <div className="play-layout">
      <div className="board-column">
        <div className="player-bar">
          <div className="player-info">
            <span className="avatar">🧩</span>
            <div>
              <div className="player-name">
                {isDaily ? "Daily Puzzle" : puzzle.title} · {puzzle.rating}
              </div>
              <div className="muted small">
                {puzzle.theme} · {playerColor === "w" ? "White" : "Black"} to move
                {puzzle.mate ? " · Find checkmate" : " · Win material"}
              </div>
            </div>
          </div>
          <div className="puzzle-rating-box">
            <strong>{stats.puzzleRating}</strong>
            <span>🔥 {stats.puzzleStreak}</span>
          </div>
        </div>
        <Board
          fen={fen}
          orientation={playerColor}
          interactive={status === "playing" ? playerColor : null}
          onMove={handleMove}
          lastMove={lastMove}
          hintSquare={hintSquare}
          theme={theme}
          onIllegal={() => playSound("illegal", stats.sound)}
        />
        <div className="progress-dots">
          {puzzle.solution.filter((_, i) => i % 2 === 0).map((_, i) => (
            <span key={i} className={`progress-dot ${step > i * 2 ? "done" : ""}`} />
          ))}
        </div>
      </div>

      <div className="side-panel">
        <h2>{status === "solved" ? "✅ Solved!" : status === "failed" ? "❌ Not this time" : "Find the best move"}</h2>
        {message && <p className="message">{message}</p>}
        {showHint && <p className="hint-text">💡 {puzzle.hint}</p>}
        <div className="button-row">
          <button
            className="btn"
            onClick={() => {
              setShowHint(true);
              setHintSquare(puzzle.solution[step]?.slice(0, 2) ?? null);
            }}
            disabled={status !== "playing"}
          >
            💡 Hint
          </button>
          <button className="btn btn-ghost" onClick={showSolution}>Show solution</button>
          <button className="btn btn-ghost" onClick={() => loadPuzzle(puzzle, isDaily)}>↻ Retry</button>
        </div>
        <div className="button-row">
          <button className="btn btn-primary" onClick={nextPuzzle}>Next puzzle →</button>
          <button className="btn" onClick={randomPuzzle}>🎲 Random</button>
          <button className="btn" onClick={() => loadPuzzle(dailyPuzzle(), true)}>
            📅 Daily {dailyDone ? "✓" : ""}
          </button>
        </div>
        <label className="field-label">Theme</label>
        <div className="chip-row">
          {themes.map((t) => (
            <button key={t} className={`chip ${themeFilter === t ? "active" : ""}`} onClick={() => setThemeFilter(t)}>
              {t}
            </button>
          ))}
        </div>
        <label className="field-label">
          Puzzles ({stats.solvedPuzzles.length}/{PUZZLES.length} solved)
        </label>
        <div className="puzzle-list">
          {filtered.map((p) => (
            <button
              key={p.id}
              className={`puzzle-item ${p.id === puzzle.id && !isDaily ? "active" : ""}`}
              onClick={() => loadPuzzle(p, false)}
            >
              <span>{stats.solvedPuzzles.includes(p.id) ? "✅" : "🧩"} {p.title}</span>
              <span className="muted">{p.rating}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
