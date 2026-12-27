"use client";
import { toast } from "@/lib/toast";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import Board from "./Board";
import { CapturedRow, EvalBar, MoveList, capturedFromFen } from "./shared";
import { evaluateFen, findBestMove, formatEval } from "@/lib/engine";
import { playSound } from "@/lib/sound";

export default function AnalysisView({ theme, sound, initialFen }: { theme: string; sound: boolean; initialFen?: string | null }) {
  const chessRef = useRef((() => { try { return initialFen ? new Chess(initialFen) : new Chess(); } catch { return new Chess(); } })());
  const [fen, setFen] = useState(chessRef.current.fen());
  const [history, setHistory] = useState<string[]>([]);
  const [orientation, setOrientation] = useState<"w" | "b">("w");
  const [evalCp, setEvalCp] = useState(0);
  const [bestMove, setBestMove] = useState<{ san: string; from: string; to: string } | null>(null);
  const [showArrow, setShowArrow] = useState(true);
  const [fenInput, setFenInput] = useState("");
  const [message, setMessage] = useState("");

  const captured = useMemo(() => capturedFromFen(fen), [fen]);
  const lastMove = useMemo(() => {
    const h = chessRef.current.history({ verbose: true });
    const last = h[h.length - 1];
    return last ? { from: last.from, to: last.to } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const chess = new Chess(fen);
      if (chess.isCheckmate()) {
        setEvalCp(chess.turn() === "w" ? -100000 : 100000);
        setBestMove(null);
        return;
      }
      if (chess.isDraw() || chess.isStalemate()) {
        setEvalCp(0);
        setBestMove(null);
        return;
      }
      const res = findBestMove(fen, 3);
      setEvalCp((chess.turn() === "w" ? 1 : -1) * res.scoreCp);
      setBestMove(res.move ? { san: res.move.san, from: res.move.from, to: res.move.to } : null);
    }, 60);
    return () => clearTimeout(timer);
  }, [fen]);

  const handleMove = useCallback(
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
      playSound(chess.inCheck() ? "check" : move.captured ? "capture" : "move", sound);
      return true;
    },
    [sound]
  );

  function undo() {
    chessRef.current.undo();
    setFen(chessRef.current.fen());
    setHistory(chessRef.current.history());
  }

  function reset() {
    chessRef.current = new Chess();
    setFen(chessRef.current.fen());
    setHistory([]);
    setMessage("");
  }

  function loadFen() {
    try {
      const chess = new Chess(fenInput.trim());
      chessRef.current = chess;
      setFen(chess.fen());
      setHistory([]);
      setMessage("Position loaded.");
    } catch {
      setMessage("That FEN doesn't look valid.");
    }
  }

  async function copyFen() {
    try {
      await navigator.clipboard.writeText(fen); toast("FEN copied");
      setMessage("FEN copied.");
    } catch {
      setMessage("Clipboard blocked by browser.");
    }
  }

  const turn = fen.split(" ")[1] === "b" ? "Black" : "White";
  const chess = new Chess(fen);
  const status = chess.isCheckmate()
    ? `Checkmate — ${turn === "White" ? "Black" : "White"} wins`
    : chess.isStalemate()
      ? "Stalemate"
      : chess.isDraw()
        ? "Draw"
        : `${turn} to move${chess.inCheck() ? " (in check)" : ""}`;

  return (
    <div className="play-layout">
      <div className="board-with-eval">
        <EvalBar cpWhite={evalCp} orientation={orientation} />
        <div className="board-column">
          <div className="player-bar">
            <div className="player-info">
              <span className="avatar">🔬</span>
              <div>
                <div className="player-name">Analysis Board</div>
                <CapturedRow
                  pieces={orientation === "w" ? captured.byBlack : captured.byWhite}
                  color={orientation === "w" ? "w" : "b"}
                  advantage={orientation === "w" ? -captured.diff : captured.diff}
                />
              </div>
            </div>
            <div className="eval-text">{formatEval(evalCp)}</div>
          </div>
          <Board
            fen={fen}
            orientation={orientation}
            interactive="both"
            onMove={handleMove}
            lastMove={lastMove}
            arrow={showArrow && bestMove ? { from: bestMove.from, to: bestMove.to } : null}
            theme={theme}
            onIllegal={() => playSound("illegal", sound)}
          />
          <div className="player-bar">
            <div className="player-info">
              <span className="avatar">♟️</span>
              <div>
                <div className="player-name">{status}</div>
                <CapturedRow
                  pieces={orientation === "w" ? captured.byWhite : captured.byBlack}
                  color={orientation === "w" ? "b" : "w"}
                  advantage={orientation === "w" ? captured.diff : -captured.diff}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="side-panel">
        <h2>Analysis</h2>
        <p className="muted">
          Move pieces for both sides. The engine evaluates every position.
          Material-only eval right now: {formatEval(evaluateFen(fen))}.
        </p>
        {bestMove && (
          <div className="best-move-box">
            <span>Best move for {turn}:</span>
            <strong>{bestMove.san}</strong>
            <button
              className="btn btn-primary btn-small"
              onClick={() => handleMove(bestMove.from, bestMove.to, "q")}
            >
              Play it
            </button>
          </div>
        )}
        <label className="toggle-row">
          <input type="checkbox" checked={showArrow} onChange={(e) => setShowArrow(e.target.checked)} />
          Show best-move arrow
        </label>
        <MoveList moves={history} activePly={history.length - 1} />
        <div className="button-row">
          <button className="btn" onClick={undo} disabled={history.length === 0}>↩ Undo</button>
          <button className="btn" onClick={reset}>Reset</button>
          <button className="btn btn-ghost" onClick={() => setOrientation((o) => (o === "w" ? "b" : "w"))}>
            ⇅ Flip
          </button>
        </div>
        <label className="field-label">Load position (FEN)</label>
        <div className="fen-row">
          <input
            className="text-input"
            value={fenInput}
            onChange={(e) => setFenInput(e.target.value)}
            placeholder="Paste a FEN here…"
          />
          <button className="btn" onClick={loadFen}>Load</button>
          <button className="btn btn-ghost" onClick={copyFen}>Copy FEN</button>
        </div>
        {message && <p className="message">{message}</p>}
      </div>
    </div>
  );
}
