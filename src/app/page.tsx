"use client";

import { useCallback, useEffect, useState } from "react";
import Board, { THEMES } from "@/components/Board";
import Piece from "@/components/Pieces";
import { Toasts } from "@/components/shared";
import { toast } from "@/lib/toast";
import PlayView from "@/components/PlayView";
import PuzzlesView from "@/components/PuzzlesView";
import LessonsView from "@/components/LessonsView";
import AnalysisView from "@/components/AnalysisView";
import AuthView from "@/components/AuthView";
import LeaderboardView from "@/components/LeaderboardView";
import ProfileView from "@/components/ProfileView";
import OnlineView from "@/components/OnlineView";
import FriendsView from "@/components/FriendsView";
import { usePendingFriendRequests } from "@/lib/friends";
import { AccountProvider, useAccount } from "@/lib/account";
import { dailyPuzzle } from "@/lib/puzzles";
import { Stats, DEFAULT_STATS, loadStats, saveStats } from "@/lib/storage";

type View = "home" | "online" | "play" | "puzzles" | "lessons" | "analysis" | "friends" | "leaderboard" | "profile" | "auth";

const NAV: { id: View; label: string; icon: string; sub?: string; section?: string }[] = [
  { id: "home", label: "Home", icon: "🏠" },
  { id: "online", label: "Play Online", icon: "🌐", sub: "Rated · real people", section: "Play" },
  { id: "play", label: "Play Bots", icon: "🤖", sub: "Unrated · vs computer" },
  { id: "puzzles", label: "Puzzles", icon: "🧩", section: "Learn" },
  { id: "lessons", label: "Lessons", icon: "📚" },
  { id: "analysis", label: "Analysis", icon: "🔬" },
  { id: "friends", label: "Friends", icon: "👥", section: "You" },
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
  const [onlineGameId, setOnlineGameId] = useState<string | null>(null);
  const pendingFriendRequests = usePendingFriendRequests(account.profile?.id ?? null);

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
          <span className="logo-piece"><Piece type="n" color="w" /></span>
          <span>
            Chess<span className="logo-accent">Synth</span>
          </span>
        </div>
        <nav className="nav">
          {NAV.map((item) => (
            <span key={item.id} className="nav-entry">
              {item.section && <span className="nav-section">{item.section}</span>}
              <button
                className={`nav-item ${view === item.id ? "active" : ""}`}
                onClick={() => setView(item.id)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}{item.sub && <small>{item.sub}</small>}</span>
                {item.id === "friends" && pendingFriendRequests > 0 && (
                  <span className="nav-badge" aria-label={`${pendingFriendRequests} pending friend requests`}>
                    {pendingFriendRequests}
                  </span>
                )}
              </button>
            </span>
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
          <div>🏆 Online rating <strong>{stats.rating}</strong></div>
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
                onClick={() => { updateStats((s) => ({ ...s, theme: key, themeChosen: true })); toast(`${t.name} board theme applied`, "info"); }}
              />
            ))}
          </div>
        </div>
      </aside>

      <main className="main view-enter" key={view}>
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
                <div className="play-cards">
                  <button className="play-card play-card-online" onClick={() => setView("online")}>
                    <span className="play-card-icon">🌐</span>
                    <span className="play-card-title">Play Online</span>
                    <span className="play-card-sub">Rated games vs real people · Elo on the line</span>
                    <span className="play-card-cta">Find a game →</span>
                  </button>
                  <button className="play-card play-card-bots" onClick={() => setView("play")}>
                    <span className="play-card-icon">🤖</span>
                    <span className="play-card-title">Play Bots</span>
                    <span className="play-card-sub">Unrated vs computer · 8 levels, 400–2500</span>
                    <span className="play-card-cta">Choose a bot →</span>
                  </button>
                </div>
                <div className="button-row">
                  <button className="btn" onClick={() => setView("puzzles")}>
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


            <section className="dashboard-panel">
              <div className="dash-head"><h2>Your progress</h2><span className="muted small">Keep the streak alive</span></div>
              <div className="dash-grid">
                <div className="dash-card">
                  <div className="ring" style={{ background: `conic-gradient(var(--accent) ${(stats.wins + stats.losses + stats.draws) ? Math.round((stats.wins / Math.max(1, stats.wins + stats.losses + stats.draws)) * 360) : 0}deg, rgba(255,255,255,.08) 0deg)` }}>
                    <span>{(stats.wins + stats.losses + stats.draws) ? Math.round((stats.wins / Math.max(1, stats.wins + stats.losses + stats.draws)) * 100) : 0}%</span>
                  </div>
                  <div><strong>Win rate</strong><p className="muted small">{stats.wins}W · {stats.draws}D · {stats.losses}L</p></div>
                </div>
                <div className="dash-card dash-bars">
                  <strong>Puzzle rating {stats.puzzleRating}</strong>
                  <div className="bar"><span style={{ width: `${Math.min(100, Math.max(4, (stats.puzzleRating - 400) / 21))}%` }} /></div>
                  <p className="muted small">{stats.solvedPuzzles.length} solved · 🔥 {stats.puzzleStreak} streak · best {stats.puzzleBestStreak}</p>
                  <div className="spark" aria-hidden="true">{[35,48,42,60,55,72,66,84].map((h,i)=>(<span key={i} style={{height:`${h}%`}} />))}</div>
                </div>
                <button className="dash-card dash-cta" onClick={() => { setDailyKey((k) => k + 1); setView("puzzles"); }}>
                  <span className="feature-icon">📅</span>
                  <div><strong>Daily puzzle {dailyDone ? "✓ done" : ""}</strong><p className="muted small">“{daily.title}” · {daily.theme} · {daily.rating}</p></div>
                  <span className="dash-arrow">→</span>
                </button>
              </div>
            </section>
            <div className="feature-grid">
              <button className="feature-card" onClick={() => setView("online")}>
                <span className="feature-icon">🌐</span>
                <h3>Play Online</h3>
                <p>Rated Bullet, Blitz and Rapid against real people — matchmaking, challenge links for friends, live clocks and Elo that only moves vs humans.</p>
              </button>
              <button className="feature-card" onClick={() => setView("play")}>
                <span className="feature-icon">🤖</span>
                <h3>Play Bots</h3>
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
          <OnlineView
            theme={stats.theme}
            sound={stats.sound}
            onSignIn={() => setView("auth")}
            initialGameId={onlineGameId}
          />
        )}
        {view === "friends" && (
          <FriendsView
            onSignIn={() => setView("auth")}
            onPlayGame={(gameId) => {
              setOnlineGameId(gameId);
              setView("online");
            }}
          />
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
      <nav className="bottom-nav" aria-label="Primary">
        {NAV.filter((n) => ["home","online","play","puzzles","friends","profile"].includes(n.id)).map((item) => (
          <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => setView(item.id)}>
<span className="bottom-nav-icon">{item.icon}
              {item.id === "friends" && pendingFriendRequests > 0 && (
                <span className="nav-badge nav-badge-dot">{pendingFriendRequests}</span>
              )}
            </span><small>{item.id === "online" ? "Online" : item.id === "play" ? "Bots" : item.id === "profile" ? "Profile" : item.label}</small>
          </button>
        ))}
      </nav>
      <Toasts />
    </div>
  );
}
