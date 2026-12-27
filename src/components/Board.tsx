"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import Piece from "./Pieces";

export const THEMES: Record<string, { name: string; light: string; dark: string }> = {
  green: { name: "Tournament Green", light: "#eeeed2", dark: "#769656" },
  brown: { name: "Classic Brown", light: "#f0d9b5", dark: "#b58863" },
  blue: { name: "Ocean Blue", light: "#dee3e6", dark: "#8ca2ad" },
  slate: { name: "Slate", light: "#e8e8e8", dark: "#6f7d8c" },
  purple: { name: "Royal Purple", light: "#e9e4f5", dark: "#8b7bb8" },
  coral: { name: "Coral", light: "#fbe8dd", dark: "#d18b6a" },
};


export interface BoardProps {
  fen: string;
  orientation?: "w" | "b";
  interactive?: "w" | "b" | "both" | null;
  onMove?: (from: string, to: string, promotion?: string) => boolean;
  lastMove?: { from: string; to: string } | null;
  hintSquare?: string | null;
  arrow?: { from: string; to: string } | null;
  theme?: string;
  onIllegal?: () => void;
  /** Allow queueing a move while opponent is to move (bot + online). */
  allowPremove?: boolean;
}

function parseFen(fen: string): (string | null)[][] {
  const rows = fen.split(" ")[0].split("/");
  return rows.map((row) => {
    const cells: (string | null)[] = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) cells.push(null);
      else cells.push(ch);
    }
    return cells;
  });
}

const FILES = "abcdefgh";

