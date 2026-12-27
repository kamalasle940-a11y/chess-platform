-- ChessSynth friends + in-game chat schema (phase 3).
-- Run AFTER supabase/schema.sql and supabase/schema2.sql, once, in the
-- Supabase SQL editor. Idempotent: safe to re-run.
--
-- Adds:
--   profiles.last_seen   presence heartbeat (client updates every ~30s)
--   friendships          friend requests + accepted friends (one row/pair)
--   game_chat            messages inside an online game
--   online_games.invited_id  set for direct friend challenges (both seats
--                            filled, status 'waiting' until accepted)
--   RPCs (security definer, authenticated only):
--     challenge_friend(friend_id, tc)  direct rated challenge to a friend
--     accept_friend_challenge(game_id) invited player accepts -> active

-- ---------------------------------------------------------------- tables

alter table public.profiles
  add column if not exists last_seen timestamptz not null default now();

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

-- One row per pair, whichever direction the request went.
create unique index if not exists friendships_pair_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_requester_idx
  on public.friendships (requester_id, status);
create index if not exists friendships_addressee_idx
  on public.friendships (addressee_id, status);

create table if not exists public.game_chat (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.online_games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  username text not null,
  message text not null check (char_length(message) between 1 and 280),
  created_at timestamptz not null default now()
);

create index if not exists game_chat_game_created_idx
  on public.game_chat (game_id, created_at);

-- Direct friend challenges: both seats are filled up front and the game
-- sits in 'waiting' until the invited player accepts (or it goes stale).
alter table public.online_games
  add column if not exists invited_id uuid references public.profiles (id) on delete set null;

create index if not exists online_games_invited_idx
  on public.online_games (invited_id, status, created_at desc);

-- ------------------------------------------------------------------- RLS

alter table public.friendships enable row level security;
alter table public.game_chat enable row level security;

-- Friendships: only the two people involved can see the row. You can
-- send a request only as yourself; only the addressee can accept it
-- (update); either side can delete (cancel / decline / unfriend).
drop policy if exists "friendships participant read" on public.friendships;
create policy "friendships participant read"
  on public.friendships for select
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships own request insert" on public.friendships;
create policy "friendships own request insert"
  on public.friendships for insert
  to authenticated
  with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "friendships addressee update" on public.friendships;
create policy "friendships addressee update"
  on public.friendships for update
  to authenticated
  using (auth.uid() = addressee_id)
  with check (auth.uid() = addressee_id);

drop policy if exists "friendships participant delete" on public.friendships;
create policy "friendships participant delete"
  on public.friendships for delete
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

-- Game chat: only the two players in that game can read or post.
-- No update/delete policies: messages are immutable once sent.
drop policy if exists "game chat participant read" on public.game_chat;
create policy "game chat participant read"
  on public.game_chat for select
  to authenticated
  using (
    exists (
      select 1 from public.online_games g
      where g.id = game_id
        and (g.white_id = auth.uid() or g.black_id = auth.uid())
    )
  );

drop policy if exists "game chat participant insert" on public.game_chat;
create policy "game chat participant insert"
  on public.game_chat for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.online_games g
      where g.id = game_id
        and (g.white_id = auth.uid() or g.black_id = auth.uid())
    )
  );

-- -------------------------------------------------------------- realtime

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'friendships'
  ) then
    alter publication supabase_realtime add table public.friendships;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_chat'
  ) then
    alter publication supabase_realtime add table public.game_chat;
  end if;
exception when undefined_object then
  -- No supabase_realtime publication (plain Postgres): clients poll instead.
  null;
end $$;

-- ------------------------------------------------------------------ RPCs

