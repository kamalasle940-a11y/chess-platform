grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select, insert on public.games to authenticated;
grant select, insert, update, delete on public.matchmaking to authenticated;
grant select, insert, update on public.online_games to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;
grant select, insert on public.game_chat to authenticated;
grant execute on all functions in schema public to authenticated;
