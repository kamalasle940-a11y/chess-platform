"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSupabase } from "@/lib/supabase";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Signing you in…");

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setMessage("Accounts are not configured yet.");
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const errorDescription = params.get("error_description");
    if (errorDescription) {
      setMessage(errorDescription);
      return;
    }
    async function finish() {
      try {
        if (code) {
          const { error } = await supabase!.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else {
          // Implicit/hash flow: supabase-js picks the session up from the URL.
          const { data, error } = await supabase!.auth.getSession();
          if (error) throw error;
          if (!data.session) throw new Error("No sign-in session found. Please try again.");
        }
        router.replace("/");
      } catch (err) {
        setMessage(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
      }
    }
    void finish();
  }, [router]);

  return (
    <main style={{ padding: 40, textAlign: "center" }}>
      <h1>♞ ChessSynth</h1>
      <p>{message}</p>
      <p>
        <a href="/" style={{ color: "#81b64c" }}>
          Back to ChessSynth
        </a>
      </p>
    </main>
  );
}
