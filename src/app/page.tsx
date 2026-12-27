"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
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
import { OPENINGS } from "@/lib/openings";
import type { GameRow, Profile } from "@/lib/supabase";
import { Stats, DEFAULT_STATS, loadStats, saveStats } from "@/lib/storage";

type View = "home" | "online" | "play" | "puzzles" | "lessons" | "analysis" | "friends" | "leaderboard" | "profile" | "auth";

const NAV: { id: View; label: string; icon: string; sub?: string }[] = [
  { id: "online", label: "Play", icon: "♟️", sub: "Online · rated" },
  { id: "play", label: "Play Bots", icon: "🤖", sub: "Unrated" },
  { id: "puzzles", label: "Puzzles", icon: "🧩" },
  { id: "lessons", label: "Learn", icon: "🎓", sub: "Lessons" },
  { id: "friends", label: "Friends", icon: "👥" },
  { id: "leaderboard", label: "Leaderboard", icon: "🏆" },
  { id: "analysis", label: "Analysis", icon: "🔬" },
];

const HOME_TCS = [1, 3, 5, 10];
const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

interface LastGame {
  opponent: string;
  opponentRating?: number;
  result: "win" | "loss" | "draw";
  color: "w" | "b";
  movesPgn: string;
}

function fenFromPgn(pgn: string): string {
  try {
    const chess = new Chess();
    chess.loadPgn(pgn);
    return chess.fen();
  } catch {
    return START_FEN;
  }
}

