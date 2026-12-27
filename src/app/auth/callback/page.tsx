"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setFailed(true);
      return;
    }

    // OAuth errors can arrive in the query string or the hash fragment.
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (query.get("error") || hash.get("error")) {
      setFailed(true);
      return;
    }

    let done = false;
    const succeed = () => {
      if (done) return;
      done = true;
      // Strip tokens from the URL before leaving this page.
      window.history.replaceState(null, "", window.location.pathname);
      router.replace("/");
    };

    // Implicit flow: supabase-js (detectSessionInUrl) parses the
    // #access_token=... hash and fires SIGNED_IN. Listen for that, and
    // also poll getSession in case the event fired before we subscribed.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) succeed();
    });

    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        window.clearInterval(timer);
        succeed();
      } else if (attempts >= 20) {
        // ~10s with no session: the link was stale or opened elsewhere.
        window.clearInterval(timer);
        if (!done) setFailed(true);
      }
    }, 500);

    return () => {
      window.clearInterval(timer);
      listener.subscription.unsubscribe();
    };
  }, [router]);

  return (
    <main style={{ padding: 40, textAlign: "center" }}>
      <h1>♞ ChessSynth</h1>
      {failed ? (
        <>
          <p>That sign-in link didn&apos;t work — it may have expired.</p>
          <p>Head back and try signing in again.</p>
        </>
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
