"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAccount } from "@/lib/account";
import {
  fetchFriendsData,
  isOnline,
  lastSeenLabel,
  type FriendsData,
} from "@/lib/friends";
import { getSupabase, type OnlineGame, type Profile } from "@/lib/supabase";
import { toast } from "@/lib/toast";
import { Skeleton } from "./shared";

const TIME_CONTROLS = [
  { minutes: 1, label: "Bullet 1" },
  { minutes: 3, label: "Bullet 3" },
  { minutes: 5, label: "Blitz 5" },
  { minutes: 10, label: "Rapid 10" },
];

function tcLabel(minutes: number): string {
  return TIME_CONTROLS.find((t) => t.minutes === minutes)?.label ?? `${minutes} min`;
}

export default function FriendsView({
  onSignIn,
  onPlayGame,
}: {
  onSignIn: () => void;
  /** Jump into Play Online with this game loaded (challenge sent/accepted). */
  onPlayGame: (gameId: string) => void;
}) {
  const account = useAccount();
  const profile = account.profile;
  const [data, setData] = useState<FriendsData | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [tc, setTc] = useState(5);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);
  const [viewing, setViewing] = useState<Profile | null>(null);
  const [headToHead, setHeadToHead] = useState<string>("");
  const [confirmUnfriend, setConfirmUnfriend] = useState("");
  const searchSeq = useRef(0);

  const refresh = useCallback(async () => {
    if (!profile) return;
    try {
      setData(await fetchFriendsData(profile.id));
      setError("");
    } catch {
      setError("Friends needs supabase/schema3.sql run in the Supabase SQL editor.");
    }
  }, [profile]);

  // Initial load + realtime friendship changes + presence poll.
  useEffect(() => {
    if (!profile) return;
    void refresh();
    const supabase = getSupabase();
    if (!supabase) return;
    const channel = supabase
      .channel(`friendships-${profile.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "friendships" },
        () => void refresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "online_games", filter: `invited_id=eq.${profile.id}` },
        () => void refresh()
      )
      .subscribe();
    const poll = setInterval(() => void refresh(), 15_000);
    return () => {
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [profile, refresh]);

  // Debounced username search.
  useEffect(() => {
    const supabase = getSupabase();
    const q = query.trim();
    if (!supabase || !profile || q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const t = setTimeout(async () => {
      const safe = q.replace(/[%_\\]/g, "");
      const { data: rows } = await supabase
        .from("profiles")
        .select("*")
        .ilike("username", `%${safe}%`)
        .neq("id", profile.id)
        .order("rating", { ascending: false })
        .limit(20);
      if (searchSeq.current !== seq) return;
      setResults((rows ?? []) as Profile[]);
      setSearching(false);
    }, 300);
    return () => clearTimeout(t);
  }, [query, profile]);

  const relationship = useCallback(
    (otherId: string): "friend" | "sent" | "received" | "none" => {
      if (!profile || !data) return "none";
      const row = data.friendships.find(
        (f) => f.requester_id === otherId || f.addressee_id === otherId
      );
      if (!row) return "none";
      if (row.status === "accepted") return "friend";
      return row.requester_id === profile.id ? "sent" : "received";
    },
    [data, profile]
  );

  const act = useCallback(
    async (key: string, fn: () => PromiseLike<{ error: { message: string } | null }>, done?: string) => {
      setBusyId(key);
      const { error: err } = await fn();
      setBusyId("");
      if (err) {
        toast(err.message, "error");
        return false;
      }
      if (done) toast(done);
      await refresh();
      return true;
    },
    [refresh]
  );

  const sendRequest = (other: Profile) =>
    void act(
      `add-${other.id}`,
      () =>
        getSupabase()!.from("friendships").insert({
          requester_id: profile!.id,
          addressee_id: other.id,
          status: "pending",
        }),
      `Friend request sent to ${other.username}`
    );

  const acceptRequest = (friendshipId: string, name: string) =>
    void act(
      `accept-${friendshipId}`,
      () =>
        getSupabase()!
          .from("friendships")
          .update({ status: "accepted", updated_at: new Date().toISOString() })
          .eq("id", friendshipId),
      `You and ${name} are now friends 🎉`
    );

  const removeFriendship = (friendshipId: string, done: string) =>
    void act(
      `remove-${friendshipId}`,
      () => getSupabase()!.from("friendships").delete().eq("id", friendshipId),
      done
    );

  const challenge = async (friend: Profile) => {
    const supabase = getSupabase();
    if (!supabase) return;
    setBusyId(`challenge-${friend.id}`);
    const { data: game, error: err } = await supabase.rpc("challenge_friend", {
      p_friend_id: friend.id,
      p_time_control: tc,
    });
    setBusyId("");
    if (err) {
      toast(err.message, "error");
      return;
    }
    toast(`Challenge sent to ${friend.username} — ${tcLabel(tc)} rated`);
    if (game) onPlayGame((game as OnlineGame).id);
  };

  const acceptChallenge = async (game: OnlineGame) => {
    const supabase = getSupabase();
    if (!supabase) return;
    setBusyId(`game-${game.id}`);
    const { error: err } = await supabase.rpc("accept_friend_challenge", { p_game_id: game.id });
    setBusyId("");
    if (err) {
      toast(err.message, "error");
      void refresh();
      return;
    }
    onPlayGame(game.id);
  };

  const cancelChallenge = (game: OnlineGame, done: string) =>
    void act(
      `game-${game.id}`,
      () =>
        getSupabase()!
          .from("online_games")
          .update({ status: "finished", end_reason: "challenge declined" })
          .eq("id", game.id)
          .eq("status", "waiting"),
      done
    );

  const viewProfile = async (friend: Profile) => {
    setViewing(friend);
    setHeadToHead("");
    const supabase = getSupabase();
    if (!supabase || !profile) return;
    const { data: rows } = await supabase
      .from("games")
      .select("result")
      .eq("user_id", profile.id)
      .eq("opponent", friend.username);
    if (!rows || rows.length === 0) {
      setHeadToHead("No games against each other yet.");
      return;
    }
    const w = rows.filter((r) => r.result === "win").length;
    const l = rows.filter((r) => r.result === "loss").length;
    const d = rows.filter((r) => r.result === "draw").length;
    setHeadToHead(`Head-to-head (your view): ${w}W · ${d}D · ${l}L in ${rows.length} games.`);
  };

  const { friends, incoming, outgoing } = useMemo(() => {
    const empty = {
      friends: [] as { friendshipId: string; profile: Profile }[],
      incoming: [] as { friendshipId: string; profile: Profile }[],
      outgoing: [] as { friendshipId: string; profile: Profile }[],
    };
    if (!data || !profile) return empty;
    for (const f of data.friendships) {
      const otherId = f.requester_id === profile.id ? f.addressee_id : f.requester_id;
      const other = data.profiles.get(otherId);
      if (!other) continue;
      if (f.status === "accepted") empty.friends.push({ friendshipId: f.id, profile: other });
      else if (f.addressee_id === profile.id) empty.incoming.push({ friendshipId: f.id, profile: other });
      else empty.outgoing.push({ friendshipId: f.id, profile: other });
    }
    empty.friends.sort(
      (a, b) =>
        Number(isOnline(b.profile)) - Number(isOnline(a.profile)) ||
        b.profile.rating - a.profile.rating
    );
    return empty;
  }, [data, profile]);

  if (!account.configured) {
    return (
      <div className="panel-card">
        <h2>👥 Friends</h2>
        <p className="muted">Friends need accounts switched on (Supabase env vars).</p>
      </div>
    );
  }
  if (account.loading) {
    return (
      <div className="panel-card">
        <h2>👥 Friends</h2>
        <Skeleton rows={4} />
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="panel-card">
        <h2>👥 Friends</h2>
        <p className="muted">
          Add friends, see who&apos;s online, and challenge them to rated games. Sign in to
          get started.
        </p>
        <button className="btn btn-primary btn-big" onClick={onSignIn}>
          Sign in
        </button>
      </div>
    );
  }

  const incomingChallenges = (data?.challenges ?? []).filter((g) => g.invited_id === profile.id);
  const outgoingChallenges = (data?.challenges ?? []).filter((g) => g.invited_id !== profile.id);
  const opponentOf = (g: OnlineGame) =>
    g.white_id === profile.id
      ? { name: g.black_name ?? "Friend", rating: g.black_rating }
      : { name: g.white_name ?? "Friend", rating: g.white_rating };

  const personRow = (p: Profile, actions: React.ReactNode, sub?: string) => (
    <div className="friend-row" key={p.id}>
      <span className={`presence-dot ${isOnline(p) ? "online" : ""}`} title={lastSeenLabel(p)} />
      <div className="friend-main">
        <button className="link-button friend-name" onClick={() => void viewProfile(p)}>
          {p.username}
        </button>
        <span className="muted small">
          {" "}· {p.rating} · 🧩 {p.puzzle_rating} · {lastSeenLabel(p)}
          {sub ? ` · ${sub}` : ""}
        </span>
      </div>
      <div className="friend-actions">{actions}</div>
    </div>
  );

  return (
    <div className="panel-card friends-view">
      <h2>👥 Friends</h2>
      <p className="muted">
        {friends.length} friend{friends.length === 1 ? "" : "s"} ·{" "}
        {friends.filter((f) => isOnline(f.profile)).length} online now. Challenge a friend
        to a rated game — Elo only moves vs real people.
      </p>
      {error && <p className="auth-message">{error}</p>}

      {(incomingChallenges.length > 0 || outgoingChallenges.length > 0) && (
        <>
          <span className="field-label">⚔️ Pending challenges</span>
          {incomingChallenges.map((g) => {
            const opp = opponentOf(g);
            return (
              <div className="friend-row challenge-row" key={g.id}>
                <div className="friend-main">
                  <strong>{opp.name}</strong> ({opp.rating ?? "?"}) challenged you ·{" "}
                  {tcLabel(g.time_control)} rated
                </div>
                <div className="friend-actions">
                  <button
                    className="btn btn-primary btn-small"
                    disabled={busyId === `game-${g.id}`}
                    onClick={() => void acceptChallenge(g)}
                  >
                    Accept &amp; play
                  </button>
                  <button
                    className="btn btn-small"
                    disabled={busyId === `game-${g.id}`}
                    onClick={() => cancelChallenge(g, "Challenge declined")}
                  >
                    Decline
                  </button>
                </div>
              </div>
            );
          })}
          {outgoingChallenges.map((g) => {
            const opp = opponentOf(g);
            return (
              <div className="friend-row challenge-row" key={g.id}>
                <div className="friend-main">
                  Waiting for <strong>{opp.name}</strong> to accept your {tcLabel(g.time_control)}{" "}
                  challenge…
                </div>
                <div className="friend-actions">
                  <button className="btn btn-small" onClick={() => onPlayGame(g.id)}>
                    Open
                  </button>
                  <button
                    className="btn btn-small"
                    disabled={busyId === `game-${g.id}`}
                    onClick={() => cancelChallenge(g, "Challenge cancelled")}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            );
          })}
        </>
      )}

      <span className="field-label">Find players</span>
      <div className="fen-row">
        <input
          className="text-input"
          placeholder="Search by username…"
          value={query}
          maxLength={30}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search players by username"
        />
      </div>
      {searching && <p className="muted small">Searching…</p>}
      {!searching && query.trim().length >= 2 && results.length === 0 && (
        <p className="muted small">No players match “{query.trim()}”.</p>
      )}
      {results.map((p) => {
        const rel = relationship(p.id);
        return personRow(
          p,
          rel === "friend" ? (
            <span className="muted small">Friends ✓</span>
          ) : rel === "sent" ? (
            <span className="muted small">Request sent…</span>
          ) : rel === "received" ? (
            <span className="muted small">Sent you a request ↓</span>
          ) : (
            <button
              className="btn btn-primary btn-small"
              disabled={busyId === `add-${p.id}`}
              onClick={() => sendRequest(p)}
            >
              + Add friend
            </button>
          )
        );
      })}

      {incoming.length > 0 && (
        <>
          <span className="field-label">Friend requests ({incoming.length})</span>
          {incoming.map(({ friendshipId, profile: p }) =>
            personRow(
              p,
              <>
                <button
                  className="btn btn-primary btn-small"
                  disabled={busyId === `accept-${friendshipId}`}
                  onClick={() => acceptRequest(friendshipId, p.username)}
                >
                  Accept
                </button>
                <button
                  className="btn btn-small"
                  disabled={busyId === `remove-${friendshipId}`}
                  onClick={() => removeFriendship(friendshipId, "Request declined")}
                >
                  Decline
                </button>
              </>
            )
          )}
        </>
      )}

      {outgoing.length > 0 && (
        <>
          <span className="field-label">Sent requests</span>
          {outgoing.map(({ friendshipId, profile: p }) =>
            personRow(
              p,
              <button
                className="btn btn-small"
                disabled={busyId === `remove-${friendshipId}`}
                onClick={() => removeFriendship(friendshipId, "Request cancelled")}
              >
                Cancel
              </button>,
              "waiting for them to accept"
            )
          )}
        </>
      )}

      <span className="field-label">Your friends</span>
      <div className="chip-row">
        {TIME_CONTROLS.map((t) => (
          <button
            key={t.minutes}
            className={`chip ${tc === t.minutes ? "active" : ""}`}
            onClick={() => setTc(t.minutes)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {data === null && !error && <Skeleton rows={3} />}
      {data !== null && friends.length === 0 && (
        <div className="empty-state">
          <span className="empty-icon">👥</span>
          <p>No friends yet — search a username above and send a request.</p>
        </div>
      )}
      {friends.map(({ friendshipId, profile: p }) =>
        personRow(
          p,
          <>
            <button
              className="btn btn-primary btn-small"
              disabled={busyId === `challenge-${p.id}`}
              onClick={() => void challenge(p)}
            >
              ⚔️ Challenge {tcLabel(tc)}
            </button>
            <button className="btn btn-small" onClick={() => void viewProfile(p)}>
              Profile
            </button>
            {confirmUnfriend === friendshipId ? (
              <>
                <button
                  className="btn btn-danger btn-small"
                  disabled={busyId === `remove-${friendshipId}`}
                  onClick={() => {
                    setConfirmUnfriend("");
                    removeFriendship(friendshipId, `Unfriended ${p.username}`);
                  }}
                >
                  Confirm unfriend
                </button>
                <button className="btn btn-ghost btn-small" onClick={() => setConfirmUnfriend("")}>
                  Keep
                </button>
              </>
            ) : (
              <button className="btn btn-ghost btn-small" onClick={() => setConfirmUnfriend(friendshipId)}>
                Unfriend
              </button>
            )}
          </>,
          `${p.wins}W ${p.losses}L ${p.draws}D`
        )
      )}

      {viewing && (
        <div className="modal-backdrop" onClick={() => setViewing(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-label={`${viewing.username} profile`}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>
              <span className={`presence-dot ${isOnline(viewing) ? "online" : ""}`} /> {viewing.username}
            </h3>
            <p className="muted small">
              Member since {new Date(viewing.created_at).toLocaleDateString()} · {lastSeenLabel(viewing)}
            </p>
            <div className="stat-cards">
              <div className="stat-card">
                <strong>{viewing.rating}</strong>
                <span>Online rating</span>
                <small>
                  {viewing.wins}W · {viewing.losses}L · {viewing.draws}D
                </small>
              </div>
              <div className="stat-card">
                <strong>{viewing.puzzle_rating}</strong>
                <span>Puzzle rating</span>
                <small>{viewing.puzzles_solved} puzzles solved</small>
              </div>
              <div className="stat-card">
                <strong>
                  {viewing.wins + viewing.losses + viewing.draws
                    ? Math.round(
                        (viewing.wins / (viewing.wins + viewing.losses + viewing.draws)) * 100
                      )
                    : 0}
                  %
                </strong>
                <span>Win rate</span>
                <small>{viewing.wins + viewing.losses + viewing.draws} games</small>
              </div>
            </div>
            {headToHead && <p className="muted">{headToHead}</p>}
            <div className="button-row">
              {relationship(viewing.id) === "friend" && (
                <button
                  className="btn btn-primary"
                  disabled={busyId === `challenge-${viewing.id}`}
                  onClick={() => void challenge(viewing)}
                >
                  ⚔️ Challenge {tcLabel(tc)}
                </button>
              )}
              <button className="btn" onClick={() => setViewing(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
