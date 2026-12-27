import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface Profile {
  id: string;
  username: string;
  rating: number;
  puzzle_rating: number;
  wins: number;
  losses: number;
  draws: number;
  puzzles_solved: number;
  created_at: string;
  /** Presence heartbeat (schema3); null/absent before it is run. */
  last_seen?: string | null;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted";
  created_at: string;
  updated_at: string;
}

export interface GameChatMessage {
  id: string;
  game_id: string;
  user_id: string;
  username: string;
  message: string;
  created_at: string;
}

export interface GameRow {
  id: string;
  user_id: string;
  opponent: string;
  opponent_rating: number;
  result: "win" | "loss" | "draw";
  color: "w" | "b";
  time_control: string;
  moves_pgn: string;
  rating_change: number;
  created_at: string;
}

export interface OnlineGame {
  id: string;
  white_id: string | null;
  black_id: string | null;
  white_name: string | null;
  black_name: string | null;
  white_rating: number | null;
  black_rating: number | null;
  time_control: number; // minutes: 1 | 3 | 5 | 10
  fen: string;
  moves: string; // space-separated SAN
  status: "waiting" | "active" | "finished";
  result: "1-0" | "0-1" | "1/2-1/2" | null;
  winner_id: string | null;
  end_reason: string | null;
  white_time_ms: number;
  black_time_ms: number;
  last_move_at: string;
  draw_offer_by: string | null;
  challenge_code: string | null;
  /** Set for direct friend challenges: who must accept to start. */
  invited_id?: string | null;
  rematch_of: string | null;
  rematch_request_by: string | null;
  white_rating_change: number | null;
  black_rating_change: number | null;
  white_last_seen: string;
  black_last_seen: string;
  created_at: string;
  finished_at: string | null;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True only when both public env vars are set; otherwise guest mode. */
export const supabaseConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

/** Parse implicit-flow tokens out of an OAuth redirect hash fragment. */
export function parseAuthHash(hash: string): {
  accessToken: string | null;
  refreshToken: string | null;
  error: string | null;
} {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return {
    accessToken: params.get("access_token"),
    refreshToken: params.get("refresh_token"),
    error: params.get("error_description") || params.get("error"),
  };
}

export function getSupabase(): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  // Singleton on globalThis so separate route bundles / HMR reloads share
  // ONE client (and one auth lock) instead of racing each other.
  const g = globalThis as typeof globalThis & { __chessSynthSupabase?: SupabaseClient };
  if (!client && g.__chessSynthSupabase) client = g.__chessSynthSupabase;
  if (!client) {
    client = createClient(url!, anonKey!, {
      auth: {
        // Implicit flow: OAuth returns tokens in the URL hash, so no PKCE
        // code verifier needs to survive in storage (that broke sign-in when
        // the flow finished in a different tab/browser context).
        flowType: "implicit",
        persistSession: true,
        autoRefreshToken: true,
        // OFF on purpose: /auth/callback parses the hash and calls
        // setSession() itself, awaiting persistence before redirecting.
        // With detectSessionInUrl on, the library parsed the hash in the
        // background while the callback stripped it and redirected home —
        // the session never landed in storage, so home showed signed-out.
        detectSessionInUrl: false,
      },
    });
    g.__chessSynthSupabase = client;
  }
  return client;
}
