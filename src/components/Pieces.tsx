"use client";

/**
 * Detailed inline SVG chess pieces (cburnett-style standard artwork,
 * redrawn as components — no external images).
 * viewBox 0 0 45 45, white = light fill/dark stroke, black = dark fill
 * with light detail lines, soft shading via gradients + drop shadow in CSS.
 */

export type PieceType = "k" | "q" | "r" | "b" | "n" | "p";

const W = "#ffffff";
const B = "#000000";
const S = "#000000";

function Pawn({ white }: { white: boolean }) {
  const fill = white ? W : B;
  return (
    <g stroke={S} strokeWidth={1.5} strokeLinecap="round">
      <path
        fill={fill}
        d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h25c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
      />
      {!white && (
        <g fill="none" stroke="#ececec" strokeWidth={1.1}>
          <path d="M17.5 21.5c1.7 1.1 8.3 1.1 10 0" />
          <path d="M15.5 27.5c2.4 1.6 11.6 1.6 14 0" />
          <path d="M13.5 34.5c3.2 1.9 14.8 1.9 18 0" />
        </g>
      )}
    </g>
  );
}

function Rook({ white }: { white: boolean }) {
  if (white)
    return (
      <g fill={W} fillRule="evenodd" stroke={S} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
        <path strokeLinecap="butt" d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
        <path d="M34 14l-3 3H14l-3-3" />
        <path strokeLinecap="butt" strokeLinejoin="miter" d="M14 17v12.5h17V17" />
        <path d="M14 29.5l-1.5 2.5h20L31 29.5" />
        <path fill="none" strokeLinejoin="miter" d="M12 35.5h21M13 31.5h19M14 29.5h17M14 16.5h17M11 14h23" />
      </g>
    );
  return (
    <g fill={B} fillRule="evenodd" stroke={S} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path strokeLinecap="butt" d="M9 39h27v-3H9v3zM12 35.5l1 2.5h19l1-2.5M13 31.5v-3h19v3M14 29.5v-13h17v13M14 16.5l-3-2.5h23l-3 2.5M11 14V9h4v2h5V9h5v2h5V9h4v5" />
      <path fill="none" stroke="#ececec" strokeWidth={1.1} strokeLinejoin="miter" d="M12 35.5h21M13 31.5h19M14 29.5h17M14 16.5h17M11 14h23" />
    </g>
  );
}

function Knight({ white }: { white: boolean }) {
  const fill = white ? W : B;
  const detail = white ? B : "#ececec";
  return (
    <g fill="none" stroke={S} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path fill={fill} d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
      <path
        fill={fill}
        d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.99-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.99 2.5-3c1 0 1 3 1 3"
      />
      <path
        fill={white ? B : "#ececec"}
        stroke="none"
        d="M24.55 10.4l-.45 1.45.5 1.5s1.45 1 0 2c-1.45 1-.5 2-.5 2s1.19 1.19.5 2c-.67.81-2.5 0-2.5 0s1 1.06.5 2c-.5.94-1.41.5-2 .5-.23-.01-.5 0-.5 0s.94.81.5 2c-.44 1.19-2.5 1-2.5 1s1.06.94.5 2c-.56 1.06-1 1-1 1s.44 1.06.5 2c.06.94-1 2-1 2s.5 1.06.5 2c0 .94-1 2-1 2s.94.94.5 2c-.13.31-.5 1-.5 1l-1.5-1s.94-1.06.5-2c-.44-.94-1.5-1-1.5-1s.94-1.06.5-2c-.44-.94-1.5-1-1.5-1s.94-1.06.5-2c-.44-.94-1.5-1-1.5-1s.94-1.06.5-2c-.44-.94-1.5-1-1.5-1s.94-1.06.5-2c-.44-.94-1.5-1-1.5-1s.94-1.06.5-2c-.44-.94-1.5-1-1.5-1z"
      />
      <circle cx={9.5} cy={25.5} r={0.7} fill={detail} stroke="none" />
      <path d="M15 15.5a.5 1.5 0 1 1-1 0 .5 1.5 0 1 1 1 0z" transform="rotate(30 14.5 15.5)" fill={detail} stroke="none" />
      {!white && <path stroke="#ececec" strokeWidth={1.1} d="M24.55 10.4l-.45 1.45.5 1.5s1.45 1 0 2c-1.45 1-.5 2-.5 2s1.19 1.19.5 2c-.67.81-2.5 0-2.5 0s1 1.06.5 2c-.5.94-1.41.5-2 .5" fill="none" />}
    </g>
  );
}

