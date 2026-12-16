-- The family cellar: who is in the family, their phones, the cellars, the
-- wines (one row per wine and vintage, with a bottle count) and what happened
-- to bottles (drunk, sold, archived).
--
-- Nobody types a password. A phone signs in anonymously, then joins the family
-- once with an invite code an admin made (redeem_invite). Every table is shut
-- to anyone whose phone has not joined.

-- People in the family. An admin can invite and remove people.
create table public.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 40),
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Each phone or browser that has joined, and whose it is. One person can have
-- several (an iPhone and a PC).
create table public.devices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  label text,
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index devices_member on public.devices (member_id);

-- Invite codes: one use each, two weeks to use it.
create table public.invites (
  code text primary key,
  member_id uuid not null references public.members (id) on delete cascade,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_at timestamptz
);
create index invites_member on public.invites (member_id);
create index invites_created_by on public.invites (created_by);

-- Cellars: one shared Family cellar (owner null) and one per person.
create table public.cellars (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index cellars_one_per_owner on public.cellars (owner_id) where owner_id is not null;

-- One row per wine and vintage. The id is made on the phone, so a wine added
-- with no signal keeps the same id when it uploads.
create table public.wines (
  id uuid primary key,
  cellar_id uuid not null references public.cellars (id),
  kind text not null default 'red'
    check (kind in ('red','white','rose','sparkling','fortified','dessert','other')),
  producer text,
  name text,
  vintage int check (vintage between 1800 and 2100),
  variety text,
  region text,
  country text,
  size_ml int not null default 750 check (size_ml > 0),
  quantity int not null default 1 check (quantity >= 0),
  location text,
  price numeric(10,2) check (price >= 0),
  drink_from int check (drink_from between 1800 and 2200),
  drink_to int check (drink_to between 1800 and 2200),
  notes text,
  label_path text,          -- front label photo in storage (bucket labels)
  back_path text,           -- back label photo
  thumb text,               -- small data: URL of the front label, for offline lists
  estimated text[] not null default '{}',  -- fields Claude filled that nobody has typed over
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index wines_cellar on public.wines (cellar_id);
create index wines_created_by on public.wines (created_by);

-- What happened to bottles. Adding a row takes its bottles off the wine's
-- count; deleting it (undo) puts them back. Score is the family's own,
-- out of 100 like Halliday's.
create table public.moves (
  id uuid primary key,
  wine_id uuid not null references public.wines (id) on delete cascade,
  kind text not null check (kind in ('drunk','sold','archived')),
  qty int not null default 1 check (qty > 0),
  on_date date not null default current_date,
  by_member uuid references public.members (id) on delete set null,
  score int check (score between 0 and 100),
  notes text,
  sale_price numeric(10,2) check (sale_price >= 0),
  reason text,
  created_at timestamptz not null default now()
);
create index moves_wine on public.moves (wine_id);
create index moves_by on public.moves (by_member);

-- Who is asking ------------------------------------------------------------

create function public.my_member_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select member_id from public.devices where user_id = auth.uid()
$$;

create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.devices where user_id = auth.uid())
$$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.devices d join public.members m on m.id = d.member_id
    where d.user_id = auth.uid() and m.is_admin)
$$;

revoke all on function public.my_member_id(), public.is_member(), public.is_admin() from public;
grant execute on function public.my_member_id(), public.is_member(), public.is_admin() to authenticated;

-- Bottle counts follow the moves ----------------------------------------------

create function public.moves_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.wines set quantity = greatest(quantity - new.qty, 0), updated_at = now()
      where id = new.wine_id;
    return new;
  else
    update public.wines set quantity = quantity + old.qty, updated_at = now()
      where id = old.wine_id;
    return old;
  end if;
end $$;
revoke all on function public.moves_count() from public;
create trigger moves_count_ins after insert on public.moves for each row execute function public.moves_count();
create trigger moves_count_del after delete on public.moves for each row execute function public.moves_count();

create function public.touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger wines_touch before update on public.wines for each row execute function public.touch();

-- Every new person gets their own cellar.
create function public.member_cellar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.cellars (name, owner_id) values (new.name, new.id);
  return new;
