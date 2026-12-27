"use client";

import { formatEval } from "@/lib/engine";
import Piece from "./Pieces";
import { useEffect, useState } from "react";

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

export function capturedFromFen(fen: string): { byWhite: string[]; byBlack: string[]; diff: number } {
  const start: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const white: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const black: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const ch of fen.split(" ")[0]) {
    const t = ch.toLowerCase();
    if (!(t in start)) continue;
    if (ch === ch.toUpperCase()) white[t]++;
    else black[t]++;
  }
  const byWhite: string[] = [];
  const byBlack: string[] = [];
  let diff = 0;
  for (const t of ["q", "r", "b", "n", "p"]) {
    for (let i = 0; i < Math.max(0, start[t] - black[t]); i++) { byWhite.push(t); diff += VALUES[t]; }
    for (let i = 0; i < Math.max(0, start[t] - white[t]); i++) { byBlack.push(t); diff -= VALUES[t]; }
  }
  return { byWhite, byBlack, diff };
}

export function CapturedRow({ pieces, color, advantage }: { pieces: string[]; color: "w" | "b"; advantage: number }) {
  return (
    <span className="captured-row">
      {pieces.map((p, i) => (
        <span key={i} className="captured-piece"><Piece type={p} color={color} /></span>
      ))}
      {advantage > 0 && <span className="material-adv">+{advantage}</span>}
    </span>
  );
}

export function EvalBar({ cpWhite, orientation = "w" }: { cpWhite: number; orientation?: "w" | "b" }) {
  const clamped = Math.max(-1000, Math.min(1000, cpWhite));
  const whitePct = 50 + 50 * (2 / (1 + Math.exp(-clamped / 300)) - 1);
  const shownPct = orientation === "w" ? whitePct : 100 - whitePct;
  return (
    <div className="eval-bar" title={`Evaluation ${formatEval(cpWhite)}`}>
      <div className="eval-white" style={{ height: `${shownPct}%` }} />
      <span className="eval-label">{formatEval(cpWhite)}</span>
    </div>
  );
}

export function MoveList({
  moves,
  activePly,
  onSelect,
  classifications,
}: {
  moves: string[];
  activePly?: number;
  onSelect?: (ply: number) => void;
  classifications?: (string | null)[];
}) {
  const rows: { num: number; white?: string; black?: string; whitePly: number; blackPly: number }[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({ num: i / 2 + 1, white: moves[i], black: moves[i + 1], whitePly: i, blackPly: i + 1 });
  }
  const icon = (c?: string | null) =>
    c === "blunder" ? " ??" : c === "mistake" ? " ?" : c === "inaccuracy" ? " ?!" : c === "best" ? " ★" : "";
  return (
    <div className="move-list">
      {rows.length === 0 && <div className="empty-state"><span className="empty-icon">♟️</span><p>No moves yet — White to play.</p></div>}
      {rows.map((row) => (
        <div key={row.num} className="move-row">
          <span className="move-num">{row.num}.</span>
          <button
            className={`move-cell ${activePly === row.whitePly ? "active" : ""} ${classifications?.[row.whitePly] ?? ""}`}
            onClick={() => onSelect?.(row.whitePly)}
          >
            {row.white}{icon(classifications?.[row.whitePly])}
          </button>
          {row.black ? (
            <button
              className={`move-cell ${activePly === row.blackPly ? "active" : ""} ${classifications?.[row.blackPly] ?? ""}`}
              onClick={() => onSelect?.(row.blackPly)}
            >
              {row.black}{icon(classifications?.[row.blackPly])}
            </button>
          ) : (
            <span className="move-cell empty" />
          )}
        </div>
      ))}
    </div>
  );
}

export function formatClock(ms: number): string {
  if (!isFinite(ms)) return "∞";
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (ms < 20000) {
    const tenths = Math.floor((Math.max(0, ms) % 1000) / 100);
    return `${m}:${String(s).padStart(2, "0")}.${tenths}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function Toasts() {
  const [items, setItems] = useState<{ id: number; message: string; kind: string }[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail;
      setItems((prev) => [...prev.slice(-3), d]);
      setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== d.id)), 3400);
    };
    window.addEventListener("chesssynth-toast", on);
    return () => window.removeEventListener("chesssynth-toast", on);
  }, []);
  return (
    <div className="toasts" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          <span>{t.kind === "error" ? "⚠️" : t.kind === "info" ? "ℹ️" : "✅"}</span> {t.message}
        </div>
      ))}
    </div>
  );
}

export function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="skeleton-wrap" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-row" style={{ width: `${92 - i * 7}%` }} />
      ))}
    </div>
  );
}