function Bishop({ white }: { white: boolean }) {
  const fill = white ? W : B;
  const detail = white ? S : "#ececec";
  return (
    <g fill="none" stroke={S} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path
        fill={fill}
        strokeLinecap="butt"
        d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.46 3-2 3-2z"
      />
      <path
        fill={fill}
        strokeLinecap="butt"
        d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-1.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5-1 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"
      />
      <path fill={fill} strokeLinejoin="miter" d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z" />
      <g stroke={detail} strokeLinejoin="miter" strokeWidth={white ? 1.5 : 1.1}>
        <path strokeLinecap="butt" d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" />
      </g>
    </g>
  );
}

function Queen({ white }: { white: boolean }) {
  const fill = white ? W : B;
  const detail = white ? S : "#ececec";
  return (
    <g fill={fill} stroke={S} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM24.5 7.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM41 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM16 8.5a2 2 0 1 1-4 0 2 2 0 1 1 4 0zM33 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0z" />
      <path
        strokeLinecap="butt"
        d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.15-5.2-13.15L20 25l-7.5-11.5L9 26z"
      />
      <path
        strokeLinecap="butt"
        d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 0 3.5-1.5 1-1 2.5-1 2.5-1.5 1.5 0 2.5 0 2.5 6.5 1 16.5 1 24 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-1-2.5-1-2 0-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
      />
      <g fill="none" stroke={detail} strokeWidth={white ? 1.2 : 1.1}>
        <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" />
        {!white && <path d="M9 26c8.5-1.5 21-1.5 27 0M20 25l2.7-12.3L25.5 25M12.5 13.5L20 25M32.5 13.5L25 25" />}
      </g>
    </g>
  );
}

function King({ white }: { white: boolean }) {
  const fill = white ? W : B;
  const detail = white ? S : "#ececec";
  return (
    <g fill="none" stroke={S} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path strokeLinejoin="miter" d="M22.5 11.63V6" />
      <path fill={fill} strokeLinecap="butt" strokeLinejoin="miter" d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
      <path
        fill={fill}
        d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-2.5-7.5-12-10.5-16-4-3 6 6 10.5 6 10.5v7"
      />
      <g stroke={detail} strokeWidth={white ? 1.4 : 1.1}>
        <path d="M20 8h5" />
        <path d="M32 29.5s8.5-4 6.03-9.65c-4-6.5-13.5-3.5-16 4V27v-3.5c-2.5-7.5-12-10.5-16-4C3.5 25.5 12 29.5 12 29.5" />
        <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" />
      </g>
    </g>
  );
}

const ART: Record<PieceType, (p: { white: boolean }) => React.ReactNode> = {
  k: King, q: Queen, r: Rook, b: Bishop, n: Knight, p: Pawn,
};

export default function Piece({
  type,
  color,
  className = "",
  style,
}: {
  type: string;
  color: "w" | "b";
  className?: string;
  style?: React.CSSProperties;
}) {
  const Art = ART[type.toLowerCase() as PieceType] ?? Pawn;
  return (
    <svg
      className={`piece-svg ${className}`}
      style={style}
      viewBox="1 1 43 43"
      role="img"
      aria-label={`${color === "w" ? "White" : "Black"} ${type}`}
    >
      <Art white={color === "w"} />
    </svg>
  );
}
