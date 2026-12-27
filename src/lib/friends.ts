"use client";

import { useEffect, useState } from "react";
import {
  getSupabase,
  type Friendship,
  type OnlineGame,
  type Profile,
} from "./supabase";

/** Online if the presence heartbeat landed within this window. */
export const ONLINE_WINDOW_MS = 90_000;
/** Friend challenges go stale after this (matches schema3 RPCs). */
export const CHALLENGE_TTL_MS = 15 * 60_000;

export function isOnline(profile: Pick<Profile, "last_seen"> | null | undefined): boolean {
  if (!profile?.last_seen) return false;
  return Date.now() - new Date(profile.last_seen).getTime() < ONLINE_WINDOW_MS;
}

export function lastSeenLabel(profile: Pick<Profile, "last_seen"> | null | undefined): string {
  if (!profile?.last_seen) return "offline";
  const diff = Date.now() - new Date(profile.last_seen).getTime();
  if (diff < ONLINE_WINDOW_MS) return "online now";
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `seen ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `seen ${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `seen ${days}d ago`;
}

export interface FriendsData {
  friendships: Friendship[];
  /** Profiles for everyone on the other side of a friendship row. */
  profiles: Map<string, Profile>;
  /** Pending friend challenges involving me (waiting, invited_id set). */
  challenges: OnlineGame[];
}

export async function fetchFriendsData(myId: string): Promise<FriendsData> {
  const supabase = getSupabase();
  if (!supabase) return { friendships: [], profiles: new Map(), challenges: [] };

  const { data: rows, error } = await supabase
    .from("friendships")
    .select("*")
    .or(`requester_id.eq.${myId},addressee_id.eq.${myId}`)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const friendships = (rows ?? []) as Friendship[];

  const otherIds = [
    ...new Set(
      friendships.map((f) => (f.requester_id === myId ? f.addressee_id : f.requester_id))
    ),
  ];
  const profiles = new Map<string, Profile>();
  if (otherIds.length > 0) {
    const { data } = await supabase.from("profiles").select("*").in("id", otherIds);
    for (const p of (data ?? []) as Profile[]) profiles.set(p.id, p);
  }

  const { data: challengeRows } = await supabase
    .from("online_games")
    .select("*")
    .eq("status", "waiting")
    .not("invited_id", "is", null)
    .or(`white_id.eq.${myId},black_id.eq.${myId}`)
    .gte("created_at", new Date(Date.now() - CHALLENGE_TTL_MS).toISOString())
    .order("created_at", { ascending: false });

  return {
    friendships,
    profiles,
    challenges: (challengeRows ?? []) as OnlineGame[],
  };
}

/** Pending incoming friend-request count for the nav badge. */
export function usePendingFriendRequests(myId: string | null): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !myId) {
      setCount(0);
      return;
    }
    let cancelled = false;

    const refresh = async () => {
      const { count: n, error } = await supabase
        .from("friendships")
        .select("id", { count: "exact", head: true })
        .eq("addressee_id", myId)
        .eq("status", "pending");
      // schema3 not run yet -> no badge, no crash.
      if (!cancelled && !error) setCount(n ?? 0);
    };
    void refresh();

    const channel = supabase
      .channel(`friend-requests-${myId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "friendships", filter: `addressee_id=eq.${myId}` },
        () => void refresh()
      )
      .subscribe();
    const poll = setInterval(() => void refresh(), 20_000);

    return () => {
      cancelled = true;
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [myId]);

  return count;
}

const PROFANITY = [
  "fuck", "shit", "bitch", "bastard", "asshole", "dick", "pussy", "cunt",
  "whore", "slut", "nigger", "nigga", "faggot", "retard", "kys",
];

/** Basic profanity filter: whole-word (plus simple leetspeak) -> ***. */
export function filterProfanity(text: string): string {
  let out = text;
  for (const word of PROFANITY) {
    const pattern = word
      .split("")
      .map((ch) => {
        if (ch === "a") return "[a@4]";
        if (ch === "e") return "[e3]";
        if (ch === "i") return "[i1!]";
        if (ch === "o") return "[o0]";
        if (ch === "s") return "[s$5]";
        return ch;
      })
      .join("[^a-z0-9]*");
    out = out.replace(new RegExp(`\\b${pattern}\\b`, "gi"), "***");
  }
  return out;
}
