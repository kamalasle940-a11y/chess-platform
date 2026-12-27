"use client";
import { toast } from "@/lib/toast";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import Board from "./Board";
import { CapturedRow, MoveList, capturedFromFen, formatClock } from "./shared";
import { LEVELS, evaluateFen, findBestMove, findLevelMove } from "@/lib/engine";
import type { Stats } from "@/lib/storage";
import type { RecordGameInput } from "@/lib/account";
import { playSound } from "@/lib/sound";

const TIME_CONTROLS = [
  { label: "Bullet 1", minutes: 1 },
  { label: "Bullet 3", minutes: 3 },
  { label: "Blitz 5", minutes: 5 },
  { label: "Rapid 10", minutes: 10 },
  { label: "Unlimited", minutes: 0 },
];

interface ReviewData {
  classifications: (string | null)[];
  accuracy: number;
  blunders: number;
  mistakes: number;
}

export default function PlayView({
  stats,
  updateStats,
  theme,
  onGameEnd,
}: {
  stats: Stats;
  updateStats: (fn: (s: Stats) => Stats) => void;
  theme: string;
  /** Signed-in only: persist result/history to Supabase (no Elo for bot games). */
  onGameEnd?: (input: RecordGameInput) => void;
}) {
  const chessRef = useRef(new Chess());
  const [fen, setFen] = useState(chessRef.current.fen());
  const [history, setHistory] = useState<string[]>([]);
  const [fens, setFens] = useState<string[]>([chessRef.current.fen()]);
  const [phase, setPhase] = useState<"setup" | "playing" | "over">("setup");
  const [colorChoice, setColorChoice] = useState<"w" | "b" | "random">("w");
  const [playerColor, setPlayerColor] = useState<"w" | "b">("w");
  const [levelIdx, setLevelIdx] = useState(2);
  const [tcIdx, setTcIdx] = useState(3);
  const [orientation, setOrientation] = useState<"w" | "b">("w");
  const [clocks, setClocks] = useState<{ w: number; b: number }>({ w: Infinity, b: Infinity });
  const [result, setResult] = useState<string>("");
  const [resultDetail, setResultDetail] = useState<string>("");
  const [message, setMessage] = useState<string>("");
  const [review, setReview] = useState<ReviewData | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [botThinking, setBotThinking] = useState(false);
  const recordedRef = useRef(false);
  const lastTickRef = useRef<number>(Date.now());
  const level = LEVELS[levelIdx];

  const lastMove = useMemo(() => {
    const h = chessRef.current.history({ verbose: true });
    const last = h[h.length - 1];
    return last ? { from: last.from, to: last.to } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  const captured = useMemo(() => capturedFromFen(fen), [fen]);

  const finishGame = useCallback(
    (outcome: "win" | "loss" | "draw", title: string, detail: string) => {
      setPhase("over");
      setResult(title);
      setResultDetail(detail);
      playSound(outcome === "win" ? "win" : outcome === "loss" ? "lose" : "draw", stats.sound);
      if (!recordedRef.current) {
        recordedRef.current = true;
        // Bot games are unrated: history + W/L/D only, no Elo gain/loss.
        // Rating is reserved for online multiplayer games.
        setMessage("Bot game — no rating change. Rating is earned in online games.");
        updateStats((s) => ({
          ...s,
          wins: s.wins + (outcome === "win" ? 1 : 0),
          losses: s.losses + (outcome === "loss" ? 1 : 0),
          draws: s.draws + (outcome === "draw" ? 1 : 0),
        }));
        onGameEnd?.({
          opponent: `Computer · Level ${level.level} ${level.name}`,
          opponentRating: level.rating,
          result: outcome,
          color: playerColor,
          timeControl: TIME_CONTROLS[tcIdx].label,
          movesPgn: chessRef.current.pgn(),
        });
      }
    },
    [level, onGameEnd, playerColor, stats.sound, tcIdx, updateStats]
  );

  const checkGameEnd = useCallback((): boolean => {
    const chess = chessRef.current;
    if (chess.isCheckmate()) {
      const winner = chess.turn() === "w" ? "b" : "w";
      if (winner === playerColor) finishGame("win", "You win!", "Checkmate. Beautifully played.");
      else finishGame("loss", "Computer wins", "Checkmate. Review the game to find where it turned.");
      return true;
    }
    if (chess.isStalemate()) { finishGame("draw", "Draw", "Stalemate — no legal moves."); return true; }
    if (chess.isThreefoldRepetition()) { finishGame("draw", "Draw", "Threefold repetition."); return true; }
    if (chess.isInsufficientMaterial()) { finishGame("draw", "Draw", "Insufficient material to checkmate."); return true; }
    if (chess.isDraw()) { finishGame("draw", "Draw", "Draw by the fifty-move rule."); return true; }
    return false;
  }, [finishGame, playerColor]);

  const applyMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      const chess = chessRef.current;
      let move;
      try {
        move = chess.move({ from, to, promotion: promotion ?? "q" });
      } catch {
        return false;
      }
      if (!move) return false;
      setFen(chess.fen());
      setHistory(chess.history());
      setFens((prev) => [...prev, chess.fen()]);
      setViewPly(null);
      if (chess.inCheck()) playSound("check", stats.sound);
      else if (move.captured) playSound("capture", stats.sound);
      else if (move.flags.includes("k") || move.flags.includes("q")) playSound("castle", stats.sound);
      else if (move.promotion) playSound("promote", stats.sound);
      else playSound("move", stats.sound);
      checkGameEnd();
      return true;
    },
    [checkGameEnd, stats.sound]
  );

  function startGame() {
    const color = colorChoice === "random" ? (Math.random() < 0.5 ? "w" : "b") : colorChoice;
    chessRef.current = new Chess();
    recordedRef.current = false;
    setPlayerColor(color);
    setOrientation(color);
    setFen(chessRef.current.fen());
    setHistory([]);
    setFens([chessRef.current.fen()]);
    setResult("");
    setResultDetail("");
    setMessage("");
    setReview(null);
    setViewPly(null);
    const minutes = TIME_CONTROLS[tcIdx].minutes;
    setClocks({ w: minutes ? minutes * 60000 : Infinity, b: minutes ? minutes * 60000 : Infinity });
    lastTickRef.current = Date.now();
    setPhase("playing");
  }

  // Engine move — with a natural human-like thinking pause. The bot never
  // replies instantly: 600–2000ms, longer for higher levels and busier
  // positions, so premoves have time to be set.
  useEffect(() => {
    if (phase !== "playing") { setBotThinking(false); return; }
    const chess = chessRef.current;
    if (chess.turn() === playerColor || chess.isGameOver()) { setBotThinking(false); return; }
    setBotThinking(true);
    const legalCount = chess.moves().length;
    const inCheck = chess.inCheck() ? 250 : 0;
    const delay = Math.min(2000, Math.max(600,
      650 + levelIdx * 130 + legalCount * 9 + inCheck + Math.random() * 550));
    const timer = setTimeout(() => {
      const move = findLevelMove(chess.fen(), level);
      setBotThinking(false);
      if (move) applyMove(move.from, move.to, move.promotion);
    }, delay);
    return () => { clearTimeout(timer); setBotThinking(false); };
  }, [fen, phase, playerColor, level, levelIdx, applyMove]);

  // Clocks
  useEffect(() => {
    if (phase !== "playing" || TIME_CONTROLS[tcIdx].minutes === 0) return;
    lastTickRef.current = Date.now();
    const interval = setInterval(() => {
      const now = Date.now();
      const elapsed = now - lastTickRef.current;
      lastTickRef.current = now;
      const turn = chessRef.current.turn();
      setClocks((prev) => {
        const next = { ...prev, [turn]: prev[turn] - elapsed };
        if (next[turn] <= 0) {
          next[turn] = 0;
          clearInterval(interval);
          if (turn === playerColor) finishGame("loss", "Computer wins", "You ran out of time.");
          else finishGame("win", "You win!", "The computer ran out of time.");
        }
        return next;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [phase, tcIdx, playerColor, finishGame]);

  function resign() {
    if (phase !== "playing") return;
    finishGame("loss", "Computer wins", "You resigned.");
  }

  function offerDraw() {
    if (phase !== "playing") return;
    const evalCp = evaluateFen(fen) * (playerColor === "w" ? 1 : -1);
    const moveCount = history.length;
    if (moveCount < 10) {
      setMessage("The computer declines — the game just started.");
    } else if (evalCp > 150) {
      setMessage("The computer declines — it thinks it's winning.");
    } else if (evalCp < -300 || Math.random() < 0.4) {
      finishGame("draw", "Draw", "The computer accepted your draw offer.");
    } else {
      setMessage("The computer declines the draw offer.");
    }
  }

  function buildPgn(): string {
    const moves: string[] = [];
    for (let i = 0; i < history.length; i += 2) {
      moves.push(`${i / 2 + 1}. ${history[i]}${history[i + 1] ? " " + history[i + 1] : ""}`);
    }
    const white = playerColor === "w" ? "You" : `ChessSynth Level ${level.level}`;
    const black = playerColor === "b" ? "You" : `ChessSynth Level ${level.level}`;
    return `[Event "ChessSynth vs Computer"]\n[Site "ChessSynth"]\n[White "${white}"]\n[Black "${black}"]\n[Result "*"]\n\n${moves.join(" ")} *`;
  }

  async function copyPgn() {
    try {
      await navigator.clipboard.writeText(buildPgn());
      setMessage("PGN copied to clipboard."); toast("PGN copied");
    } catch {
      setMessage("Could not copy — your browser blocked clipboard access.");
    }
  }

  function downloadPgn() {
    const blob = new Blob([buildPgn()], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "chesssynth-game.pgn";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function runReview() {
    if (reviewing || history.length === 0) return;
    setReviewing(true);
    const evals: number[] = [];
    for (let i = 0; i < fens.length; i++) {
      const pos = new Chess(fens[i]);
      if (pos.isCheckmate()) evals.push(pos.turn() === "w" ? -100000 : 100000);
      else {
        const res = findBestMove(fens[i], 2);
        evals.push((pos.turn() === "w" ? 1 : -1) * res.scoreCp);
      }
      if (i % 6 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    const classifications: (string | null)[] = [];
    let totalLoss = 0;
    let playerMoves = 0;
    let blunders = 0;
    let mistakes = 0;
    for (let i = 0; i < history.length; i++) {
      const moverIsWhite = i % 2 === 0;
      const before = Math.max(-1500, Math.min(1500, evals[i]));
      const after = Math.max(-1500, Math.min(1500, evals[i + 1]));
      const loss = moverIsWhite ? before - after : after - before;
      let cls: string | null = null;
      if (loss > 250) cls = "blunder";
      else if (loss > 120) cls = "mistake";
      else if (loss > 60) cls = "inaccuracy";
      else if (loss <= 10) cls = "best";
      classifications.push(cls);
      const moverIsPlayer = (moverIsWhite ? "w" : "b") === playerColor;
      if (moverIsPlayer) {
        playerMoves++;
        totalLoss += Math.max(0, Math.min(600, loss));
        if (cls === "blunder") blunders++;
        if (cls === "mistake") mistakes++;
      }
    }
    const avgLoss = playerMoves ? totalLoss / playerMoves : 0;
    const accuracy = Math.max(5, Math.min(99, Math.round(100 - avgLoss / 4)));
    setReview({ classifications, accuracy, blunders, mistakes });
    setReviewing(false);
  }

  const topColor = orientation === "w" ? "b" : "w";
  const bottomColor = orientation;
  const displayFen = viewPly !== null ? fens[viewPly + 1] ?? fen : fen;

  function playerBar(color: "w" | "b") {
    const isPlayer = color === playerColor;
    const name = isPlayer ? "You" : `Computer · Level ${level.level} ${level.name} (${level.rating})`;
    const pieces = color === "w" ? captured.byWhite : captured.byBlack;
    const capturedColor = color === "w" ? "b" : "w";
    const advantage = color === "w" ? captured.diff : -captured.diff;
    return (
      <div className="player-bar">
        <div className="player-info">
          <span className={`avatar ${color}`}>{isPlayer ? "🧑" : "🤖"}</span>
          <div>
            <div className="player-name">{name}{!isPlayer && botThinking && phase === "playing" ? <span className="thinking-dots" aria-label="thinking"><span>.</span><span>.</span><span>.</span></span> : null}</div>
            <CapturedRow pieces={pieces} color={capturedColor as "w" | "b"} advantage={advantage} />
          </div>
        </div>
        <div className={`clock ${phase === "playing" && chessRef.current.turn() === color ? "active" : ""} ${clocks[color] < 20000 ? "low" : ""}`}>
          {formatClock(clocks[color])}
        </div>
      </div>
    );
  }

  return (
    <div className="play-layout">
      <div className="board-column">
        {playerBar(topColor)}
        <Board
          fen={displayFen}
          orientation={orientation}
          interactive={phase === "playing" && viewPly === null ? playerColor : null}
          onMove={(from, to, promotion) => applyMove(from, to, promotion)}
          lastMove={viewPly === null ? lastMove : null}
          theme={theme}
          onIllegal={() => playSound("illegal", stats.sound)}
          allowPremove
        />
        {playerBar(bottomColor)}
        {viewPly !== null && (
          <button className="btn btn-ghost btn-small" onClick={() => setViewPly(null)}>
            Back to live position
          </button>
        )}
      </div>

      <div className="side-panel">
        {phase === "setup" && (
          <>
            <h2>🤖 Play Bots</h2>
            <p className="muted small">Unrated games vs the computer. For rated Elo vs real people, use Play Online.</p>
            <label className="field-label">Difficulty</label>
            <div className="level-grid">
              {LEVELS.map((l, i) => (
                <button key={l.level} className={`chip ${i === levelIdx ? "active" : ""}`} onClick={() => setLevelIdx(i)}>
                  {l.level} · {l.name}
                  <span className="chip-sub">{l.rating}</span>
                </button>
              ))}
            </div>
            <label className="field-label">Time control</label>
            <div className="chip-row">
              {TIME_CONTROLS.map((tc, i) => (
                <button key={tc.label} className={`chip ${i === tcIdx ? "active" : ""}`} onClick={() => setTcIdx(i)}>
                  {tc.label}
                </button>
              ))}
            </div>
            <label className="field-label">Play as</label>
            <div className="chip-row">
              {(["w", "random", "b"] as const).map((c) => (
                <button key={c} className={`chip ${colorChoice === c ? "active" : ""}`} onClick={() => setColorChoice(c)}>
                  {c === "w" ? "♔ White" : c === "b" ? "♚ Black" : "🎲 Random"}
                </button>
              ))}
            </div>
            <button className="btn btn-primary btn-big" onClick={startGame}>
              ▶ Start game
            </button>
            <p className="muted">
              Online rating: <strong>{stats.rating}</strong> · vs computer {stats.wins}W / {stats.losses}L / {stats.draws}D
              <br />
              Bot games are unrated — they don't change your rating.
            </p>
          </>
        )}

        {phase !== "setup" && (
          <>
            <h2>
              {phase === "playing"
                ? chessRef.current.turn() === playerColor
                  ? "Your move"
                  : "Computer is thinking…"
                : result}
            </h2>
            {phase === "over" && <p className="result-detail">{resultDetail}</p>}
            {phase === "playing" && botThinking && <p className="muted small">Bot is thinking — you can premove: tap your piece, then its square. Right-click cancels.</p>}
            {message && <p className="message">{message}</p>}
            <MoveList
              moves={history}
              activePly={viewPly ?? history.length - 1}
              onSelect={(ply) => setViewPly(ply === history.length - 1 ? null : ply)}
              classifications={review?.classifications}
            />
            {phase === "playing" && (
              <div className="button-row">
                <button className="btn" onClick={offerDraw}>½ Offer draw</button>
                <button className="btn btn-danger" onClick={resign}>⚑ Resign</button>
                <button className="btn btn-ghost" onClick={() => setOrientation((o) => (o === "w" ? "b" : "w"))}>
                  ⇅ Flip
                </button>
              </div>
            )}
            {phase === "over" && (
              <>
                {review && (
                  <div className="review-box">
                    <div className="review-stats">
                      <div><strong>{review.accuracy}%</strong><span>Accuracy</span></div>
                      <div><strong>{review.blunders}</strong><span>Blunders</span></div>
                      <div><strong>{review.mistakes}</strong><span>Mistakes</span></div>
                    </div>
                    <p className="muted">Tap a move to see the position. ?? = blunder, ? = mistake, ?! = inaccuracy, ★ = best move.</p>
                  </div>
                )}
                <div className="button-row">
                  <button className="btn btn-primary" onClick={startGame}>↻ Rematch</button>
                  <button className="btn" onClick={runReview} disabled={reviewing}>
                    {reviewing ? "Reviewing…" : "🔍 Game review"}
                  </button>
                  <button className="btn btn-ghost" onClick={() => setPhase("setup")}>New setup</button>
                </div>
                <div className="button-row">
                  <button className="btn btn-ghost" onClick={copyPgn}>Copy PGN</button>
                  <button className="btn btn-ghost" onClick={downloadPgn}>Download PGN</button>
                  <button className="btn btn-ghost" onClick={() => setOrientation((o) => (o === "w" ? "b" : "w"))}>
                    ⇅ Flip
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
