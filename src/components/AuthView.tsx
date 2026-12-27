"use client";

import { useState } from "react";
import { useAccount } from "@/lib/account";

export default function AuthView({ onDone }: { onDone: () => void }) {
  const account = useAccount();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (!account.configured) {
    return (
      <div className="panel-card">
        <h2>👤 Accounts</h2>
        <p>
          Accounts aren't switched on yet — ChessSynth is running in guest mode and your
          puzzles and stats are saved in this browser. Bot games are unrated.
        </p>
        <p className="muted small">
          To enable accounts, run <code>supabase/schema.sql</code> in a Supabase project and
          set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
        </p>
      </div>
    );
  }

  if (account.user && account.profile) {
    return (
      <div className="panel-card">
        <h2>👤 {account.profile.username}</h2>
        <p>
          Online rating <strong>{account.profile.rating}</strong> · Puzzle rating{" "}
          <strong>{account.profile.puzzle_rating}</strong>
        </p>
        <button
          className="btn"
          onClick={async () => {
            await account.signOut();
            onDone();
          }}
        >
          Sign out
        </button>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const result =
      mode === "signup"
        ? await account.signUp(email.trim(), password, username.trim() || undefined)
        : await account.signIn(email.trim(), password);
    setBusy(false);
    if (result) {
      setMessage(result);
      // Email-confirmation notice is not an error; keep the user here.
      return;
    }
    onDone();
  }

  return (
    <div className="panel-card auth-card">
      <h2>{mode === "signup" ? "Create your account" : "Welcome back"}</h2>
      <p className="muted">
        Save your games and puzzle progress — and climb the leaderboard. Rating is
        earned in online games (bot games are unrated). Guest stats from this
        browser merge into your new account.
      </p>
      <button
        className="btn btn-big auth-google"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const err = await account.signInWithGoogle();
          if (err) {
            setMessage(err);
            setBusy(false);
          }
        }}
      >
        Continue with Google
      </button>
      <div className="auth-divider">or with email</div>
      <form onSubmit={submit} className="auth-form">
        {mode === "signup" && (
          <label>
            Username
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. kamal_chess"
              autoComplete="username"
            />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
        </label>
        {message && <p className="auth-message">{message}</p>}
        <button className="btn btn-primary btn-big" disabled={busy} type="submit">
          {busy ? "Please wait…" : mode === "signup" ? "Sign up" : "Sign in"}
        </button>
      </form>
      <p className="muted small">
        {mode === "signup" ? "Already have an account?" : "New to ChessSynth?"}{" "}
        <button
          className="link-button"
          onClick={() => {
            setMode(mode === "signup" ? "signin" : "signup");
            setMessage("");
          }}
        >
          {mode === "signup" ? "Sign in" : "Create an account"}
        </button>
      </p>
    </div>
  );
}
