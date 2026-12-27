"use client";

import { useCallback, useEffect, useState } from "react";
import Board, { THEMES } from "@/components/Board";
import PlayView from "@/components/PlayView";
import PuzzlesView from "@/components/PuzzlesView";
import LessonsView from "@/components/LessonsView";
import AnalysisView from "@/components/AnalysisView";
import AuthView from "@/components/AuthView";
import LeaderboardView from "@/components/LeaderboardView";
import ProfileView from "@/components/ProfileView";
import OnlineView from "@/components/OnlineView";
import { AccountProvider, useAccount } from "@/lib/account";
import { dailyPuzzle } from "@/lib/puzzles";
import { Stats, DEFAULT_STATS, loadStats, saveStats } from "@/lib/storage";

type View = "home" | "online" | "play" | "puzzles" | "lessons" | "analysis" | "leaderboard" | "profile" | "auth";

const NAV: { id: View; label: string; icon: string }[] = [
  { id: "home", label: "Home", icon: "🏠" },
  { id: "online", label: "Play Online", icon: "🌐" },
  { id: "play", label: "Play", icon: "♟️" },
  { id: "puzzles", label: "Puzzles", icon: "🧩" },
  { id: "lessons", label: "Lessons", icon: "📚" },
  { id: "analysis", label: "Analysis", icon: "🔬" },
  { id: "leaderboard", label: "Leaderboard", icon: "🏆" },
  { id: "profile", label: "My Profile", icon: "👤" },
];

export default function Home() {
  return (
    <AccountProvider>
      <ChessSynthApp />
    </AccountProvider>
  );
}

