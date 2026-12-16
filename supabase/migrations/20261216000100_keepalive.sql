-- Keeps the free Supabase project awake. Supabase pauses a free project after
-- a week with no activity. A GitHub job (.github/workflows/keepalive.yml)
-- calls keepalive() every day with the publishable key. It WRITES a row (the
-- time and a running count), so the database does real work each time rather
-- than answering from nothing. The app's ⋯ menu, About, shows the last ping.

create table public.heartbeat (
  id int primary key check (id = 1),
  at timestamptz not null default now(),
  pings bigint not null default 0
);
insert into public.heartbeat (id) values (1);
alter table public.heartbeat enable row level security;
create policy heartbeat_read on public.heartbeat for select to authenticated using ((select public.is_member()));
revoke all on public.heartbeat from anon;
grant select on public.heartbeat to authenticated;

create function public.keepalive() returns jsonb
language sql volatile security definer set search_path = '' as $$
  update public.heartbeat set at = now(), pings = pings + 1 where id = 1
  returning jsonb_build_object('at', at, 'pings', pings, 'wines', (select count(*) from public.wines))
$$;
revoke all on function public.keepalive() from public;
grant execute on function public.keepalive() to anon, authenticated;
