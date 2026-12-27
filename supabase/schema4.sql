-- Auto-create profile on signup (fixes Google login profile creation)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare base text; uname text; i int := 0;
begin
  base := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1), 'player'), '[^a-z0-9_]', '', 'g'));
  if length(base) < 3 then base := 'player' || base; end if;
  base := left(base, 24);
  uname := base;
  while exists (select 1 from public.profiles where username = uname) loop
    i := i + 1; uname := left(base, 24) || floor(random()*9000+1000)::int::text;
    if i > 20 then uname := 'player' || floor(random()*900000+100000)::int::text; exit; end if;
  end loop;
  insert into public.profiles (id, username) values (new.id, uname)
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
-- Backfill existing users without profiles
insert into public.profiles (id, username)
select u.id, left(lower(regexp_replace(coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email,'@',1),'player'),'[^a-z0-9_]','','g')),24) || case when exists(select 1 from public.profiles p where p.username = left(lower(regexp_replace(coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email,'@',1),'player'),'[^a-z0-9_]','','g')),24)) then floor(random()*9000+1000)::int::text else '' end
from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;
