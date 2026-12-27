import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChessSynth — Play, Puzzles, Lessons & Analysis",
  description:
    "Play chess against the computer, solve daily puzzles, learn openings and analyse your games with a built-in engine.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
