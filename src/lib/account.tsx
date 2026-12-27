"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabase, supabaseConfigured, type GameRow, type Profile } from "./supabase";
import { eloChange, loadStats } from "./storage";

export interface RecordGameInput {
  opponent: string;
  opponentRating: number;
  result: "win" | "loss" | "draw";
  color: "w" | "b";
  timeControl: string;
  movesPgn: string;
}

interface AccountState {
  configured: boolean;
  loading: boolean;
  user: User | null;
  profile: Profile | null;
  /** True when guest localStorage stats were merged into a new profile. */
  mergedGuestStats: boolean;
  signUp: (email: string, password: string, username?: string) => Promise<string | null>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signInWithGoogle: () => Promise<string | null>;
  signOut: () => Promise<void>;
  recordGame: (input: RecordGameInput) => Promise<number | null>;
  recordPuzzle: (solved: boolean, puzzleRating: number, firstSolve: boolean) => Promise<void>;
  fetchLeaderboard: (kind: "rating" | "puzzle") => Promise<Profile[]>;
  fetchRecentGames: () => Promise<GameRow[]>;
  /** Re-read my profile from the DB (e.g. after an online game moved my Elo). */
  refreshProfile: () => Promise<void>;
}

const AccountContext = createContext<AccountState | null>(null);

export function useAccount(): AccountState {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used inside <AccountProvider>");
  return ctx;
}