export default function Board({
  fen,
  orientation = "w",
  interactive = null,
  onMove,
  lastMove = null,
  hintSquare = null,
  arrow = null,
  theme = "green",
  onIllegal,
  allowPremove = false,
}: BoardProps) {
  const colors = THEMES[theme] ?? THEMES.green;
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ from: string; x: number; y: number } | null>(null);
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null);
  const [premove, setPremove] = useState<{ from: string; to: string } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  const chess = useMemo(() => {
    try { return new Chess(fen); } catch { return new Chess(); }
  }, [fen]);
  const grid = useMemo(() => parseFen(fen), [fen]);

  const legalTargets = useMemo(() => {
    if (!selected) return new Map<string, boolean>();
    const map = new Map<string, boolean>();
    for (const m of chess.moves({ square: selected as never, verbose: true })) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selected]);

  const myColor = interactive === "w" || interactive === "b" ? interactive : null;
  const isMyTurn = myColor !== null && chess.turn() === myColor;
  const premoving = allowPremove && myColor !== null && !isMyTurn;

  // Geometric (pseudo-legal) targets for premoves: squares this piece could
  // move to after the opponent moves, including recaptures on squares
  // currently occupied by own pieces.
  const premoveTargets = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!premoving || !selected) return map;
    const piece = chess.get(selected as never);
    if (!piece) return map;
    const f0 = FILES.indexOf(selected[0]);
    const r0 = 8 - Number(selected[1]); // grid row 0 = rank 8
    const add = (f: number, r: number) => {
      if (f < 0 || f > 7 || r < 0 || r > 7) return false;
      map.set(FILES[f] + (8 - r), Boolean(grid[r][f]));
      return !grid[r][f];
    };
    const slide = (dirs: [number, number][]) => {
      for (const [df, dr] of dirs) {
        let f = f0 + df, r = r0 + dr;
        while (add(f, r)) { f += df; r += dr; }
      }
    };
    const diag: [number, number][] = [[1,1],[1,-1],[-1,1],[-1,-1]];
    const straight: [number, number][] = [[1,0],[-1,0],[0,1],[0,-1]];
    switch (piece.type) {
      case "n":
        for (const [df, dr] of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]] as [number,number][]) add(f0+df, r0+dr);
        break;
      case "k":
        for (const [df, dr] of [...diag, ...straight]) add(f0+df, r0+dr);
        if (selected === (piece.color === "w" ? "e1" : "e8")) { add(6, r0); add(2, r0); }
        break;
      case "b": slide(diag); break;
      case "r": slide(straight); break;
      case "q": slide([...diag, ...straight]); break;
      case "p": {
        const dir = piece.color === "w" ? -1 : 1;
        const startRow = piece.color === "w" ? 6 : 1;
        add(f0, r0 + dir);
        if (r0 === startRow) add(f0, r0 + 2 * dir);
        add(f0 - 1, r0 + dir); add(f0 + 1, r0 + dir);
        break;
      }
    }
    map.delete(selected);
    return map;
  }, [premoving, selected, chess, grid]);

  const shownTargets = premoving ? premoveTargets : legalTargets;

  // Fire the premove the instant it becomes our turn, if still legal.
  useEffect(() => {
    if (!premove || !isMyTurn) return;
    const { from, to } = premove;
    setPremove(null);
    setSelected(null);
    const legal = chess.moves({ square: from as never, verbose: true }).filter((m) => m.to === to);
    if (legal.length === 0) return; // position changed; premove fizzles
    onMove?.(from, to, legal.some((m) => m.promotion) ? "q" : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  // Clear premove if board becomes non-interactive (game over / new game).
  useEffect(() => { if (!interactive) { setPremove(null); setSelected(null); } }, [interactive]);

  const checkSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    for (let r = 0; r < 8; r++)
      for (let f = 0; f < 8; f++) {
        const piece = grid[r][f];
        if (piece && piece.toLowerCase() === "k" && (turn === "w") === (piece === "K")) {
          return FILES[f] + (8 - r);
        }
      }
    return null;
  }, [chess, grid]);

  const ranks = orientation === "w" ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];
  const files = orientation === "w" ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];

  function canSelect(square: string): boolean {
    if (!interactive) return false;
    const piece = chess.get(square as never);
    if (!piece) return false;
    if (interactive === "both") return piece.color === chess.turn();
    if (piece.color !== interactive) return false;
    return piece.color === chess.turn() || allowPremove;
  }

  function attemptMove(from: string, to: string) {
    if (premoving) {
      if (!premoveTargets.has(to)) { onIllegal?.(); return false; }
      setPremove({ from, to });
      setSelected(null);
      return true;
    }
    const moves = chess.moves({ square: from as never, verbose: true }).filter((m) => m.to === to);
    if (moves.length === 0) { onIllegal?.(); return false; }
    if (moves.some((m) => m.promotion)) {
      setPromotion({ from, to });
      return true;
    }
    const ok = onMove?.(from, to) ?? false;
    if (!ok) onIllegal?.();
    setSelected(null);
    return ok;
  }

  function handlePointerDown(square: string, e: React.PointerEvent) {
    if (promotion) return;
    if (selected && shownTargets.has(square)) {
      attemptMove(selected, square);
      return;
    }
    if (canSelect(square)) {
      setSelected(square);
      const rect = boardRef.current?.getBoundingClientRect();
      if (rect) setDrag({ from: square, x: e.clientX - rect.left, y: e.clientY - rect.top });
    } else {
      setSelected(null);
      setPremove(null); // clicking elsewhere cancels the premove
    }
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!drag) return;
    const rect = boardRef.current?.getBoundingClientRect();
    if (rect) setDrag({ ...drag, x: e.clientX - rect.left, y: e.clientY - rect.top });
  }

  function handlePointerUp(e: React.PointerEvent) {
    if (!drag) return;
    const rect = boardRef.current?.getBoundingClientRect();
    const from = drag.from;
    setDrag(null);
    if (!rect) return;
    const fx = Math.floor(((e.clientX - rect.left) / rect.width) * 8);
    const ry = Math.floor(((e.clientY - rect.top) / rect.height) * 8);
    if (fx < 0 || fx > 7 || ry < 0 || ry > 7) return;
    const file = orientation === "w" ? fx : 7 - fx;
    const rank = orientation === "w" ? ry : 7 - ry;
    const square = FILES[file] + (8 - rank);
    if (square !== from && shownTargets.has(square)) attemptMove(from, square);
  }

  function squareCenter(square: string): { x: number; y: number } {
    const file = FILES.indexOf(square[0]);
    const rank = 8 - Number(square[1]);
    const fx = orientation === "w" ? file : 7 - file;
    const ry = orientation === "w" ? rank : 7 - rank;
    return { x: (fx + 0.5) * 12.5, y: (ry + 0.5) * 12.5 };
  }

  const dragPiece = drag ? chess.get(drag.from as never) : null;

  // Slide animation: when a move lands, animate the piece from->to.
  const [anim, setAnim] = useState<{ from: string; to: string; type: string; color: "w" | "b"; go: boolean } | null>(null);
  const prevFen = useRef(fen);
  useEffect(() => {
    const changed = prevFen.current !== fen;
    prevFen.current = fen;
    if (!changed || !lastMove || drag) return;
    const dest = chess.get(lastMove.to as never);
    if (!dest) return;
    setAnim({ from: lastMove.from, to: lastMove.to, type: dest.type, color: dest.color, go: false });
    const raf = requestAnimationFrame(() => requestAnimationFrame(() =>
      setAnim((a) => (a ? { ...a, go: true } : a))));
    const done = setTimeout(() => setAnim(null), 240);
    return () => { cancelAnimationFrame(raf); clearTimeout(done); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  return (
    <div
      ref={boardRef}
      className="board"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onContextMenu={(e) => { e.preventDefault(); setPremove(null); setSelected(null); }}
      style={{ touchAction: "none" }}
    >
      {ranks.map((r) =>
        files.map((f) => {
          const square = FILES[f] + (8 - r);
          const piece = grid[r][f];
          const isLight = (r + f) % 2 === 0;
          const isSelected = selected === square;
          const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
          const isCheck = checkSquare === square;
          const isHint = hintSquare === square;
          const target = shownTargets.get(square);
          const isPremove = premove && (premove.from === square || premove.to === square);
          const isDragSource = drag?.from === square;
          return (
            <div
              key={square}
              className="square"
              style={{ background: isLight ? colors.light : colors.dark }}
              onPointerDown={(e) => handlePointerDown(square, e)}
            >
              {isLast && <div className="sq-overlay last" />}
              {isPremove && <div className="sq-overlay premove" />}
              {isSelected && <div className="sq-overlay selected" />}
              {isCheck && <div className="sq-overlay check" />}
              {isHint && <div className="sq-overlay hint" />}
              {f === files[0] && (
                <span className="coord coord-rank" style={{ color: isLight ? colors.dark : colors.light }}>
                  {8 - r}
                </span>
              )}
              {r === ranks[7] && (
                <span className="coord coord-file" style={{ color: isLight ? colors.dark : colors.light }}>
                  {FILES[f]}
                </span>
              )}
              {target !== undefined && !piece && <div className="dot" />}
              {target !== undefined && piece && <div className="capture-ring" />}
              {piece && (
                <Piece type={piece.toLowerCase()} color={piece === piece.toUpperCase() ? "w" : "b"}
                  className="piece" style={{ opacity: isDragSource ? 0.3 : anim && anim.to === square ? 0 : 1 }} />
              )}
            </div>
          );
        })
      )}
      {arrow && (
        <svg className="board-arrow" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            <marker id="arrowhead" markerWidth="4" markerHeight="4" refX="2.4" refY="2" orient="auto">
              <polygon points="0 0, 4 2, 0 4" fill="rgba(20,120,60,0.85)" />
            </marker>
          </defs>
          <line
            x1={squareCenter(arrow.from).x}
            y1={squareCenter(arrow.from).y}
            x2={squareCenter(arrow.to).x}
            y2={squareCenter(arrow.to).y}
            stroke="rgba(20,120,60,0.75)"
            strokeWidth="2.2"
            markerEnd="url(#arrowhead)"
          />
        </svg>
      )}
      {anim && (
        <span className="move-anim" style={{
          left: `${(anim.go ? squareCenter(anim.to).x : squareCenter(anim.from).x) - 6.25}%`,
          top: `${(anim.go ? squareCenter(anim.to).y : squareCenter(anim.from).y) - 6.25}%`,
        }}>
          <Piece type={anim.type} color={anim.color} className="piece" />
        </span>
      )}
      {drag && dragPiece && (
        <span className="drag-ghost" style={{ left: drag.x, top: drag.y }}>
          <Piece type={dragPiece.type} color={dragPiece.color} className="piece" />
        </span>
      )}
      {promotion && (
        <div className="promotion-picker">
          <div className="promotion-box">
            <p>Promote to</p>
            <div className="promotion-row">
              {["q", "r", "b", "n"].map((p) => (
                <button
                  key={p}
                  className="promotion-btn" aria-label={`Promote to ${p}`}
                  onClick={() => {
                    onMove?.(promotion.from, promotion.to, p);
                    setPromotion(null);
                    setSelected(null);
                  }}
                >
                  <Piece type={p} color={chess.turn()} />
                </button>
              ))}
            </div>
            <button className="btn btn-ghost btn-small" onClick={() => setPromotion(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
