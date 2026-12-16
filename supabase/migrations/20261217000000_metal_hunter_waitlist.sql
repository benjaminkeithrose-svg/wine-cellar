-- Metal Hunter's Pro launch sign-ups (benjaminkeithrose-svg/metal-hunter).
-- Ben's free Supabase plan allows two active projects, so Metal Hunter's own
-- project stays paused and its one table lives here instead (Ben, 17 Dec
-- 2026). It is kept apart from the cellar: the Metal Hunter site's
-- publishable key can only ADD a sign-up (row-level security plus column
-- grants); nobody, family members included, can read the list through the
-- API. Ben reads it in the Supabase dashboard, Table Editor.
-- The daily keep-alive for this project (keepalive.yml) keeps it awake too.

create table public.pro_waitlist (
  id bigint generated always as identity primary key,
  email text not null check (length(email) between 3 and 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  genres text[] not null default '{}' check (cardinality(genres) <= 40),
  states text[] not null default '{}' check (cardinality(states) <= 10),
  source text check (length(source) <= 40),
  created_at timestamptz not null default now()
);
-- One sign-up per address (a repeat answers 409, which the site treats as done).
create unique index pro_waitlist_email on public.pro_waitlist (lower(email));

alter table public.pro_waitlist enable row level security;
create policy pro_waitlist_add on public.pro_waitlist for insert to anon with check (true);

revoke all on public.pro_waitlist from anon, authenticated;
grant insert (email, genres, states, source) on public.pro_waitlist to anon;
