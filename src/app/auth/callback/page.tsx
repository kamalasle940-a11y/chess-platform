"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabase, parseAuthHash } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const [failed, setFailed] = useState(false);
  const [who, setWho] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // StrictMode double-invoke guard
    started.current = true;

    const supabase = getSupabase();
    if (!supabase) {
      setFailed(true);
      return;
    }

    void (async () => {
      try {
        const query = new URLSearchParams(window.location.search);
        const { accessToken, refreshToken, error } = parseAuthHash(window.location.hash);
        if (error || query.get("error")) throw new Error(error || "oauth error");

        let session = null;

        if (accessToken && refreshToken) {
          // Explicitly store the session and WAIT for it to persist before
          // redirecting. This is the fix: previously detectSessionInUrl
          // parsed the hash in the background while we stripped it and
          // navigated home, losing the session.
          const { data, error: setError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (setError) throw setError;
          session = data.session;
        } else if (query.get("code")) {
          // Legacy PKCE link (started before the implicit switch).
          const { data, error: exError } = await supabase.auth.exchangeCodeForSession(
            query.get("code")!
          );
          if (exError) throw exError;
          session = data.session;
        }

        if (!session) {
          const { data } = await supabase.auth.getSession();
          session = data.session;
        }
        if (!session) throw new Error("no session");

        // Confirm the session is really persisted/readable, not just in memory.
        const { data: check } = await supabase.auth.getSession();
        if (!check.session) throw new Error("session not persisted");

        const meta = check.session.user.user_metadata ?? {};
        setWho(
          (meta.full_name as string) ||
            (meta.name as string) ||
            check.session.user.email ||
            "player"
        );

        // Strip tokens from the URL, brief pause so the user sees success,
        // then a FULL navigation home so the app boots fresh and reads the
        // persisted session from storage.
        window.history.replaceState(null, "", window.location.pathname);
        window.setTimeout(() => window.location.replace("/"), 700);
      } catch {
        setFailed(true);
      }
    })();
  }, []);

  return (
    <main style={{ padding: 40, textAlign: "center" }}>
      <h1>♞ ChessSynth</h1>
      {failed ? (
        <>
          <p>That sign-in link didn&apos;t work — it may have expired.</p>
          <p>Head back and try signing in again.</p>
        </>
      ) : who ? (
        <p>Signed in as {who} — taking you home…</p>
      ) : (
        <p>Signing you in…</p>
      )}
      <p>
        <a href="/" style={{ color: "#81b64c" }}>
          Back to ChessSynth
        </a>
      </p>
    </main>
  );
}
