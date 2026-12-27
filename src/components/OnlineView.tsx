"use client";
import { toast } from "@/lib/toast";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import Board from "./Board";
import GameChat from "./GameChat";
import { fetchFriendsData } from "@/lib/friends";
import { CapturedRow, MoveList, capturedFromFen, formatClock } from "./shared";
import { useAccount } from "@/lib/account";
import { getSupabase, type OnlineGame } from "@/lib/supabase";
import { playSound } from "@/lib/sound";

const TIME_CONTROLS = [
  { minutes: 1, label: "Bullet 1", sub: "1 min" },
  { minutes: 3, label: "Bullet 3", sub: "3 min" },
  { minutes: 5, label: "Blitz 5", sub: "5 min" },
  { minutes: 10, label: "Rapid 10", sub: "10 min" },
];

type Phase = "lobby" | "searching" | "challenge" | "game";

function buildChess(movesText: string): Chess {
  const chess = new Chess();
  for (const san of movesText.split(" ").filter(Boolean)) {
    try {
      chess.move(san);
    } catch {
      break;
    }
  }
  return chess;
}

function tcLabel(minutes: number): string {
  return TIME_CONTROLS.find((t) => t.minutes === minutes)?.label ?? `${minutes} min`;
}

/** Can `color` possibly checkmate? (Flag vs bare king/minor is a draw.) */
function canMate(chess: Chess, color: "w" | "b"): boolean {
  let minors = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== color) continue;
      if (sq.type === "p" || sq.type === "r" || sq.type === "q") return true;
      if (sq.type === "b" || sq.type === "n") minors++;
    }
  }
  return minors >= 2;
}

