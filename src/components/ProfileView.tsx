"use client";

import { useEffect, useState } from "react";
import { useAccount } from "@/lib/account";
import type { GameRow } from "@/lib/supabase";
import type { Stats } from "@/lib/storage";

export default function ProfileView({
  stats,
  onSignIn,
}: {
  stats: Stats;
  onSignIn: () => void;
}) {
  const account = useAccount();
  const [games, setGames] = useState<GameRow[]>([]);

  useEffect(() => {
    if (!account.profile) return;
    let cancelled = false;
    account.fetchRecentGames().then((data) => {
      if (!cancelled) setGames(data);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account.profile?.id, account.profile?.wins, account.profile?.losses, account.profile?.draws]);

  if (!account.configured || !account.profile) {
    return (
      <div className="panel-card">
        <h2>👤 My Profile</h2>
        <p>
          You're playing as a <strong>guest</strong> — online rating {stats.rating}, puzzle rating{" "}
          {stats.puzzleRating}, saved in this browser only. Bot games are unrated and
          don't change your rating.
        </p>
        {account.configured ? (
          <button className="btn btn-primary" onClick={onSignIn}>
            Sign in / create account
          </button>
        ) : (
          <p className="muted small">
            Accounts aren't switched on yet (Supabase env vars missing), so guest mode it is.
          </p>
        )}
      </div>
    );
  }

  const p = account.profile;
  const total = p.wins + p.losses + p.draws;
  const resultLabel = (g: GameRow) =>
    g.result === "win" ? "✅ Win" : g.result === "loss" ? "❌ Loss" : "🤝 Draw";

  return (
    <div className="panel-card">
      <h2>👤 {p.username}</h2>
      <p className="muted small">
        Member since {new Date(p.created_at).toLocaleDateString()}
        {account.mergedGuestStats ? " · guest stats merged into this account ✓" : ""}
      </p>
      <div className="stat-cards">
        <div className="stat-card">
          <strong>{p.rating}</strong>
          <span>Online rating</span>
          <small>
            {p.wins}W · {p.losses}L · {p.draws}D ({total} games) · bot games unrated
          </small>
        </div>
        <div className="stat-card">
          <strong>{p.puzzle_rating}</strong>
          <span>Puzzle rating</span>
          <small>{p.puzzles_solved} puzzles solved</small>
        </div>
        <div className="stat-card">
          <strong>{total ? Math.round((p.wins / total) * 100) : 0}%</strong>
          <span>Win rate</span>
          <small>vs computer</small>
        </div>
      </div>

      <h3>Recent games</h3>
      {games.length === 0 ? (
        <div className="empty-state"><span className="empty-icon">♟️</span><p>No saved games yet — play the computer or go online and your results land here.</p></div>
      ) : (
        <table className="leaderboard-table">
          <thead>
            <tr>
              <th>Result</th>
              <th>Opponent</th>
              <th>Colour</th>
              <th>Time</th>
              <th>Rating change</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {games.map((g) => (
              <tr key={g.id}>
                <td>{resultLabel(g)}</td>
                <td>
                  {g.opponent} ({g.opponent_rating})
                </td>
                <td>{g.color === "w" ? "⚪ White" : "⚫ Black"}</td>
                <td>{g.time_control}</td>
                <td>
                  {g.opponent.startsWith("Computer")
                    ? "— (bot, unrated)"
                    : `${g.rating_change >= 0 ? "+" : ""}${g.rating_change}`}
                </td>
                <td>{new Date(g.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="button-row">
        <button className="btn" onClick={() => void account.signOut()}>
          Sign out
        </button>
      </div>
    </div>
  );
}