/** Small non-interactive board preview for dashboard cards. */
function MiniBoard({ fen, orientation = "w", theme }: { fen: string; orientation?: "w" | "b"; theme: string }) {
  return (
    <div className="mini-board" aria-hidden="true">
      <Board fen={fen} orientation={orientation} interactive={null} theme={theme} />
    </div>
  );
}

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
  const [homeTc, setHomeTc] = useState(5);
  const [onlineTc, setOnlineTc] = useState(5);
  const [onlineAutoFind, setOnlineAutoFind] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [lastGame, setLastGame] = useState<LastGame | null>(null);
  const [analysisFen, setAnalysisFen] = useState<string | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [leaders, setLeaders] = useState<Profile[]>([]);
  const pendingFriendRequests = usePendingFriendRequests(account.profile?.id ?? null);

  useEffect(() => {
    setStats(loadStats());
    try {
      const savedTc = Number(window.localStorage.getItem("chesssynth-online-tc"));
      if (HOME_TCS.includes(savedTc)) { setHomeTc(savedTc); setOnlineTc(savedTc); }
      const raw = window.localStorage.getItem("chesssynth-last-game");
      if (raw) setLastGame(JSON.parse(raw) as LastGame);
    } catch { /* ignore */ }
    if (new URLSearchParams(window.location.search).get("challenge")) setView("online");
  }, []);

  // Leaving Play Online clears the one-shot auto-matchmaking flag, so
  // coming back later lands in the lobby instead of searching again.
  useEffect(() => {
    if (view !== "online") setOnlineAutoFind(false);
  }, [view]);

  // Signed in: the DB profile is the source of truth for rating/record.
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

  // Dashboard data: leaderboard preview + most recent saved game.
  const { fetchLeaderboard, fetchRecentGames } = account;
  useEffect(() => {
    let cancelled = false;
    fetchLeaderboard("rating").then((rows) => { if (!cancelled) setLeaders(rows); });
    if (profile) {
      fetchRecentGames().then((rows: GameRow[]) => {
        if (cancelled || rows.length === 0) return;
        const g = rows[0];
        setLastGame((prev) => prev ?? {
          opponent: g.opponent,
          opponentRating: g.opponent_rating,
          result: g.result,
          color: g.color,
          movesPgn: g.moves_pgn,
        });
      });
    }
    return () => { cancelled = true; };
  }, [fetchLeaderboard, fetchRecentGames, profile]);

  const updateStats = useCallback((fn: (s: Stats) => Stats) => {
    setStats((prev) => {
      const next = fn(prev);
      saveStats(next);
      return next;
    });
  }, []);

  const daily = dailyPuzzle();
  const dailyDone = stats.dailySolvedDate === new Date().toDateString();
  const streak = stats.puzzleStreak;
  const username = profile?.username ?? "Guest player";
  const displayRating = profile?.rating ?? stats.rating;
  const totalGames = stats.wins + stats.losses + stats.draws;
  const winRate = totalGames ? Math.round((stats.wins / totalGames) * 100) : 0;

  // "Next lesson" rotates through openings as puzzles get solved / days pass.
  const nextLesson = useMemo(() => {
    const day = Math.floor(Date.now() / 86400000);
    return OPENINGS[(day + stats.solvedPuzzles.length) % OPENINGS.length];
  }, [stats.solvedPuzzles.length]);
  const lessonFen = useMemo(() => {
    const chess = new Chess();
    for (const san of nextLesson.moves.slice(0, 6)) {
      try { chess.move(san); } catch { break; }
    }
    return chess.fen();
  }, [nextLesson]);

  const reviewFen = lastGame ? fenFromPgn(lastGame.movesPgn) : START_FEN;
  const recommended = profile
    ? leaders
        .filter((p) => p.id !== profile.id)
        .sort((a, b) => Math.abs(a.rating - profile.rating) - Math.abs(b.rating - profile.rating))
        .slice(0, 4)
    : [];

  function startOnlineGame() {
    try { window.localStorage.setItem("chesssynth-online-tc", String(homeTc)); } catch { /* ignore */ }
    setOnlineTc(homeTc);
    setOnlineGameId(null);
    setOnlineAutoFind(true);
    setView("online");
  }

  function go(next: View) {
    setMoreOpen(false);
    setView(next);
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo" onClick={() => go("home")} role="button" aria-label="ChessSynth home">
          <span className="logo-piece"><Piece type="n" color="w" /></span>
          <span>Chess<span className="logo-accent">Synth</span></span>
        </div>
        <nav className="nav" aria-label="Main">
          {NAV.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${view === item.id ? "active" : ""}`}
              onClick={() => go(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-label">{item.label}{item.sub && <small>{item.sub}</small>}</span>
              {item.id === "friends" && pendingFriendRequests > 0 && (
                <span className="nav-badge" aria-label={`${pendingFriendRequests} pending friend requests`}>
                  {pendingFriendRequests}
                </span>
              )}
            </button>
          ))}
          <button
            className={`nav-item ${moreOpen ? "active" : ""}`}
            onClick={() => setMoreOpen((o) => !o)}
            aria-expanded={moreOpen}
          >
            <span className="nav-icon">☰</span>
            <span className="nav-label">More</span>
            <span className="nav-chevron">{moreOpen ? "▴" : "▾"}</span>
          </button>
          {moreOpen && (
            <div className="sidebar-more">
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={stats.sound}
                  onChange={(e) => updateStats((s) => ({ ...s, sound: e.target.checked }))}
                />
                Sound
              </label>
              <span className="field-label">Board theme</span>
              <div className="theme-row">
                {Object.entries(THEMES).map(([key, t]) => (
                  <button
                    key={key}
                    title={t.name}
                    aria-label={`${t.name} board theme`}
                    className={`theme-swatch ${stats.theme === key ? "active" : ""}`}
                    style={{ background: `linear-gradient(135deg, ${t.light} 50%, ${t.dark} 50%)` }}
                    onClick={() => { updateStats((s) => ({ ...s, theme: key, themeChosen: true })); toast(`${t.name} board theme applied`, "info"); }}
                  />
                ))}
              </div>
            </div>
          )}
        </nav>

        <div className="sidebar-bottom">
          <form
            className="sidebar-search"
            onSubmit={(e) => { e.preventDefault(); go("friends"); }}
          >
            <span aria-hidden="true">🔍</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search players"
              aria-label="Search players"
            />
          </form>
          {profile ? (
            <button className="sidebar-profile" onClick={() => go("profile")}>
              <span className="dash-avatar dash-avatar-sm">{profile.username.slice(0, 1).toUpperCase()}</span>
              <span className="sidebar-profile-text">
                <strong>{profile.username}</strong>
                <small>{profile.rating} · Online</small>
              </span>
            </button>
          ) : (
            <button className="btn btn-primary account-signin" onClick={() => go("auth")}>
              {account.loading ? "Loading…" : "Sign in"}
            </button>
          )}
        </div>
      </aside>

      <main className="main view-enter" key={view}>
        {view === "home" && (
          <div className="home dashboard">
            <header className="dash-topbar">
              <button className="dash-user" onClick={() => go(profile ? "profile" : "auth")}>
                <span className="dash-avatar">{username.slice(0, 1).toUpperCase()}</span>
                <span className="dash-user-text">
                  <strong>{username}</strong>
                  <small>♟️ {displayRating} online rating{profile ? "" : " · guest"}</small>
                </span>
              </button>
              <button
                className="dash-streak"
                onClick={() => { setDailyKey((k) => k + 1); go("puzzles"); }}
                title="Daily puzzle streak"
              >
                🔥 {streak > 0 ? `${streak} Day Streak` : "Start your streak"}
              </button>
            </header>

            <section className="dash-grid-main">
              <div className="dash-play-panel">
                <h2>Play Online</h2>
                <div className="dash-tc-row" role="group" aria-label="Time control">
                  {HOME_TCS.map((minutes) => (
                    <button
                      key={minutes}
                      className={`dash-tc-chip ${homeTc === minutes ? "active" : ""}`}
                      onClick={() => setHomeTc(minutes)}
                      aria-pressed={homeTc === minutes}
                    >
                      {minutes} min
                    </button>
                  ))}
                </div>
                <button className="btn btn-primary dash-start" onClick={startOnlineGame}>
                  Start Game
                </button>
                <div className="dash-play-stack">
                  <button className="dash-stack-btn" onClick={() => { setOnlineTc(homeTc); setOnlineAutoFind(false); go("online"); }}>
                    <span>🌐</span> Play Online
                  </button>
                  <button className="dash-stack-btn" onClick={() => go("play")}>
                    <span>🤖</span> Play Bots
                  </button>
                  <button className="dash-stack-btn" onClick={() => go("friends")}>
                    <span>🤝</span> Play a Friend
                    {pendingFriendRequests > 0 && <span className="nav-badge">{pendingFriendRequests}</span>}
                  </button>
                  <button className="dash-stack-btn" onClick={() => { setAnalysisFen(null); go("analysis"); }}>
                    <span>🔬</span> Analysis
                  </button>
                </div>
              </div>

              <article className="dash-board-card">
                <MiniBoard
                  fen={daily.fen}
                  orientation={daily.fen.split(" ")[1] === "b" ? "b" : "w"}
                  theme={stats.theme}
                />
                <div className="dash-card-meta">
                  <span className="dash-card-icon">🧩</span>
                  <div>
                    <strong>{stats.puzzleRating}</strong>
                    <span className="dash-flame"> 🔥 {streak}</span>
                    <small>Daily puzzle · “{daily.title}”{dailyDone ? " · done ✓" : ""}</small>
                  </div>
                </div>
                <div className="bar"><span style={{ width: `${Math.min(100, Math.max(4, (stats.puzzleRating - 400) / 21))}%` }} /></div>
                <button className="btn dash-card-btn" onClick={() => { setDailyKey((k) => k + 1); go("puzzles"); }}>
                  Solve Puzzles
                </button>
              </article>

              <article className="dash-board-card">
                <MiniBoard fen={lessonFen} orientation={nextLesson.forColor === "Black" ? "b" : "w"} theme={stats.theme} />
                <div className="dash-card-meta">
                  <span className="dash-card-icon">🎓</span>
                  <div>
                    <strong>{nextLesson.name}</strong>
                    <small>{nextLesson.eco} · Opening lesson for {nextLesson.forColor}</small>
                  </div>
                </div>
                <button className="btn dash-card-btn" onClick={() => { setLessonId(nextLesson.id); go("lessons"); }}>
                  Next Lesson
                </button>
              </article>

              <article className="dash-board-card">
                <MiniBoard fen={reviewFen} orientation={lastGame?.color ?? "w"} theme={stats.theme} />
                <div className="dash-card-meta">
                  <span className="dash-card-icon">📋</span>
                  <div>
                    <strong>{lastGame ? `vs ${lastGame.opponent}` : "No games yet"}</strong>
                    <small>
                      {lastGame
                        ? `${lastGame.result === "win" ? "You won" : lastGame.result === "loss" ? "You lost" : "Draw"}${lastGame.opponentRating ? ` · opponent ${lastGame.opponentRating}` : ""}`
                        : "Play a game, then review it here"}
                    </small>
                  </div>
                </div>
                <button
                  className="btn dash-card-btn"
                  onClick={() => { setAnalysisFen(lastGame ? reviewFen : null); go("analysis"); }}
                >
                  Review Game
                </button>
              </article>
            </section>

            <section className="dash-stats-row" aria-label="Your stats">
              <div className="stat-card">
                <strong>{displayRating}</strong>
                <span>Online rating</span>
                <small>Elo moves vs real people only</small>
              </div>
              <div className="stat-card">
                <strong>{stats.puzzleRating}</strong>
                <span>Puzzle rating</span>
                <small>{stats.solvedPuzzles.length} solved · best streak {stats.puzzleBestStreak}</small>
              </div>
              <div className="stat-card">
                <strong>{winRate}%</strong>
                <span>Win rate</span>
                <small>{stats.wins}W · {stats.draws}D · {stats.losses}L</small>
              </div>
              <div className="stat-card">
                <strong>{totalGames}</strong>
                <span>Games played</span>
                <small>{dailyDone ? "Daily puzzle done ✓" : "Daily puzzle waiting…"}</small>
              </div>
            </section>

            <section className="dash-lower-grid">
              <div className="dash-panel">
                <div className="dash-head">
                  <h3>🏆 Leaderboard</h3>
                  <button className="link-button" onClick={() => go("leaderboard")}>View all</button>
                </div>
                {leaders.length === 0 ? (
                  <p className="muted small">
                    {account.configured
                      ? "No rated players yet — be the first on the board."
                      : "Sign in to see the leaderboard."}
                  </p>
                ) : (
                  <ol className="dash-leaders">
                    {leaders.slice(0, 5).map((p, i) => (
                      <li key={p.id} className={profile?.id === p.id ? "me" : ""}>
                        <span className="dash-rank">{["🥇", "🥈", "🥉"][i] ?? i + 1}</span>
                        <span className="dash-leader-name">{p.username}{profile?.id === p.id ? " (you)" : ""}</span>
                        <strong>{p.rating}</strong>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div className="dash-panel">
                <div className="dash-head"><h3>⚔️ Recommended opponents</h3></div>
                {profile ? (
                  recommended.length ? (
                    <ul className="dash-opponents">
                      {recommended.map((p) => (
                        <li key={p.id}>
                          <span className="dash-avatar dash-avatar-sm">{p.username.slice(0, 1).toUpperCase()}</span>
                          <span className="dash-leader-name">{p.username}<small> · {p.rating} · similar skill</small></span>
                          <button className="btn btn-small" onClick={() => go("friends")}>Challenge</button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted small">No other rated players yet. Invite a friend to play!</p>
                  )
                ) : (
                  <>
                    <p className="muted small">Sign in to get matched with players near your rating and earn Elo.</p>
                    <button className="btn btn-primary" onClick={() => go("auth")}>Sign in free</button>
                  </>
                )}
              </div>
            </section>
          </div>
        )}

        {view === "online" && (
          <OnlineView
            theme={stats.theme}
            sound={stats.sound}
            onSignIn={() => setView("auth")}
            initialGameId={onlineGameId}
            initialTc={onlineTc}
            autoFind={onlineAutoFind}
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
          <PlayView
            stats={stats}
            updateStats={updateStats}
            theme={stats.theme}
            onGameEnd={(input) => {
              const last: LastGame = {
                opponent: input.opponent,
                opponentRating: input.opponentRating,
                result: input.result,
                color: input.color,
                movesPgn: input.movesPgn,
              };
              setLastGame(last);
              try { window.localStorage.setItem("chesssynth-last-game", JSON.stringify(last)); } catch { /* ignore */ }
              void account.recordGame(input);
            }}
          />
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
        {view === "lessons" && <LessonsView theme={stats.theme} sound={stats.sound} initialOpeningId={lessonId} />}
        {view === "analysis" && <AnalysisView theme={stats.theme} sound={stats.sound} initialFen={analysisFen} />}
        {view === "leaderboard" && <LeaderboardView onSignIn={() => setView("auth")} />}
        {view === "profile" && <ProfileView stats={stats} onSignIn={() => setView("auth")} />}
        {view === "auth" && <AuthView onDone={() => setView("profile")} />}

        <footer className="footer">
          ChessSynth — original chess platform. Engine, puzzles and lessons built in.
          {profile ? ` Signed in as ${profile.username} — games saved to your account; rating comes from online games.` : " Guest mode: stats are stored locally in your browser. Sign in to save them to an account."}
        </footer>
      </main>
      <nav className="bottom-nav" aria-label="Primary">
        {([
          { id: "home" as View, icon: "🏠", label: "Home" },
          { id: "online" as View, icon: "♟️", label: "Online" },
          { id: "play" as View, icon: "🤖", label: "Bots" },
          { id: "puzzles" as View, icon: "🧩", label: "Puzzles" },
          { id: "friends" as View, icon: "👥", label: "Friends" },
          { id: "profile" as View, icon: "👤", label: "Profile" },
        ]).map((item) => (
          <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => go(item.id)}>
            <span className="bottom-nav-icon">{item.icon}
              {item.id === "friends" && pendingFriendRequests > 0 && (
                <span className="nav-badge nav-badge-dot">{pendingFriendRequests}</span>
              )}
            </span><small>{item.label}</small>
          </button>
        ))}
      </nav>
      <Toasts />
    </div>
  );
}
