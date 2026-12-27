"use client";

import { useCallback, useEffect, useState } from "react";
import Board, { THEMES } from "@/components/Board";
import PlayView from "@/components/PlayView";
import PuzzlesView from "@/components/PuzzlesView";
import LessonsView from "@/components/LessonsView";
import AnalysisView from "@/components/AnalysisView";
import { dailyPuzzle } from "@/lib/puzzles";
import { Stats, DEFAULT_STATS, loadStats, saveStats } from "@/lib/storage";

type View = "home" | "play" | "puzzles" | "lessons" | "analysis";

const NAV: { id: View; label: string; icon: string }[] = [
  { id: "home", label: "Home", icon: "🏠" },
  { id: "play", label: "Play", icon: "♟️" },
  { id: "puzzles", label: "Puzzles", icon: "🧩" },
  { id: "lessons", label: "Lessons", icon: "📚" },
  { id: "analysis", label: "Analysis", icon: "🔬" },
];

export default function Home() {
  const [view, setView] = useState<View>("home");
  const [stats, setStats] = useState<Stats>(DEFAULT_STATS);
  const [dailyKey, setDailyKey] = useState(0);

  useEffect(() => {
    setStats(loadStats());
  }, []);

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
        <div className="sidebar-stats">
          <div>♟️ Rating <strong>{stats.rating}</strong></div>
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
                  <button className="btn btn-primary btn-big" onClick={() => setView("play")}>
                    ♟️ Play vs Computer
                  </button>
                  <button className="btn btn-big" onClick={() => setView("puzzles")}>
                    🧩 Solve Puzzles
                  </button>
                </div>
                <div className="stat-cards">
                  <div className="stat-card">
                    <strong>{stats.rating}</strong>
                    <span>Game rating</span>
                    <small>{stats.wins}W · {stats.losses}L · {stats.draws}D</small>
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

        {view === "play" && <PlayView stats={stats} updateStats={updateStats} theme={stats.theme} />}
        {view === "puzzles" && (
          <PuzzlesView
            key={dailyKey}
            stats={stats}
            updateStats={updateStats}
            theme={stats.theme}
            initialDaily={dailyKey > 0}
          />
        )}
        {view === "lessons" && <LessonsView theme={stats.theme} sound={stats.sound} />}
        {view === "analysis" && <AnalysisView theme={stats.theme} sound={stats.sound} />}

        <footer className="footer">
          ChessSynth — original chess platform. Engine, puzzles and lessons built in.
          Your stats are stored locally in your browser.
        </footer>
      </main>
    </div>
  );
}
