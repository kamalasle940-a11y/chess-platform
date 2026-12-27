"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import Board from "./Board";
import { MoveList } from "./shared";
import { OPENINGS, Opening } from "@/lib/openings";
import { playSound } from "@/lib/sound";

export default function LessonsView({ theme, sound, initialOpeningId }: { theme: string; sound: boolean; initialOpeningId?: string | null }) {
  const [opening, setOpening] = useState<Opening>(() => OPENINGS.find((o) => o.id === initialOpeningId) ?? OPENINGS[0]);
  const [ply, setPly] = useState(0); // moves played
  const [orientation, setOrientation] = useState<"w" | "b">(() => (OPENINGS.find((o) => o.id === initialOpeningId)?.forColor === "Black" ? "b" : "w"));
  const [autoplay, setAutoplay] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { fen, lastMove } = useMemo(() => {
    const chess = new Chess();
    let last: { from: string; to: string } | null = null;
    for (let i = 0; i < ply; i++) {
      const m = chess.move(opening.moves[i]);
      if (m) last = { from: m.from, to: m.to };
    }
    return { fen: chess.fen(), lastMove: last };
  }, [opening, ply]);

  useEffect(() => {
    if (!autoplay) return;
    timerRef.current = setInterval(() => {
      setPly((p) => {
        if (p >= opening.moves.length) {
          setAutoplay(false);
          return p;
        }
        playSound("move", sound);
        return p + 1;
      });
    }, 1100);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [autoplay, opening, sound]);

  function selectOpening(o: Opening) {
    setOpening(o);
    setPly(0);
    setAutoplay(false);
    setOrientation(o.forColor === "Black" ? "b" : "w");
  }

  return (
    <div className="play-layout">
      <div className="board-column">
        <div className="player-bar">
          <div className="player-info">
            <span className="avatar">📚</span>
            <div>
              <div className="player-name">{opening.name}</div>
              <div className="muted small">
                {opening.eco} · For {opening.forColor} · Move {Math.ceil(ply / 2)}
                {ply > 0 ? ` (${opening.moves[ply - 1]})` : " — start position"}
              </div>
            </div>
          </div>
        </div>
        <Board fen={fen} orientation={orientation} interactive={null} lastMove={lastMove} theme={theme} />
        <div className="button-row board-controls">
          <button className="btn" onClick={() => { setPly(0); setAutoplay(false); }} disabled={ply === 0}>⏮</button>
          <button className="btn" onClick={() => setPly((p) => Math.max(0, p - 1))} disabled={ply === 0}>◀ Prev</button>
          <button
            className="btn btn-primary"
            onClick={() => {
              if (ply >= opening.moves.length) setPly(0);
              setAutoplay((a) => !a);
            }}
          >
            {autoplay ? "⏸ Pause" : "▶ Play"}
          </button>
          <button
            className="btn"
            onClick={() => { setPly((p) => Math.min(opening.moves.length, p + 1)); playSound("move", sound); }}
            disabled={ply >= opening.moves.length}
          >
            Next ▶
          </button>
          <button className="btn btn-ghost" onClick={() => setOrientation((o) => (o === "w" ? "b" : "w"))}>⇅</button>
        </div>
      </div>

      <div className="side-panel">
        <h2>Openings Explorer</h2>
        <p>{opening.description}</p>
        <label className="field-label">Key ideas</label>
        <ul className="ideas-list">
          {opening.ideas.map((idea) => (
            <li key={idea}>{idea}</li>
          ))}
        </ul>
        <label className="field-label">Moves</label>
        <MoveList moves={opening.moves} activePly={ply - 1} onSelect={(p) => { setPly(p + 1); setAutoplay(false); }} />
        <label className="field-label">All openings</label>
        <div className="puzzle-list">
          {OPENINGS.map((o) => (
            <button
              key={o.id}
              className={`puzzle-item ${o.id === opening.id ? "active" : ""}`}
              onClick={() => selectOpening(o)}
            >
              <span>📖 {o.name}</span>
              <span className="muted">{o.eco} · {o.forColor}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