function ChessSynthApp() {
  const account = useAccount();
  const [view, setView] = useState<View>("home");
  const [stats, setStats] = useState<Stats>(DEFAULT_STATS);
  const [dailyKey, setDailyKey] = useState(0);

  useEffect(() => {
    setStats(loadStats());
    if (new URLSearchParams(window.location.search).get("challenge")) setView("online");
  }, []);

  // Signed in: the DB profile is the source of truth for rating/record.
  // Mirror it into local stats (puzzle Elo starts from it; online rating
  // is display-only here since bot games are unrated), and guest mode
  // keeps working offline afterwards.
  const profile = account.profile;
  useEffect(() => {
    if (!profile) return;
    setStats((prev) => {
      const next = {
        ...prev,
        rating: profile.rating,
        puzzleRating: profile.puzzle_rating,
        wins: profile.wins,
        losses: profile.losses,
        draws: profile.draws,
      };
      saveStats(next);
      return next;
    });
  }, [profile]);

  const updateStats = useCallback((fn: (s: Stats) => Stats) => {
    setStats((prev) => {
      const next = fn(prev);
      saveStats(next);
      return next;
    });
  }, []);

  const daily = dailyPuzzle();
  const dailyDone = stats.dailySolvedDate === new Date().toDateString();

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo" onClick={() => setView("home")}>
          <span className="logo-piece">♞</span>
          <span>
            Chess<span className="logo-accent">Synth</span>
          </span>
        </div>
        <nav className="nav">
          {NAV.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${view === item.id ? "active" : ""}`}
              onClick={() => setView(item.id)}
            >
              <span className="nav-icon">{item.icon}</span> {item.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-account">
          {account.profile ? (
            <button className="account-chip" onClick={() => setView("profile")}>
              👤 {account.profile.username} · <strong>{account.profile.rating}</strong>
            </button>
          ) : (
            <button className="btn btn-primary account-signin" onClick={() => setView("auth")}>
              {account.loading ? "Loading…" : "Sign in"}
            </button>
          )}
        </div>
        <div className="sidebar-stats">
          <div>♟️ Online rating <strong>{stats.rating}</strong></div>
          <div>🧩 Puzzles <strong>{stats.puzzleRating}</strong> 🔥{stats.puzzleStreak}</div>
        </div>
        <div className="sidebar-settings">
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={stats.sound}
              onChange={(e) => updateStats((s) => ({ ...s, sound: e.target.checked }))}
            />
            Sound
          </label>
          <label className="field-label">Board theme</label>
          <div className="theme-row">
            {Object.entries(THEMES).map(([key, t]) => (
              <button
                key={key}
                title={t.name}
                className={`theme-swatch ${stats.theme === key ? "active" : ""}`}
                style={{
                  background: `linear-gradient(135deg, ${t.light} 50%, ${t.dark} 50%)`,
                }}
                onClick={() => updateStats((s) => ({ ...s, theme: key }))}
              />
            ))}
          </div>
        </div>
      </aside>

      <main className="main">
        {view === "home" && (
          <div className="home">
            <div className="hero">
              <div className="hero-text">
                <h1>
                  Play chess.
                  <br />
                  Get <span className="logo-accent">better</span> every day.
                </h1>
                <p>
                  Battle the computer at 8 difficulty levels, sharpen your tactics with
                  puzzles, learn classic openings, and analyse every game with the
                  built-in engine.
                </p>
                <div className="button-row">
                  <button className="btn btn-primary btn-big" onClick={() => setView("online")}>
                    🌐 Play Online
                  </button>
                  <button className="btn btn-big" onClick={() => setView("play")}>
                    ♟️ Play vs Computer
                  </button>
                  <button className="btn btn-big" onClick={() => setView("puzzles")}>
                    🧩 Solve Puzzles
                  </button>
                </div>
                <div className="stat-cards">
                  <div className="stat-card">
                    <strong>{stats.rating}</strong>
                    <span>Online rating</span>
                    <small>{stats.wins}W · {stats.losses}L · {stats.draws}D vs computer · bot games unrated</small>
                  </div>
                  <div className="stat-card">
                    <strong>{stats.puzzleRating}</strong>
                    <span>Puzzle rating</span>
                    <small>🔥 {stats.puzzleStreak} streak · best {stats.puzzleBestStreak}</small>
                  </div>
                  <div className="stat-card">
                    <strong>{stats.solvedPuzzles.length}</strong>
                    <span>Puzzles solved</span>
                    <small>{dailyDone ? "Daily done ✓" : "Daily waiting…"}</small>
                  </div>
                </div>
              </div>
              <div className="hero-board">
                <Board
                  fen="r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1"
                  orientation="w"
                  interactive={null}
                  theme={stats.theme}
                />
              </div>
            </div>

            <div className="feature-grid">
              <button className="feature-card" onClick={() => setView("online")}>
                <span className="feature-icon">🌐</span>
                <h3>Play Online</h3>
                <p>Rated Bullet, Blitz and Rapid against real people — matchmaking, challenge links for friends, live clocks and Elo that only moves vs humans.</p>
              </button>
              <button className="feature-card" onClick={() => setView("play")}>
                <span className="feature-icon">🤖</span>
                <h3>Play the Computer</h3>
                <p>8 levels from Beginner (400) to Grandmaster (2500). Bullet, Blitz, Rapid or unlimited — with clocks, resign, draw offers and rematches.</p>
              </button>
              <button
                className="feature-card"
                onClick={() => {
                  setDailyKey((k) => k + 1);
                  setView("puzzles");
                }}
              >
                <span className="feature-icon">📅</span>
                <h3>Daily Puzzle {dailyDone ? "✓" : ""}</h3>
                <p>
                  Today: “{daily.title}” ({daily.theme}, rated {daily.rating}).
                  {dailyDone ? " Solved — nice work!" : " Can you find the winning move?"}
                </p>
              </button>
              <button className="feature-card" onClick={() => setView("lessons")}>
                <span className="feature-icon">📚</span>
                <h3>Opening Lessons</h3>
                <p>Step through 12 classic openings move by move — Italian, Sicilian, London, King's Indian and more — with the key ideas explained.</p>
              </button>
              <button className="feature-card" onClick={() => setView("analysis")}>
                <span className="feature-icon">🔬</span>
                <h3>Analysis Board</h3>
                <p>Free-play both sides with a live evaluation bar and best-move arrow from the ChessSynth engine. Load any position by FEN.</p>
              </button>
            </div>
          </div>
        )}

        {view === "online" && (
          <OnlineView theme={stats.theme} sound={stats.sound} onSignIn={() => setView("auth")} />
        )}
        {view === "play" && (
          <PlayView stats={stats} updateStats={updateStats} theme={stats.theme} onGameEnd={(input) => void account.recordGame(input)} />
        )}
        {view === "puzzles" && (
          <PuzzlesView
            key={dailyKey}
            stats={stats}
            updateStats={updateStats}
            theme={stats.theme}
            initialDaily={dailyKey > 0}
            onPuzzleResult={(solved, rating, first) => void account.recordPuzzle(solved, rating, first)}
          />
        )}
        {view === "lessons" && <LessonsView theme={stats.theme} sound={stats.sound} />}
        {view === "analysis" && <AnalysisView theme={stats.theme} sound={stats.sound} />}
        {view === "leaderboard" && <LeaderboardView onSignIn={() => setView("auth")} />}
        {view === "profile" && <ProfileView stats={stats} onSignIn={() => setView("auth")} />}
        {view === "auth" && <AuthView onDone={() => setView("profile")} />}

        <footer className="footer">
          ChessSynth — original chess platform. Engine, puzzles and lessons built in.
          {account.profile ? `Signed in as ${account.profile.username} — games saved to your account; rating comes from online games.` : "Guest mode: stats are stored locally in your browser. Sign in to save them to an account."}
        </footer>
      </main>
    </div>
  );
}