end $$;
revoke all on function public.member_cellar() from public;
create trigger members_cellar after insert on public.members for each row execute function public.member_cellar();

-- A renamed person's cellar follows the name.
create function public.member_rename() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.cellars set name = new.name where owner_id = new.id;
  return new;
end $$;
revoke all on function public.member_rename() from public;
create trigger members_rename after update of name on public.members for each row execute function public.member_rename();

insert into public.cellars (name) values ('Family');

-- Joining and inviting -------------------------------------------------------

-- An admin makes a code for a person, new (name) or existing (member id).
create function public.create_invite(p_name text default null, p_member uuid default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid := p_member;
  v_code text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  if not public.is_admin() then raise exception 'Only an admin can invite'; end if;
  if v_member is null then
    if p_name is null or length(trim(p_name)) = 0 then raise exception 'A name is needed'; end if;
    insert into public.members (name) values (trim(p_name)) returning id into v_member;
  elsif not exists (select 1 from public.members where id = v_member) then
    raise exception 'No such person';
  end if;
  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(alphabet, 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.invites where code = v_code);
  end loop;
  insert into public.invites (code, member_id, created_by) values (v_code, v_member, public.my_member_id());
  return v_code;
end $$;

-- A phone joins with a code. Spaces, dashes and case don't matter.
create function public.redeem_invite(p_code text, p_label text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_member uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update public.invites set used_at = now()
    where code = v_code and used_at is null and expires_at > now()
    returning member_id into v_member;
  if v_member is null then raise exception 'That code is not right, has been used or has run out'; end if;
  insert into public.devices (user_id, member_id, label) values (auth.uid(), v_member, left(p_label, 60))
    on conflict (user_id) do update set member_id = excluded.member_id, label = excluded.label;
  return v_member;
end $$;

-- Marks this phone as seen (shown on the Family screen).
create function public.seen() returns void
language sql security definer set search_path = '' as $$
  update public.devices set seen_at = now() where user_id = auth.uid()
$$;

revoke all on function public.create_invite(text, uuid), public.redeem_invite(text, text), public.seen() from public;
grant execute on function public.create_invite(text, uuid), public.redeem_invite(text, text), public.seen() to authenticated;

-- Who can see and change what -------------------------------------------------
-- It's one family: everyone who has joined sees and edits every cellar.
-- Only admins add, rename or remove people and their phones.

alter table public.members enable row level security;
alter table public.devices enable row level security;
alter table public.invites enable row level security;
alter table public.cellars enable row level security;
alter table public.wines enable row level security;
alter table public.moves enable row level security;

create policy members_read on public.members for select to authenticated using ((select public.is_member()));
create policy members_admin_update on public.members for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy members_admin_delete on public.members for delete to authenticated
  using ((select public.is_admin()) and id <> (select public.my_member_id()));

create policy devices_read on public.devices for select to authenticated using ((select public.is_member()));
create policy devices_admin_delete on public.devices for delete to authenticated using ((select public.is_admin()));

create policy invites_admin_read on public.invites for select to authenticated using ((select public.is_admin()));
create policy invites_admin_delete on public.invites for delete to authenticated using ((select public.is_admin()));

create policy cellars_read on public.cellars for select to authenticated using ((select public.is_member()));

create policy wines_read on public.wines for select to authenticated using ((select public.is_member()));
create policy wines_insert on public.wines for insert to authenticated with check ((select public.is_member()));
create policy wines_update on public.wines for update to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));
create policy wines_delete on public.wines for delete to authenticated using ((select public.is_member()));

create policy moves_read on public.moves for select to authenticated using ((select public.is_member()));
create policy moves_insert on public.moves for insert to authenticated with check ((select public.is_member()));
create policy moves_update on public.moves for update to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));
create policy moves_delete on public.moves for delete to authenticated using ((select public.is_member()));

revoke all on public.members, public.devices, public.invites, public.cellars, public.wines, public.moves from anon;
grant select, update, delete on public.members to authenticated;
grant select, delete on public.devices, public.invites to authenticated;
grant select on public.cellars to authenticated;
grant select, insert, update, delete on public.wines, public.moves to authenticated;