-- Challenge a friend directly: creates a rated game with both seats
-- filled (random colours) in 'waiting'; the friend sees it as a pending
-- challenge in Friends / Play Online and accepts to start the clocks.
-- One live pending challenge per pair: a fresh one is returned as-is,
-- stale ones (>15 min) are expired first.
create or replace function public.challenge_friend(
  p_friend_id uuid,
  p_time_control integer
)
returns public.online_games
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  my_profile public.profiles%rowtype;
  friend_profile public.profiles%rowtype;
  game public.online_games%rowtype;
  i_am_white boolean := random() < 0.5;
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_time_control not in (1, 3, 5, 10) then raise exception 'bad time control'; end if;
  if p_friend_id = me then raise exception 'you cannot challenge yourself'; end if;

  select * into my_profile from public.profiles where id = me;
  if not found then raise exception 'profile not found'; end if;
  select * into friend_profile from public.profiles where id = p_friend_id;
  if not found then raise exception 'friend not found'; end if;

  if not exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = me and addressee_id = p_friend_id)
        or (requester_id = p_friend_id and addressee_id = me))
  ) then
    raise exception 'you can only challenge accepted friends';
  end if;

  -- Expire stale pending challenges between us, then reuse a fresh one.
  update public.online_games
     set status = 'finished', end_reason = 'challenge expired'
   where status = 'waiting'
     and invited_id is not null
     and created_at < now() - interval '15 minutes'
     and ((white_id = me and black_id = p_friend_id)
       or (white_id = p_friend_id and black_id = me));

  select * into game from public.online_games
   where status = 'waiting'
     and invited_id is not null
     and ((white_id = me and black_id = p_friend_id)
       or (white_id = p_friend_id and black_id = me))
   order by created_at desc
   limit 1;
  if found then
    return game;
  end if;

  insert into public.online_games (
    white_id, black_id, white_name, black_name, white_rating, black_rating,
    time_control, status, white_time_ms, black_time_ms, invited_id
  ) values (
    case when i_am_white then me else p_friend_id end,
    case when i_am_white then p_friend_id else me end,
    case when i_am_white then my_profile.username else friend_profile.username end,
    case when i_am_white then friend_profile.username else my_profile.username end,
    case when i_am_white then my_profile.rating else friend_profile.rating end,
    case when i_am_white then friend_profile.rating else my_profile.rating end,
    p_time_control, 'waiting',
    p_time_control * 60000, p_time_control * 60000, p_friend_id
  ) returning * into game;
  return game;
end;
$$;

-- The invited friend accepts: refresh the rating snapshot, start clocks.
create or replace function public.accept_friend_challenge(p_game_id uuid)
returns public.online_games
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  game public.online_games%rowtype;
  white_profile public.profiles%rowtype;
  black_profile public.profiles%rowtype;
begin
  if me is null then raise exception 'not signed in'; end if;

  select * into game from public.online_games where id = p_game_id for update;
  if not found then raise exception 'challenge not found'; end if;
  if game.invited_id is distinct from me then
    raise exception 'this challenge is not for you';
  end if;
  if game.status <> 'waiting' then
    raise exception 'challenge already started or finished';
  end if;
  if game.created_at < now() - interval '15 minutes' then
    update public.online_games
       set status = 'finished', end_reason = 'challenge expired'
     where id = game.id;
    raise exception 'challenge expired — ask your friend to send a new one';
  end if;

  select * into white_profile from public.profiles where id = game.white_id;
  select * into black_profile from public.profiles where id = game.black_id;

  update public.online_games set
    status = 'active',
    white_name = coalesce(white_profile.username, white_name),
    black_name = coalesce(black_profile.username, black_name),
    white_rating = coalesce(white_profile.rating, white_rating),
    black_rating = coalesce(black_profile.rating, black_rating),
    white_time_ms = time_control * 60000,
    black_time_ms = time_control * 60000,
    last_move_at = now(),
    white_last_seen = now(),
    black_last_seen = now()
  where id = game.id
  returning * into game;
  return game;
end;
$$;

revoke all on function public.challenge_friend(uuid, integer) from public, anon;
revoke all on function public.accept_friend_challenge(uuid) from public, anon;
grant execute on function public.challenge_friend(uuid, integer) to authenticated;
grant execute on function public.accept_friend_challenge(uuid) to authenticated;