function baseUsername(user: User): string {
  const meta = user.user_metadata ?? {};
  const raw =
    (meta.username as string) ||
    (meta.preferred_username as string) ||
    (meta.full_name as string) ||
    (meta.name as string) ||
    user.email?.split("@")[0] ||
    "player";
  const clean = raw.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 24);
  return clean.length >= 3 ? clean : `player${clean}`;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(supabaseConfigured);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [mergedGuestStats, setMergedGuestStats] = useState(false);
  const profileRef = useRef<Profile | null>(null);
  profileRef.current = profile;

  const ensureProfile = useCallback(async (u: User): Promise<Profile | null> => {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data: existing } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", u.id)
      .maybeSingle();
    if (existing) return existing as Profile;

    // First sign-in: create the profile (client upsert, no DB trigger).
    // Guest merge: if this browser already has local games/puzzles, seed
    // the new profile from them once instead of starting from scratch.
    // Online rating is NOT seeded from local stats: bot games are unrated,
    // so a new profile always starts at 1200.
    const local = loadStats();
    const localGames = local.wins + local.losses + local.draws;
    const hasGuestProgress = localGames > 0 || local.solvedPuzzles.length > 0;
    const seed = hasGuestProgress
      ? {
          rating: 1200,
          puzzle_rating: local.puzzleRating,
          wins: local.wins,
          losses: local.losses,
          draws: local.draws,
          puzzles_solved: local.solvedPuzzles.length,
        }
      : { rating: 1200, puzzle_rating: 1200, wins: 0, losses: 0, draws: 0, puzzles_solved: 0 };

    const base = baseUsername(u);
    for (let attempt = 0; attempt < 6; attempt++) {
      const username =
        attempt === 0 ? base : `${base}${Math.floor(1000 + Math.random() * 9000)}`.slice(0, 30);
      const { data, error } = await supabase
        .from("profiles")
        .upsert({ id: u.id, username, ...seed }, { onConflict: "id" })
        .select("*")
        .single();
      if (!error && data) {
        if (hasGuestProgress) setMergedGuestStats(true);
        return data as Profile;
      }
      // 23505 = unique violation (username taken) -> retry with a suffix.
      if (error && error.code !== "23505") break;
    }
    return null;
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let cancelled = false;

    async function applySession(u: User | null) {
      if (cancelled) return;
      setUser(u);
      if (u) {
        const p = await ensureProfile(u);
        if (!cancelled) setProfile(p);
      } else {
        setProfile(null);
      }
      if (!cancelled) setLoading(false);
    }

    supabase.auth.getSession().then(({ data }) => applySession(data.session?.user ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer out of the auth callback: calling supabase queries (profile
      // fetch/upsert) synchronously inside onAuthStateChange can deadlock
      // on supabase-js's auth lock, leaving the UI stuck signed-out.
      const u = session?.user ?? null;
      window.setTimeout(() => void applySession(u), 0);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [ensureProfile]);

  // Presence heartbeat: friends see "online now" while this tab is open.
  // Silently no-ops until schema3 (profiles.last_seen) has been run.
  const profileId = profile?.id;
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !profileId) return;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      void supabase
        .from("profiles")
        .update({ last_seen: new Date().toISOString() })
        .eq("id", profileId);
    };
    beat();
    const t = setInterval(beat, 30_000);
    document.addEventListener("visibilitychange", beat);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [profileId]);

  const signUp = useCallback(async (email: string, password: string, username?: string) => {    const supabase = getSupabase();
    if (!supabase) return "Accounts are not configured yet.";
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: username ? { username } : undefined,
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) return error.message;
    if (!data.session) return "Check your email to confirm your account, then sign in.";
    return null;
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const supabase = getSupabase();
    if (!supabase) return "Accounts are not configured yet.";
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? error.message : null;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return "Accounts are not configured yet.";
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    return error ? error.message : null;
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  }, []);

  const recordGame = useCallback(async (input: RecordGameInput): Promise<number | null> => {
    const supabase = getSupabase();
    const current = profileRef.current;
    if (!supabase || !current) return null; // guest: localStorage only
    // Bot/computer games are unrated: save history + W/L/D with
    // rating_change = 0 and leave profile rating untouched. Rating is
    // reserved for online multiplayer games.
    const change = 0;
    const next: Profile = {
      ...current,
      wins: current.wins + (input.result === "win" ? 1 : 0),
      losses: current.losses + (input.result === "loss" ? 1 : 0),
      draws: current.draws + (input.result === "draw" ? 1 : 0),
    };
    const { error: gameError } = await supabase.from("games").insert({
      user_id: current.id,
      opponent: input.opponent,
      opponent_rating: input.opponentRating,
      result: input.result,
      color: input.color,
      time_control: input.timeControl,
      moves_pgn: input.movesPgn,
      rating_change: change,
    });
    if (gameError) return null;
    const { data, error } = await supabase
      .from("profiles")
      .update({
        wins: next.wins,
        losses: next.losses,
        draws: next.draws,
      })
      .eq("id", current.id)
      .select("*")
      .single();
    if (!error && data) setProfile(data as Profile);
    else setProfile(next);
    return change;
  }, []);

  const recordPuzzle = useCallback(
    async (solved: boolean, puzzleRating: number, firstSolve: boolean) => {
      const supabase = getSupabase();
      const current = profileRef.current;
      if (!supabase || !current) return;
      const change = eloChange(current.puzzle_rating, puzzleRating, solved ? 1 : 0, 24);
      const next: Profile = {
        ...current,
        puzzle_rating: Math.max(100, current.puzzle_rating + change),
        puzzles_solved: current.puzzles_solved + (solved && firstSolve ? 1 : 0),
      };
      const { data, error } = await supabase
        .from("profiles")
        .update({ puzzle_rating: next.puzzle_rating, puzzles_solved: next.puzzles_solved })
        .eq("id", current.id)
        .select("*")
        .single();
      if (!error && data) setProfile(data as Profile);
      else setProfile(next);
    },
    []
  );

  const fetchLeaderboard = useCallback(async (kind: "rating" | "puzzle"): Promise<Profile[]> => {
    const supabase = getSupabase();
    if (!supabase) return [];
    const column = kind === "rating" ? "rating" : "puzzle_rating";
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .order(column, { ascending: false })
      .limit(50);
    return error || !data ? [] : (data as Profile[]);
  }, []);

  const fetchRecentGames = useCallback(async (): Promise<GameRow[]> => {
    const supabase = getSupabase();
    const current = profileRef.current;
    if (!supabase || !current) return [];
    const { data, error } = await supabase
      .from("games")
      .select("*")
      .eq("user_id", current.id)
      .order("created_at", { ascending: false })
      .limit(20);
    return error || !data ? [] : (data as GameRow[]);
  }, []);

  const refreshProfile = useCallback(async () => {
    const supabase = getSupabase();
    const current = profileRef.current;
    if (!supabase || !current) return;
    const { data } = await supabase.from("profiles").select("*").eq("id", current.id).maybeSingle();
    if (data) setProfile(data as Profile);
  }, []);

  return (
    <AccountContext.Provider
      value={{
        configured: supabaseConfigured,
        loading,
        user,
        profile,
        mergedGuestStats,
        signUp,
        signIn,
        signInWithGoogle,
        signOut,
        recordGame,
        recordPuzzle,
        fetchLeaderboard,
        fetchRecentGames,
        refreshProfile,
      }}
    >
      {children}
    </AccountContext.Provider>
  );
}
