-- ChessSynth online multiplayer schema (phase 2).
-- Run AFTER supabase/schema.sql, once, in the Supabase SQL editor.
-- Idempotent: safe to re-run.
--
-- Adds:
--   matchmaking    - queue of players looking for a rated game
--   online_games   - live games (matchmade, challenge-link, rematches)
--   RPCs (security definer, authenticated only):
--     match_or_queue(tc)          match oldest waiter or join the queue
--     create_challenge(tc)        waiting game with a shareable code
--     join_challenge(code)        take the empty seat, game goes active
--     finish_online_game(...)     finish once + Elo K=32 for BOTH players
--     request_rematch(game_id)    both agree -> new game, colours swapped
--
-- Ratings: bot games stay unrated; only online games move `profiles.rating`,
-- and only inside finish_online_game, guarded by the active -> finished
-- transition so it can never be applied twice.

-- ---------------------------------------------------------------- tables

create table if not exists public.matchmaking (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  username text not null,
  rating integer not null default 1200,
  time_control integer not null check (time_control in (1, 3, 5, 10)),
  created_at timestamptz not null default now()
);

create table if not exists public.online_games (
  id uuid primary key default gen_random_uuid(),
  white_id uuid references public.profiles (id) on delete set null,
  black_id uuid references public.profiles (id) on delete set null,
  white_name text,
  black_name text,
  white_rating integer,
  black_rating integer,
  time_control integer not null check (time_control in (1, 3, 5, 10)),
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  -- Space-separated SAN move list, e.g. 'e4 e5 Nf3 Nc6'. The client
  -- replays it with chess.js (keeps repetition / fifty-move detection).
  moves text not null default '',
  status text not null default 'waiting' check (status in ('waiting', 'active', 'finished')),
  result text check (result in ('1-0', '0-1', '1/2-1/2')),
  winner_id uuid references public.profiles (id) on delete set null,
  end_reason text,
  white_time_ms bigint not null,
  black_time_ms bigint not null,
  last_move_at timestamptz not null default now(),
  draw_offer_by uuid references public.profiles (id) on delete set null,
  challenge_code text unique,
  rematch_of uuid references public.online_games (id) on delete set null,
  rematch_request_by uuid references public.profiles (id) on delete set null,
  white_rating_change integer,
  black_rating_change integer,
  white_last_seen timestamptz not null default now(),
  black_last_seen timestamptz not null default now(),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists matchmaking_queue_idx
  on public.matchmaking (time_control, created_at);
create index if not exists online_games_white_idx
  on public.online_games (white_id, created_at desc);
create index if not exists online_games_black_idx
  on public.online_games (black_id, created_at desc);
create index if not exists online_games_status_idx
  on public.online_games (status, created_at desc);

-- ------------------------------------------------------------------- RLS

alter table public.matchmaking enable row level security;
alter table public.online_games enable row level security;

-- Queue: any signed-in player can see who's waiting (matchmaking UI),
-- but you can only enqueue / update / remove yourself.
drop policy if exists "matchmaking authenticated read" on public.matchmaking;
create policy "matchmaking authenticated read"
  on public.matchmaking for select
  to authenticated
  using (true);

drop policy if exists "matchmaking own insert" on public.matchmaking;
create policy "matchmaking own insert"
  on public.matchmaking for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "matchmaking own update" on public.matchmaking;
create policy "matchmaking own update"
  on public.matchmaking for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "matchmaking own delete" on public.matchmaking;
create policy "matchmaking own delete"
  on public.matchmaking for delete
  to authenticated
  using (auth.uid() = user_id);

-- Games: readable by signed-in users (join-by-code + spectating),
-- created only with yourself in a seat, updated only by a participant.
-- NOTE (v1): a participant could in theory write fen/clocks directly;
-- rating fields are only ever *applied* by finish_online_game below.
drop policy if exists "online games authenticated read" on public.online_games;
create policy "online games authenticated read"
  on public.online_games for select
  to authenticated
  using (true);

drop policy if exists "online games participant insert" on public.online_games;
create policy "online games participant insert"
  on public.online_games for insert
  to authenticated
  with check (auth.uid() = white_id or auth.uid() = black_id);

drop policy if exists "online games participant update" on public.online_games;
create policy "online games participant update"
  on public.online_games for update
  to authenticated
  using (auth.uid() = white_id or auth.uid() = black_id)
  with check (auth.uid() = white_id or auth.uid() = black_id);

-- -------------------------------------------------------------- realtime

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'online_games'
  ) then
    alter publication supabase_realtime add table public.online_games;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'matchmaking'
  ) then
    alter publication supabase_realtime add table public.matchmaking;
  end if;
