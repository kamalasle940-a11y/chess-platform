"use client";
import { Skeleton } from "./shared";

import { useEffect, useState } from "react";
import { useAccount } from "@/lib/account";
import type { Profile } from "@/lib/supabase";

export default function LeaderboardView({ onSignIn }: { onSignIn: () => void }) {
  const account = useAccount();
  const [kind, setKind] = useState<"rating" | "puzzle">("rating");
  const [rows, setRows] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!account.configured) return;
    let cancelled = false;
    setLoading(true);
    account.fetchLeaderboard(kind).then((data) => {
      if (!cancelled) {
        setRows(data);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, account.configured]);

  if (!account.configured) {
    return (
      <div className="panel-card">
        <h2>🏆 Leaderboard</h2>
        <p>
          The leaderboard needs accounts, which aren't switched on yet. You're playing as a
          guest — your stats are saved in this browser. Game rating comes from online
          games; bot games are unrated.
        </p>
      </div>
    );
  }

  const medal = (i: number) => (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`);

  return (
    <div className="panel-card">
      <h2>🏆 Leaderboard</h2>
      <p className="muted small">Game rating is earned in online games — bot games don't affect it.</p>
      <div className="chip-row">
        <button
          className={`chip ${kind === "rating" ? "active" : ""}`}
          onClick={() => setKind("rating")}
        >
          ♟️ Online rating
        </button>
        <button
          className={`chip ${kind === "puzzle" ? "active" : ""}`}
          onClick={() => setKind("puzzle")}
        >
          🧩 Puzzle rating
        </button>
      </div>
      {loading ? (
        <Skeleton rows={6} />
      ) : rows.length === 0 ? (
        <div className="empty-state"><span className="empty-icon">🏆</span><p>No players yet — be the first on the board!</p></div>
      ) : (
        <table className="leaderboard-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Player</th>
              <th>{kind === "rating" ? "Online rating" : "Puzzle rating"}</th>
              <th>{kind === "rating" ? "W / L / D" : "Solved"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={p.id} className={account.profile?.id === p.id ? "me" : ""}>
                <td>{medal(i)}</td>
                <td>
                  {p.username}
                  {account.profile?.id === p.id ? " (you)" : ""}
                </td>
                <td>
                  <strong>{kind === "rating" ? p.rating : p.puzzle_rating}</strong>
                </td>
                <td>
                  {kind === "rating"
                    ? `${p.wins} / ${p.losses} / ${p.draws}`
                    : p.puzzles_solved}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!account.user && (
        <p className="muted">
          Playing as a guest.{" "}
          <button className="link-button" onClick={onSignIn}>
            Sign in
          </button>{" "}
          to appear on the leaderboard.
        </p>
      )}
    </div>
  );
}
