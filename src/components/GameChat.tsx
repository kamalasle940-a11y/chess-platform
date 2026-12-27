"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "@/lib/account";
import { filterProfanity } from "@/lib/friends";
import { getSupabase, type GameChatMessage } from "@/lib/supabase";

const QUICK_PHRASES = ["Good game 🤝", "Well played!", "Nice move!", "Oops 😅", "Rematch?"];
const MAX_LEN = 280;

/**
 * In-game chat for an online game: realtime inserts with a polling
 * fallback, quick phrases, basic profanity filter, 280-char cap.
 * Only the two players can read/post (RLS in schema3).
 */
export default function GameChat({ gameId, opponentName }: { gameId: string; opponentName: string }) {
  const account = useAccount();
  const profile = account.profile;
  const [messages, setMessages] = useState<GameChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const seenRef = useRef<Set<string>>(new Set());

  const merge = useCallback(
    (incoming: GameChatMessage[]) => {
      const fresh = incoming.filter((m) => !seenRef.current.has(m.id));
      if (fresh.length === 0) return;
      for (const m of fresh) seenRef.current.add(m.id);
      setMessages((prev) =>
        [...prev, ...fresh].sort((a, b) => a.created_at.localeCompare(b.created_at))
      );
      if (!stickRef.current && profile) {
        setUnread((n) => n + fresh.filter((m) => m.user_id !== profile.id).length);
      }
    },
    [profile]
  );

  const fetchMessages = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data, error: err } = await supabase
      .from("game_chat")
      .select("*")
      .eq("game_id", gameId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (err) {
      setError("Chat needs supabase/schema3.sql run in Supabase.");
      return;
    }
    setError("");
    merge((data ?? []) as GameChatMessage[]);
  }, [gameId, merge]);

  useEffect(() => {
    seenRef.current = new Set();
    setMessages([]);
    setUnread(0);
    stickRef.current = true;
    void fetchMessages();
    const supabase = getSupabase();
    if (!supabase) return;
    const channel = supabase
      .channel(`game-chat-${gameId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "game_chat", filter: `game_id=eq.${gameId}` },
        (payload) => merge([payload.new as GameChatMessage])
      )
      .subscribe();
    const poll = setInterval(() => void fetchMessages(), 3000);
    return () => {
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [gameId, fetchMessages, merge]);

  // Keep pinned to the bottom unless the player scrolled up to read.
  useEffect(() => {
    const el = listRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    if (stickRef.current) setUnread(0);
  };

  const send = useCallback(
    async (raw: string) => {
      const supabase = getSupabase();
      const text = filterProfanity(raw.trim()).slice(0, MAX_LEN);
      if (!supabase || !profile || !text || sending) return;
      setSending(true);
      const { data, error: err } = await supabase
        .from("game_chat")
        .insert({ game_id: gameId, user_id: profile.id, username: profile.username, message: text })
        .select("*")
        .single();
      setSending(false);
      if (err) {
        setError(err.message);
        return;
      }
      setError("");
      setDraft("");
      stickRef.current = true;
      if (data) merge([data as GameChatMessage]);
    },
    [gameId, profile, sending, merge]
  );

  return (
    <div className="game-chat">
      <div className="game-chat-head">
        <span className="field-label game-chat-title">💬 Chat with {opponentName}</span>
        {unread > 0 && <span className="nav-badge">{unread} new</span>}
      </div>
      <div className="game-chat-list" ref={listRef} onScroll={onScroll} aria-live="polite">
        {messages.length === 0 && (
          <p className="muted small game-chat-empty">Say hi — be nice, it&apos;s rated but friendly.</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`chat-msg ${profile && m.user_id === profile.id ? "mine" : ""}`}>
            <span className="chat-msg-user">{m.username}</span>
            <span className="chat-msg-text">{filterProfanity(m.message)}</span>
            <span className="chat-msg-time">
              {new Date(m.created_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
            </span>
          </div>
        ))}
      </div>
      <div className="chat-quick-row">
        {QUICK_PHRASES.map((phrase) => (
          <button key={phrase} className="chip chat-quick" disabled={sending} onClick={() => void send(phrase)}>
            {phrase}
          </button>
        ))}
      </div>
      <form
        className="chat-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <input
          className="text-input"
          placeholder="Message…"
          value={draft}
          maxLength={MAX_LEN}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Chat message"
        />
        <span className="chat-count">{draft.length}/{MAX_LEN}</span>
        <button className="btn btn-primary btn-small" type="submit" disabled={sending || !draft.trim()}>
          Send
        </button>
      </form>
      {error && <p className="auth-message">{error}</p>}
    </div>
  );
}