exception when undefined_object then
  -- No supabase_realtime publication (plain Postgres): clients poll instead.
  null;
end $$;

-- ------------------------------------------------------------------ RPCs

-- Matchmaking: if someone is already waiting at this time control, pair
-- with the OLDEST waiter (random colours) and create the game; otherwise
-- join the queue. Safe to call repeatedly while searching: it first
-- returns any fresh active game of yours (created by your opponent's call).
create or replace function public.match_or_queue(p_time_control integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_profile public.profiles%rowtype;
  opp public.matchmaking%rowtype;
  existing public.online_games%rowtype;
  game public.online_games%rowtype;
  i_am_white boolean;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_time_control not in (1, 3, 5, 10) then raise exception 'bad time control'; end if;
  select * into my_profile from public.profiles where id = me;
  if not found then raise exception 'profile not found'; end if;

  -- Already matched (opponent's call created the game)?
  select * into existing from public.online_games
   where status = 'active'
     and (white_id = me or black_id = me)
     and created_at > now() - interval '10 minutes'
   order by created_at desc
   limit 1;
  if found then
    delete from public.matchmaking where user_id = me;
    return jsonb_build_object('status', 'matched', 'game_id', existing.id);
  end if;

  -- Drop stale queue entries (closed tabs etc.).
  delete from public.matchmaking where created_at < now() - interval '5 minutes';

  select * into opp from public.matchmaking
   where time_control = p_time_control and user_id <> me
   order by created_at asc
   limit 1
   for update skip locked;

  if found then
    delete from public.matchmaking where user_id in (me, opp.user_id);
    i_am_white := random() < 0.5;
    insert into public.online_games (
      white_id, black_id, white_name, black_name, white_rating, black_rating,
      time_control, status, white_time_ms, black_time_ms, last_move_at
    ) values (
      case when i_am_white then me else opp.user_id end,
      case when i_am_white then opp.user_id else me end,
      case when i_am_white then my_profile.username else opp.username end,
      case when i_am_white then opp.username else my_profile.username end,
      case when i_am_white then my_profile.rating else opp.rating end,
      case when i_am_white then opp.rating else my_profile.rating end,
      p_time_control, 'active',
      p_time_control * 60000, p_time_control * 60000, now()
    ) returning * into game;
    return jsonb_build_object('status', 'matched', 'game_id', game.id);
  end if;

  insert into public.matchmaking (user_id, username, rating, time_control)
  values (me, my_profile.username, my_profile.rating, p_time_control)
  on conflict (user_id) do update
    set username = excluded.username,
        rating = excluded.rating,
        time_control = excluded.time_control,
        created_at = case
          when public.matchmaking.time_control = excluded.time_control
          then public.matchmaking.created_at else now() end;
  return jsonb_build_object('status', 'waiting');
end;
$$;

-- Challenge a friend: create a waiting game with a short shareable code.
-- Creator gets a random colour; the friend takes the empty seat.
create or replace function public.create_challenge(p_time_control integer)
returns public.online_games
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_profile public.profiles%rowtype;
  game public.online_games%rowtype;
  code text;
  i_am_white boolean := random() < 0.5;
  attempt integer := 0;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_time_control not in (1, 3, 5, 10) then raise exception 'bad time control'; end if;
  select * into my_profile from public.profiles where id = me;
  if not found then raise exception 'profile not found'; end if;

  loop
    attempt := attempt + 1;
    code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    begin
      insert into public.online_games (
        white_id, black_id, white_name, black_name, white_rating, black_rating,
        time_control, status, white_time_ms, black_time_ms, challenge_code
      ) values (
        case when i_am_white then me end,
        case when i_am_white then null else me end,
        case when i_am_white then my_profile.username end,
        case when i_am_white then null else my_profile.username end,
        case when i_am_white then my_profile.rating end,
        case when i_am_white then null else my_profile.rating end,
        p_time_control, 'waiting',
        p_time_control * 60000, p_time_control * 60000, code
      ) returning * into game;
      return game;
    exception when unique_violation then
      if attempt >= 10 then raise; end if;
    end;
  end loop;
end;
$$;

create or replace function public.join_challenge(p_code text)
returns public.online_games
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_profile public.profiles%rowtype;
  game public.online_games%rowtype;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into my_profile from public.profiles where id = me;
  if not found then raise exception 'profile not found'; end if;

  select * into game from public.online_games
   where challenge_code = upper(trim(p_code)) and status = 'waiting'
   for update;
  if not found then raise exception 'challenge not found or already started'; end if;
  if game.white_id = me or game.black_id = me then
    raise exception 'you cannot join your own challenge';
  end if;

  update public.online_games set
    white_id     = coalesce(white_id, me),
    black_id     = coalesce(black_id, me),
    white_name   = coalesce(white_name, my_profile.username),
    black_name   = coalesce(black_name, my_profile.username),
    white_rating = coalesce(white_rating, my_profile.rating),
    black_rating = coalesce(black_rating, my_profile.rating),
    status = 'active',
    last_move_at = now(),
    white_last_seen = now(),
    black_last_seen = now()
  where id = game.id
  returning * into game;
  return game;
end;
$$;

-- Finish a game exactly once and apply Elo (K=32) to BOTH players,
-- update W/L/D, and write a history row for each player.
-- Idempotent: if the game is already finished, returns it unchanged.
-- p_fen / p_moves let the mover store the final position atomically
-- (checkmate move) in the same call.
create or replace function public.finish_online_game(
  p_game_id uuid,
  p_result text,
  p_reason text default '',
  p_fen text default null,
  p_moves text default null
)
returns public.online_games
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  game public.online_games%rowtype;
  white_score numeric;
  expected_white numeric;
  white_change integer;
  black_change integer;
  tc_label text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_result not in ('1-0', '0-1', '1/2-1/2') then raise exception 'bad result'; end if;

  select * into game from public.online_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if game.white_id is distinct from me and game.black_id is distinct from me then
    raise exception 'not a player in this game';
  end if;
  if game.status = 'finished' then
    return game; -- already rated; never apply Elo twice
  end if;
  if game.status <> 'active' or game.white_id is null or game.black_id is null then
    raise exception 'game is not active';
  end if;

  white_score := case p_result when '1-0' then 1 when '0-1' then 0 else 0.5 end;
  expected_white := 1 / (1 + power(10, (coalesce(game.black_rating, 1200) - coalesce(game.white_rating, 1200)) / 400.0));
  white_change := round(32 * (white_score - expected_white));
  black_change := round(32 * ((1 - white_score) - (1 - expected_white)));

  update public.online_games set
    status = 'finished',
    result = p_result,
    winner_id = case p_result when '1-0' then white_id when '0-1' then black_id else null end,
    end_reason = nullif(p_reason, ''),
    fen = coalesce(p_fen, fen),
    moves = coalesce(p_moves, moves),
    draw_offer_by = null,
    white_rating_change = white_change,
    black_rating_change = black_change,
    finished_at = now()
  where id = game.id and status = 'active'
  returning * into game;
  if not found then
    -- Lost the race: someone else finished it first; return their result.
    select * into game from public.online_games where id = p_game_id;
    return game;
  end if;

  update public.profiles set
    rating = greatest(100, rating + white_change),
    wins   = wins   + case when p_result = '1-0' then 1 else 0 end,
    losses = losses + case when p_result = '0-1' then 1 else 0 end,
    draws  = draws  + case when p_result = '1/2-1/2' then 1 else 0 end
  where id = game.white_id;

  update public.profiles set
    rating = greatest(100, rating + black_change),
    wins   = wins   + case when p_result = '0-1' then 1 else 0 end,
    losses = losses + case when p_result = '1-0' then 1 else 0 end,
    draws  = draws  + case when p_result = '1/2-1/2' then 1 else 0 end
  where id = game.black_id;

  tc_label := case game.time_control
    when 1 then 'Bullet 1' when 3 then 'Bullet 3'
    when 5 then 'Blitz 5' when 10 then 'Rapid 10'
    else game.time_control || ' min' end;

  insert into public.games (user_id, opponent, opponent_rating, result, color, time_control, moves_pgn, rating_change)
  values
    (game.white_id, coalesce(game.black_name, 'Opponent'), coalesce(game.black_rating, 1200),
     case p_result when '1-0' then 'win' when '0-1' then 'loss' else 'draw' end,
     'w', tc_label, game.moves, white_change),
    (game.black_id, coalesce(game.white_name, 'Opponent'), coalesce(game.white_rating, 1200),
     case p_result when '0-1' then 'win' when '1-0' then 'loss' else 'draw' end,
     'b', tc_label, game.moves, black_change);

  return game;
end;
$$;

-- Rematch: first caller records the request; when the opponent also
-- calls, a new game is created with colours swapped.
create or replace function public.request_rematch(p_game_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  game public.online_games%rowtype;
  new_game public.online_games%rowtype;
  white_profile public.profiles%rowtype;
  black_profile public.profiles%rowtype;
begin
  if me is null then raise exception 'not signed in'; end if;

  -- Already created (opponent accepted first)?
  select * into new_game from public.online_games
   where rematch_of = p_game_id and (white_id = me or black_id = me)
   order by created_at desc limit 1;
  if found then
    return jsonb_build_object('status', 'created', 'game_id', new_game.id);
  end if;

  select * into game from public.online_games where id = p_game_id for update;
  if not found then raise exception 'game not found'; end if;
  if game.white_id is distinct from me and game.black_id is distinct from me then
    raise exception 'not a player in this game';
  end if;
  if game.status <> 'finished' then raise exception 'game is not finished'; end if;

  if game.rematch_request_by is null or game.rematch_request_by = me then
    update public.online_games set rematch_request_by = me where id = game.id;
    return jsonb_build_object('status', 'waiting');
  end if;

  -- Opponent already asked: accept -> new game, colours swapped,
  -- fresh ratings snapshot from profiles.
  select * into white_profile from public.profiles where id = game.black_id;
  select * into black_profile from public.profiles where id = game.white_id;
  insert into public.online_games (
    white_id, black_id, white_name, black_name, white_rating, black_rating,
    time_control, status, white_time_ms, black_time_ms, last_move_at, rematch_of
  ) values (
    game.black_id, game.white_id,
    coalesce(white_profile.username, game.black_name),
    coalesce(black_profile.username, game.white_name),
    coalesce(white_profile.rating, game.black_rating),
    coalesce(black_profile.rating, game.white_rating),
    game.time_control, 'active',
    game.time_control * 60000, game.time_control * 60000, now(), game.id
  ) returning * into new_game;
  return jsonb_build_object('status', 'created', 'game_id', new_game.id);
end;
$$;

revoke all on function public.match_or_queue(integer) from public, anon;
revoke all on function public.create_challenge(integer) from public, anon;
revoke all on function public.join_challenge(text) from public, anon;
revoke all on function public.finish_online_game(uuid, text, text, text, text) from public, anon;
revoke all on function public.request_rematch(uuid) from public, anon;
grant execute on function public.match_or_queue(integer) to authenticated;
grant execute on function public.create_challenge(integer) to authenticated;
grant execute on function public.join_challenge(text) to authenticated;
grant execute on function public.finish_online_game(uuid, text, text, text, text) to authenticated;
grant execute on function public.request_rematch(uuid) to authenticated;