export default function OnlineView({
  theme,
  sound,
  onSignIn,
  initialGameId,
  initialTc,
  autoFind = false,
}: {
  theme: string;
  sound: boolean;
  onSignIn: () => void;
  /** Game to open immediately (e.g. friend challenge sent/accepted). */
  initialGameId?: string | null;
  /** Time control preselected from the home dashboard (minutes). */
  initialTc?: number;
  /** Start matchmaking immediately on mount (home "Start Game"). */
  autoFind?: boolean;
}) {
  const account = useAccount();
  const profile = account.profile;
  const [phase, setPhase] = useState<Phase>("lobby");
  const [tc, setTc] = useState(() => {
    if (initialTc && TIME_CONTROLS.some((t) => t.minutes === initialTc)) return initialTc;
    try {
      const saved = Number(window.localStorage.getItem("chesssynth-online-tc"));
      if (TIME_CONTROLS.some((t) => t.minutes === saved)) return saved;
    } catch { /* ignore */ }
    return 5;
  });
  const [game, setGame] = useState<OnlineGame | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [searchStart, setSearchStart] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState("");
  const [confirmResign, setConfirmResign] = useState(false);
  const [rematchWaiting, setRematchWaiting] = useState(false);
  const [resumeGame, setResumeGame] = useState<OnlineGame | null>(null);
  const [pendingChallenges, setPendingChallenges] = useState<OnlineGame[]>([]);

  const gameRef = useRef<OnlineGame | null>(null);
  gameRef.current = game;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const flagSentRef = useRef<string>("");
  const finishSentRef = useRef<string>("");
  const prevMoveCountRef = useRef(0);
  const refreshedForRef = useRef<string>("");

  const myColor: "w" | "b" | null =
    game && profile
      ? game.white_id === profile.id
        ? "w"
        : game.black_id === profile.id
          ? "b"
          : null
      : null;
  const oppColor: "w" | "b" | null = myColor === "w" ? "b" : myColor === "b" ? "w" : null;

  const chess = useMemo(() => buildChess(game?.moves ?? ""), [game?.moves]);
  const moveList = useMemo(() => (game?.moves ?? "").split(" ").filter(Boolean), [game?.moves]);
  const lastMove = useMemo(() => {
    const h = chess.history({ verbose: true });
    const last = h[h.length - 1];
    return last ? { from: last.from, to: last.to } : null;
  }, [chess]);
  const captured = useMemo(() => capturedFromFen(game?.fen ?? new Chess().fen()), [game?.fen]);

  // Prefill challenge code from ?challenge=CODE links.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("challenge");
    if (code) setJoinCode(code.toUpperCase());
  }, []);

  // Offer to resume an unfinished game (e.g. after a refresh).
  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !profile || phase !== "lobby") return;
    let cancelled = false;
    supabase
      .from("online_games")
      .select("*")
      .eq("status", "active")
      .or(`white_id.eq.${profile.id},black_id.eq.${profile.id}`)
      .order("created_at", { ascending: false })
      .limit(1)
      .then(({ data }) => {
        if (!cancelled && data && data[0]) setResumeGame(data[0] as OnlineGame);
      });
    return () => {
      cancelled = true;
    };
  }, [profile, phase]);

  const enterGame = useCallback((g: OnlineGame) => {
    prevMoveCountRef.current = g.moves.split(" ").filter(Boolean).length;
    flagSentRef.current = "";
    finishSentRef.current = "";
    setConfirmResign(false);
    setRematchWaiting(false);
    setResumeGame(null);
    setGame(g);
    setPhase(g.status === "waiting" ? "challenge" : "game");
  }, []);

  const fetchGame = useCallback(async (id: string): Promise<OnlineGame | null> => {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data } = await supabase.from("online_games").select("*").eq("id", id).maybeSingle();
    return (data as OnlineGame) ?? null;
  }, []);

  // Open a specific game handed over from Friends (challenge sent/accepted).
  const openedInitialRef = useRef("");
  useEffect(() => {
    if (!initialGameId || !profile || openedInitialRef.current === initialGameId) return;
    openedInitialRef.current = initialGameId;
    void fetchGame(initialGameId).then((g) => {
      if (g) enterGame(g);
    });
  }, [initialGameId, profile, fetchGame, enterGame]);

  // Pending friend challenges in the lobby (incoming + outgoing).
  useEffect(() => {
    if (!profile || phase !== "lobby") return;
    let cancelled = false;
    const load = () =>
      fetchFriendsData(profile.id)
        .then((d) => {
          if (!cancelled) setPendingChallenges(d.challenges);
        })
        .catch(() => {
          if (!cancelled) setPendingChallenges([]);
        });
    void load();
    const poll = setInterval(load, 5000);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [profile, phase]);

  const acceptFriendChallenge = useCallback(
    async (g: OnlineGame) => {
      const supabase = getSupabase();
      if (!supabase) return;
      setBusy(true);
      const { data, error: rpcError } = await supabase.rpc("accept_friend_challenge", {
        p_game_id: g.id,
      });
      setBusy(false);
      if (rpcError) {
        setError(rpcError.message);
        return;
      }
      if (data) enterGame(data as OnlineGame);
    },
    [enterGame]
  );

  const declineFriendChallenge = useCallback(async (g: OnlineGame) => {
    const supabase = getSupabase();
    if (!supabase) return;
    await supabase
      .from("online_games")
      .update({ status: "finished", end_reason: "challenge declined" })
      .eq("id", g.id)
      .eq("status", "waiting");
    setPendingChallenges((prev) => prev.filter((c) => c.id !== g.id));
    if (gameRef.current?.id === g.id) {
      setGame(null);
      setPhase("lobby");
    }
  }, []);

  // Realtime updates for the current game (+ rematch inserts), with a
  // 2s polling fallback in case realtime is unavailable.
  const gameId = game?.id;
  useEffect(() => {
    if (!gameId) return;
    const supabase = getSupabase();
    if (!supabase) return;
    let cancelled = false;

    const apply = (g: OnlineGame) => {
      if (cancelled) return;
      setGame((prev) => {
        // Ignore stale polls that would rewind the position.
        if (prev && prev.id === g.id && prev.moves.length > g.moves.length && g.status !== "finished") {
          return prev;
        }
        return g;
      });
      if (g.status === "active" && phaseRef.current === "challenge") setPhase("game");
      if (g.status === "finished" && profile && g.rematch_request_by !== profile.id) {
        setRematchWaiting(false); // opponent declined (or hasn't asked)
      }
    };

    const channel = supabase
      .channel(`online-game-${gameId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "online_games", filter: `id=eq.${gameId}` },
        (payload) => apply(payload.new as OnlineGame)
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "online_games", filter: `rematch_of=eq.${gameId}` },
        (payload) => {
          const g = payload.new as OnlineGame;
          if (profile && (g.white_id === profile.id || g.black_id === profile.id)) enterGame(g);
        }
      )
      .subscribe();

    const poll = setInterval(async () => {
      const g = await fetchGame(gameId);
      if (g) apply(g);
      // Rematch created while we were looking at the finished game?
      if (g?.status === "finished" && profile) {
        const { data } = await supabase
          .from("online_games")
          .select("*")
          .eq("rematch_of", gameId)
          .or(`white_id.eq.${profile.id},black_id.eq.${profile.id}`)
          .order("created_at", { ascending: false })
          .limit(1);
        if (!cancelled && data && data[0]) enterGame(data[0] as OnlineGame);
      }
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [gameId, fetchGame, profile, enterGame]);

  // Clock ticker (also drives the searching elapsed timer).
  useEffect(() => {
    if (phase !== "game" && phase !== "searching" && phase !== "challenge") return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phase]);

  // Heartbeat so the opponent can see we're still here.
  useEffect(() => {
    if (!gameId || !profile || phase !== "game") return;
    const supabase = getSupabase();
    if (!supabase) return;
    const beat = () => {
      const g = gameRef.current;
      if (!g || g.status !== "active") return;
      const col = g.white_id === profile.id ? "white_last_seen" : "black_last_seen";
      void supabase
        .from("online_games")
        .update({ [col]: new Date().toISOString() })
        .eq("id", gameId);
    };
    beat();
    const t = setInterval(beat, 10000);
    return () => clearInterval(t);
  }, [gameId, profile, phase]);

  // Opponent-move sound + profile refresh when the game finishes.
  useEffect(() => {
    if (!game) return;
    const count = moveList.length;
    if (count > prevMoveCountRef.current && game.status === "active") {
      const lastMover: "w" | "b" = count % 2 === 1 ? "w" : "b";
      if (myColor && lastMover !== myColor) {
        playSound(chess.inCheck() ? "check" : "move", sound);
      }
    }
    prevMoveCountRef.current = count;
    if (game.status === "finished" && refreshedForRef.current !== game.id) {
      refreshedForRef.current = game.id;
      void account.refreshProfile();
      if (myColor && game.result) {
        const mine =
          game.result === "1/2-1/2" ? "draw" : (game.result === "1-0") === (myColor === "w") ? "win" : "loss";
        playSound(mine === "win" ? "win" : mine === "loss" ? "lose" : "draw", sound);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, moveList.length]);

  const remainingMs = useCallback(
    (color: "w" | "b", at: number): number => {
      if (!game) return 0;
      const base = color === "w" ? game.white_time_ms : game.black_time_ms;
      if (game.status !== "active") return base;
      const turn = moveList.length % 2 === 0 ? "w" : "b";
      if (turn !== color) return base;
      return base - (at - new Date(game.last_move_at).getTime());
    },
    [game, moveList.length]
  );

  const finishGame = useCallback(
    async (result: "1-0" | "0-1" | "1/2-1/2", reason: string, fen?: string, moves?: string) => {
      const supabase = getSupabase();
      const g = gameRef.current;
      if (!supabase || !g || g.status !== "active") return;
      if (finishSentRef.current === g.id) return;
      finishSentRef.current = g.id;
      const { data, error: rpcError } = await supabase.rpc("finish_online_game", {
        p_game_id: g.id,
        p_result: result,
        p_reason: reason,
        p_fen: fen ?? null,
        p_moves: moves ?? null,
      });
      if (rpcError) {
        finishSentRef.current = "";
        setError(rpcError.message);
        const fresh = await fetchGame(g.id);
        if (fresh) setGame(fresh);
        return;
      }
      if (data) setGame(data as OnlineGame);
    },
    [fetchGame]
  );

  // Flag fall: side to move runs out of time.
  useEffect(() => {
    if (!game || game.status !== "active" || phase !== "game") return;
    const turn: "w" | "b" = moveList.length % 2 === 0 ? "w" : "b";
    if (remainingMs(turn, now) > 0) return;
    const key = `${game.id}:${moveList.length}`;
    if (flagSentRef.current === key) return;
    flagSentRef.current = key;
    const winner: "w" | "b" = turn === "w" ? "b" : "w";
    if (!canMate(chess, winner)) {
      void finishGame("1/2-1/2", "timeout vs insufficient material");
    } else {
      void finishGame(winner === "w" ? "1-0" : "0-1", "timeout");
    }
  }, [game, phase, now, moveList.length, remainingMs, chess, finishGame]);

  // ---------------------------------------------------------- matchmaking

  const findGame = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !profile) return;
    setError("");
    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("match_or_queue", { p_time_control: tc });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    if (data?.status === "matched" && data.game_id) {
      const g = await fetchGame(data.game_id);
      if (g) enterGame(g);
      return;
    }
    setSearchStart(Date.now());
    setNow(Date.now());
    setPhase("searching");
  }, [profile, tc, fetchGame, enterGame]);

  // While searching, re-ask the server: it returns our game as soon as
  // someone matches us, and matches us with a later arrival if needed.
  useEffect(() => {
    if (phase !== "searching") return;
    const supabase = getSupabase();
    if (!supabase) return;
    let cancelled = false;
    const poll = setInterval(async () => {
      const { data } = await supabase.rpc("match_or_queue", { p_time_control: tc });
      if (cancelled) return;
      if (data?.status === "matched" && data.game_id) {
        const g = await fetchGame(data.game_id);
        if (!cancelled && g) enterGame(g);
      }
    }, 2500);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [phase, tc, fetchGame, enterGame]);

  // Remember the chosen time control for next time / home dashboard.
  useEffect(() => {
    try { window.localStorage.setItem("chesssynth-online-tc", String(tc)); } catch { /* ignore */ }
  }, [tc]);

  // Home dashboard "Start Game": jump straight into matchmaking once.
  const autoFindDoneRef = useRef(false);
  useEffect(() => {
    if (!autoFind || autoFindDoneRef.current || !profile || phase !== "lobby") return;
    autoFindDoneRef.current = true;
    void findGame();
  }, [autoFind, profile, phase, findGame]);

  const cancelSearch = useCallback(async () => {
    const supabase = getSupabase();
    if (supabase && profile) {
      await supabase.from("matchmaking").delete().eq("user_id", profile.id);
    }
    setPhase("lobby");
  }, [profile]);

  // Clean up the queue entry if the view unmounts mid-search.
  useEffect(() => {
    return () => {
      const supabase = getSupabase();
      if (supabase && profile && phaseRef.current === "searching") {
        void supabase.from("matchmaking").delete().eq("user_id", profile.id);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ------------------------------------------------------------ challenge

  const createChallenge = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !profile) return;
    setError("");
    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("create_challenge", { p_time_control: tc });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    if (data) enterGame(data as OnlineGame);
  }, [profile, tc, enterGame]);

  const joinChallenge = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !profile || !joinCode.trim()) return;
    setError("");
    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("join_challenge", {
      p_code: joinCode.trim().toUpperCase(),
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    if (data) enterGame(data as OnlineGame);
  }, [profile, joinCode, enterGame]);

  const cancelChallenge = useCallback(async () => {
    const supabase = getSupabase();
    const g = gameRef.current;
    if (supabase && g && g.status === "waiting") {
      await supabase
        .from("online_games")
        .update({ status: "finished", end_reason: "cancelled" })
        .eq("id", g.id)
        .eq("status", "waiting");
    }
    setGame(null);
    setPhase("lobby");
  }, []);

  const copyText = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text); toast("Copied — send it to your opponent");
      setCopied(label);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      setCopied("");
    }
  }, []);

  // ---------------------------------------------------------------- moves

  const handleMove = useCallback(
    (from: string, to: string, promotion?: string): boolean => {
      const supabase = getSupabase();
      const g = gameRef.current;
      if (!supabase || !g || !profile || g.status !== "active") return false;
      const color: "w" | "b" | null =
        g.white_id === profile.id ? "w" : g.black_id === profile.id ? "b" : null;
      if (!color) return false;
      const board = buildChess(g.moves);
      if (board.turn() !== color) return false;

      const elapsed = Date.now() - new Date(g.last_move_at).getTime();
      const myRemaining = (color === "w" ? g.white_time_ms : g.black_time_ms) - elapsed;
      if (myRemaining <= 0) return false; // flagged; the flag effect finishes it

      let move;
      try {
        move = board.move({ from, to, promotion: promotion ?? "q" });
      } catch {
        return false;
      }
      if (!move) return false;

      const newMoves = g.moves ? `${g.moves} ${move.san}` : move.san;
      const newFen = board.fen();
      playSound(
        board.inCheck() ? "check" : move.captured ? "capture" : move.promotion ? "promote" : "move",
        sound
      );

      // Optimistic local update; server row replaces it on return.
      setGame({
        ...g,
        fen: newFen,
        moves: newMoves,
        white_time_ms: color === "w" ? myRemaining : g.white_time_ms,
        black_time_ms: color === "b" ? myRemaining : g.black_time_ms,
        last_move_at: new Date().toISOString(),
        draw_offer_by: null,
      });

      void (async () => {
        const { data, error: updError } = await supabase
          .from("online_games")
          .update({
            fen: newFen,
            moves: newMoves,
            white_time_ms: color === "w" ? Math.round(myRemaining) : g.white_time_ms,
            black_time_ms: color === "b" ? Math.round(myRemaining) : g.black_time_ms,
            last_move_at: new Date().toISOString(),
            draw_offer_by: null,
            [color === "w" ? "white_last_seen" : "black_last_seen"]: new Date().toISOString(),
          })
          .eq("id", g.id)
          .eq("fen", g.fen) // only if nobody else moved first
          .eq("status", "active")
          .select("*")
          .maybeSingle();
        if (updError || !data) {
          const fresh = await fetchGame(g.id);
          if (fresh) setGame(fresh);
          return;
        }
        setGame(data as OnlineGame);

        // Game-ending move? Finish (and rate) it server-side, once.
        if (board.isCheckmate()) {
          await finishGame(color === "w" ? "1-0" : "0-1", "checkmate", newFen, newMoves);
        } else if (board.isStalemate()) {
          await finishGame("1/2-1/2", "stalemate", newFen, newMoves);
        } else if (board.isThreefoldRepetition()) {
          await finishGame("1/2-1/2", "threefold repetition", newFen, newMoves);
        } else if (board.isInsufficientMaterial()) {
          await finishGame("1/2-1/2", "insufficient material", newFen, newMoves);
        } else if (board.isDraw()) {
          await finishGame("1/2-1/2", "fifty-move rule", newFen, newMoves);
        }
      })();
      return true;
    },
    [profile, sound, fetchGame, finishGame]
  );

  const resign = useCallback(async () => {
    if (!game || !myColor) return;
    setConfirmResign(false);
    await finishGame(myColor === "w" ? "0-1" : "1-0", "resignation");
  }, [game, myColor, finishGame]);

  const offerDraw = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !game || !profile) return;
    const { data } = await supabase
      .from("online_games")
      .update({ draw_offer_by: profile.id })
      .eq("id", game.id)
      .eq("status", "active")
      .select("*")
      .maybeSingle();
    if (data) setGame(data as OnlineGame);
  }, [game, profile]);

  const declineDraw = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !game) return;
    const { data } = await supabase
      .from("online_games")
      .update({ draw_offer_by: null })
      .eq("id", game.id)
      .select("*")
      .maybeSingle();
    if (data) setGame(data as OnlineGame);
  }, [game]);

  const requestRematch = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !game) return;
    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("request_rematch", { p_game_id: game.id });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    if (data?.status === "created" && data.game_id) {
      const g = await fetchGame(data.game_id);
      if (g) enterGame(g);
    } else {
      setRematchWaiting(true);
    }
  }, [game, fetchGame, enterGame]);

  const declineRematch = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !game) return;
    const { data } = await supabase
      .from("online_games")
      .update({ rematch_request_by: null })
      .eq("id", game.id)
      .select("*")
      .maybeSingle();
    if (data) setGame(data as OnlineGame);
  }, [game]);

  const backToLobby = useCallback(() => {
    setGame(null);
    setPhase("lobby");
    setError("");
    setConfirmResign(false);
    setRematchWaiting(false);
  }, []);

  // ------------------------------------------------------------------ UI

  if (!account.configured) {
    return (
      <div className="panel-card">
        <h2>🌐 Play Online</h2>
        <p className="muted">
          Online play needs accounts switched on (Supabase env vars). Until then, play the
          computer and solve puzzles in guest mode.
        </p>
      </div>
    );
  }
  if (account.loading) {
    return (
      <div className="panel-card">
        <h2>🌐 Play Online</h2>
        <p className="muted">Loading your account…</p>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="panel-card">
        <h2>🌐 Play Online</h2>
        <p className="muted">
          Rated games against real people — this is where your Elo is earned. Sign in to
          find a game or challenge a friend.
        </p>
        <button className="btn btn-primary btn-big" onClick={onSignIn}>
          Sign in to play online
        </button>
      </div>
    );
  }

  if (phase === "lobby") {
    return (
      <div className="online-lobby">
        <div className="side-panel">
          <h2>🌐 Play Online</h2>
          <p className="muted">
            {profile.username} · rating <strong>{profile.rating}</strong> ·{" "}
            {profile.wins}W {profile.losses}L {profile.draws}D. Rated games vs real
            people — Elo moves here, never vs the computer.
          </p>

          {resumeGame && (
            <div className="message">
              You have an unfinished {tcLabel(resumeGame.time_control)} game vs{" "}
              {resumeGame.white_id === profile.id ? resumeGame.black_name : resumeGame.white_name}.{" "}
              <button className="btn btn-primary btn-small" onClick={() => enterGame(resumeGame)}>
                Resume game
              </button>
            </div>
          )}

          {pendingChallenges.map((g) => {
            const oppName = g.white_id === profile.id ? g.black_name : g.white_name;
            const oppRating = g.white_id === profile.id ? g.black_rating : g.white_rating;
            const incoming = g.invited_id === profile.id;
            return (
              <div className="message" key={g.id}>
                ⚔️{" "}
                {incoming ? (
                  <>
                    <strong>{oppName}</strong> ({oppRating ?? "?"}) challenged you ·{" "}
                    {tcLabel(g.time_control)} rated.{" "}
                    <button
                      className="btn btn-primary btn-small"
                      disabled={busy}
                      onClick={() => void acceptFriendChallenge(g)}
                    >
                      Accept &amp; play
                    </button>{" "}
                    <button className="btn btn-small" onClick={() => void declineFriendChallenge(g)}>
                      Decline
                    </button>
                  </>
                ) : (
                  <>
                    Waiting for <strong>{oppName}</strong> to accept your{" "}
                    {tcLabel(g.time_control)} challenge…{" "}
                    <button className="btn btn-small" onClick={() => enterGame(g)}>
                      Open
                    </button>{" "}
                    <button className="btn btn-small" onClick={() => void declineFriendChallenge(g)}>
                      Cancel
                    </button>
                  </>
                )}
              </div>
            );
          })}

          <span className="field-label">Time control</span>
          <div className="chip-row">
            {TIME_CONTROLS.map((t) => (
              <button
                key={t.minutes}
                className={`chip ${tc === t.minutes ? "active" : ""}`}
                onClick={() => setTc(t.minutes)}
              >
                {t.label}
                <span className="chip-sub">{t.sub} · rated</span>
              </button>
            ))}
          </div>

          <button className="btn btn-primary btn-big online-find" disabled={busy} onClick={() => void findGame()}>
            {busy ? "Searching…" : `▶ Find ${tcLabel(tc)} game`}
          </button>

          <div className="online-divider">or play a friend</div>

          <div className="button-row">
            <button className="btn" disabled={busy} onClick={() => void createChallenge()}>
              🔗 Create challenge link
            </button>
          </div>
          <div className="fen-row">
            <input
              className="text-input online-code-input"
              placeholder="Enter challenge code"
              value={joinCode}
              maxLength={6}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && void joinChallenge()}
            />
            <button className="btn" disabled={busy || joinCode.trim().length < 4} onClick={() => void joinChallenge()}>
              Join game
            </button>
          </div>
          {error && <p className="auth-message">{error}</p>}
        </div>
      </div>
    );
  }

  if (phase === "searching") {
    const elapsed = Math.max(0, Math.floor((now - searchStart) / 1000));
    return (
      <div className="panel-card online-searching">
        <div className="spinner" aria-label="Searching" />
        <h2>Finding a {tcLabel(tc)} opponent…</h2>
        <p className="muted">
          {profile.username} ({profile.rating}) · searching for {elapsed}s. The first
          player waiting at this time control gets matched.
        </p>
        <button className="btn btn-danger" onClick={() => void cancelSearch()}>
          Cancel search
        </button>
        {error && <p className="auth-message">{error}</p>}
      </div>
    );
  }

  if (!game || !myColor || !oppColor) {
    return (
      <div className="panel-card">
        <h2>🌐 Play Online</h2>
        <p className="muted">Loading game…</p>
        <button className="btn" onClick={backToLobby}>
          Back to lobby
        </button>
      </div>
    );
  }

  if (phase === "challenge" && game.status === "waiting" && game.invited_id) {
    const oppName = myColor === "w" ? game.black_name : game.white_name;
    const oppRating = myColor === "w" ? game.black_rating : game.white_rating;
    const incoming = game.invited_id === profile.id;
    return (
      <div className="panel-card online-searching">
        <div className="spinner" aria-label="Waiting" />
        <h2>{incoming ? `⚔️ ${oppName ?? "A friend"} challenged you!` : `Waiting for ${oppName ?? "your friend"}…`}</h2>
        <p className="muted">
          {tcLabel(game.time_control)} rated game vs {oppName ?? "friend"} ({oppRating ?? "?"}).
          You play {myColor === "w" ? "White ♔" : "Black ♚"}.
          {incoming
            ? " Accept to start the clocks."
            : " They'll see the challenge in Friends / Play Online — the game starts when they accept."}
        </p>
        <div className="button-row online-center-row">
          {incoming && (
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void acceptFriendChallenge(game)}
            >
              Accept &amp; play
            </button>
          )}
          <button className="btn btn-danger" onClick={() => void declineFriendChallenge(game)}>
            {incoming ? "Decline challenge" : "Cancel challenge"}
          </button>
          <button className="btn" onClick={backToLobby}>
            Back to lobby
          </button>
        </div>
        {error && <p className="auth-message">{error}</p>}
      </div>
    );
  }

  if (phase === "challenge" && game.status === "waiting") {
    const link = `${window.location.origin}${window.location.pathname}?challenge=${game.challenge_code}`;
    return (
      <div className="panel-card online-searching">
        <div className="spinner" aria-label="Waiting" />
        <h2>Waiting for your friend…</h2>
        <p className="muted">
          {tcLabel(game.time_control)} rated game. You play{" "}
          {myColor === "w" ? "White ♔" : "Black ♚"}. Send them this code or link — the
          game starts the moment they join.
        </p>
        <div className="challenge-code">{game.challenge_code}</div>
        <div className="button-row online-center-row">
          <button className="btn btn-primary" onClick={() => void copyText(link, "link")}>
            {copied === "link" ? "Link copied ✓" : "Copy invite link"}
          </button>
          <button className="btn" onClick={() => void copyText(game.challenge_code ?? "", "code")}>
            {copied === "code" ? "Code copied ✓" : "Copy code"}
          </button>
          <button className="btn btn-danger" onClick={() => void cancelChallenge()}>
            Cancel challenge
          </button>
        </div>
      </div>
    );
  }

  // Live / finished game.
  const turn: "w" | "b" = moveList.length % 2 === 0 ? "w" : "b";
  const myName = myColor === "w" ? game.white_name : game.black_name;
  const oppName = myColor === "w" ? game.black_name : game.white_name;
  const myRating = myColor === "w" ? game.white_rating : game.black_rating;
  const oppRating = myColor === "w" ? game.black_rating : game.white_rating;
  const oppLastSeen = new Date(myColor === "w" ? game.black_last_seen : game.white_last_seen).getTime();
  const oppAwaySec = Math.floor((now - oppLastSeen) / 1000);
  const oppDisconnected = game.status === "active" && oppAwaySec > 25;
  const drawOfferedToMe = game.status === "active" && game.draw_offer_by && game.draw_offer_by !== profile.id;
  const drawOfferedByMe = game.status === "active" && game.draw_offer_by === profile.id;
  const rematchOfferedToMe =
    game.status === "finished" && game.rematch_request_by && game.rematch_request_by !== profile.id;
  const myChange = myColor === "w" ? game.white_rating_change : game.black_rating_change;
  const resultTitle =
    game.status !== "finished" || !game.result
      ? ""
      : game.result === "1/2-1/2"
        ? "Draw"
        : (game.result === "1-0") === (myColor === "w")
          ? "You win! 🎉"
          : "You lost";

  const playerBar = (color: "w" | "b") => {
    const isMe = color === myColor;
    const ms = remainingMs(color, now);
    const capturedPieces = color === "w" ? captured.byWhite : captured.byBlack;
    const advantage = color === "w" ? captured.diff : -captured.diff;
    return (
      <div className="player-bar">
        <div className="player-info">
          <span className="avatar">{isMe ? "👤" : "♞"}</span>
          <span>
            <span className="player-name">
              {(isMe ? myName : oppName) ?? "Opponent"} ({(isMe ? myRating : oppRating) ?? "?"})
              {isMe ? " · you" : ""}
            </span>
            <br />
            <CapturedRow pieces={capturedPieces} color={color === "w" ? "b" : "w"} advantage={advantage} />
          </span>
        </div>
        <span
          className={`clock ${game.status === "active" && turn === color ? "active" : ""} ${ms < 20000 ? "low" : ""}`}
        >
          {formatClock(Math.max(0, ms))}
        </span>
      </div>
    );
  };

  return (
    <div className="play-layout">
      <div className="board-column">
        {playerBar(oppColor)}
        <Board
          fen={game.fen}
          orientation={myColor}
          interactive={game.status === "active" ? myColor : null}
          allowPremove
          onMove={handleMove}
          lastMove={lastMove}
          theme={theme}
          onIllegal={() => playSound("illegal", sound)}
        />
        {playerBar(myColor)}
      </div>

      <div className="side-panel">
        <h2>
          {tcLabel(game.time_control)} · rated
        </h2>
        {game.status === "active" && (
          <p className="muted">
            {turn === myColor ? "Your move." : `Waiting for ${oppName ?? "opponent"}… you can premove (tap piece, then square; right-click cancels).`}
            {chess.inCheck() ? " Check!" : ""}
          </p>
        )}

        {oppDisconnected && (
          <div className="message">
            ⚠️ {oppName ?? "Opponent"} disconnected ({oppAwaySec}s ago). Their clock keeps
            running.
            {oppAwaySec > 60 && (
              <>
                {" "}
                <button
                  className="btn btn-primary btn-small"
                  onClick={() =>
                    void finishGame(myColor === "w" ? "1-0" : "0-1", "opponent disconnected")
                  }
                >
                  Claim win
                </button>
              </>
            )}
          </div>
        )}

        {drawOfferedToMe && (
          <div className="message">
            🤝 {oppName ?? "Opponent"} offers a draw.{" "}
            <button
              className="btn btn-primary btn-small"
              onClick={() => void finishGame("1/2-1/2", "draw agreement")}
            >
              Accept
            </button>{" "}
            <button className="btn btn-small" onClick={() => void declineDraw()}>
              Decline
            </button>
          </div>
        )}
        {drawOfferedByMe && (
          <p className="muted">
            Draw offered — waiting for {oppName ?? "opponent"}.{" "}
            <button className="link-button" onClick={() => void declineDraw()}>
              Cancel offer
            </button>
          </p>
        )}

        {game.status === "finished" && (
          <div className="online-result">
            <h3>{resultTitle || "Game over"}</h3>
            <p className="result-detail">
              {game.result ?? ""} {game.end_reason ? `· ${game.end_reason}` : ""}
              {myChange !== null && myChange !== undefined && (
                <>
                  {" "}· rating {myChange >= 0 ? "+" : ""}
                  {myChange} → {(myRating ?? profile.rating) + myChange}
                </>
              )}
            </p>
            {rematchOfferedToMe && !rematchWaiting && (
              <div className="message">
                🔁 {oppName ?? "Opponent"} wants a rematch (colours swap).{" "}
                <button className="btn btn-primary btn-small" disabled={busy} onClick={() => void requestRematch()}>
                  Accept rematch
                </button>{" "}
                <button className="btn btn-small" onClick={() => void declineRematch()}>
                  Decline
                </button>
              </div>
            )}
            <div className="button-row">
              {!rematchOfferedToMe && (
                <button className="btn btn-primary" disabled={busy || rematchWaiting} onClick={() => void requestRematch()}>
                  {rematchWaiting ? "Rematch requested…" : "🔁 Rematch"}
                </button>
              )}
              <button className="btn" onClick={backToLobby}>
                New game
              </button>
            </div>
            {rematchWaiting && <p className="muted">Waiting for {oppName ?? "opponent"} to accept…</p>}
          </div>
        )}

        {game.status === "active" && (
          <div className="button-row">
            <button className="btn" disabled={Boolean(drawOfferedByMe)} onClick={() => void offerDraw()}>
              🤝 Offer draw
            </button>
            {confirmResign ? (
              <>
                <button className="btn btn-danger" onClick={() => void resign()}>
                  Confirm resign
                </button>
                <button className="btn btn-ghost" onClick={() => setConfirmResign(false)}>
                  Keep playing
                </button>
              </>
            ) : (
              <button className="btn btn-danger" onClick={() => setConfirmResign(true)}>
                🏳️ Resign
              </button>
            )}
          </div>
        )}

        {error && <p className="auth-message">{error}</p>}
        <span className="field-label">Moves</span>
        <MoveList moves={moveList} activePly={moveList.length - 1} />
        <GameChat gameId={game.id} opponentName={oppName ?? "opponent"} />
      </div>
    </div>
  );
}
