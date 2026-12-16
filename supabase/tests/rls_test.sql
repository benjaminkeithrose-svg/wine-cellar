-- Security checks: a stranger sees and changes nothing, an invite code joins a
-- phone once, members share everything, only admins invite, and the bottle
-- count follows drinking and undo. Made-up people only.
\set ON_ERROR_STOP 1
set client_min_messages = warning;

insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a'),  -- admin's phone
  ('00000000-0000-0000-0000-00000000000b'),  -- Jo's phone
  ('00000000-0000-0000-0000-00000000000c');  -- a stranger who found the link

-- Bootstrap, as done once with the service role: an admin and their phone.
insert into public.members (id, name, is_admin) values ('10000000-0000-0000-0000-000000000001', 'Alex Example', true);
insert into public.devices (user_id, member_id) values ('00000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001');

create function pg_temp.as_user(u text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', u, false); $$;
create function pg_temp.expect(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create function pg_temp.fails(sql text, what text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then raise notice 'ok (refused): %', what; return; end;
  raise exception 'FAILED (allowed): %', what;
end $$;

grant execute on all functions in schema pg_temp to authenticated, anon;

-- Each person got their own cellar, beside Family.
select pg_temp.expect((select count(*) from public.cellars) = 2, 'Family cellar and the admin''s own cellar');

-- A stranger --------------------------------------------------------------
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect((select count(*) from public.cellars) = 0, 'stranger sees no cellars');
select pg_temp.expect((select count(*) from public.members) = 0, 'stranger sees no people');
select pg_temp.fails($$ insert into public.wines (id, cellar_id) values (gen_random_uuid(), gen_random_uuid()) $$, 'stranger adds a wine to a guessed cellar');
select pg_temp.fails($$ select public.create_invite('Sneaky') $$, 'stranger makes an invite');
select pg_temp.fails($$ select public.redeem_invite('AAAAAAAA') $$, 'stranger guesses a code');
select pg_temp.fails($$ insert into storage.objects (bucket_id, name) values ('labels', 'x.jpg') $$, 'stranger uploads a photo');
reset role;

-- Anonymous (no sign-in at all) gets nothing but the keep-alive.
set role anon;
select pg_temp.fails($$ select * from public.wines $$, 'anon reads wines');
select pg_temp.expect((public.keepalive()->>'pings')::int = 1, 'anon can ping');
reset role;
select pg_temp.expect((select pings from public.heartbeat) = 1, 'the ping wrote to the database');

-- The admin invites Jo ----------------------------------------------------
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
create temp table code as select public.create_invite('Jo Bloggs') as c;
select pg_temp.expect((select length(c) from code) = 8, 'an 8-character code');
select pg_temp.expect((select count(*) from public.cellars) = 3, 'Jo has a cellar already');
reset role;

-- Jo joins with the code typed in lower case with a dash.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.redeem_invite((select lower(substr(c,1,4)) || '-' || lower(substr(c,5)) from code), 'Jo''s iPhone');
select pg_temp.expect(public.is_member(), 'Jo is in');
select pg_temp.expect(not public.is_admin(), 'Jo is not an admin');
select pg_temp.expect((select count(*) from public.cellars) = 3, 'Jo sees every cellar');
select pg_temp.fails($$ select public.create_invite('Someone') $$, 'Jo (not admin) makes an invite');
update public.members set is_admin = true;
select pg_temp.expect(not public.is_admin(), 'Jo cannot make themself admin');
select pg_temp.expect((select count(*) from public.invites) = 0, 'Jo cannot see invite codes');

-- Jo adds six bottles to the Family cellar, drinks one, then undoes it.
insert into public.wines (id, cellar_id, producer, quantity)
  select '20000000-0000-0000-0000-000000000001', id, 'Example Estate', 6 from public.cellars where owner_id is null;
insert into public.moves (id, wine_id, kind, qty, score, notes, by_member)
  values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'drunk', 1, 93, 'Lovely', public.my_member_id());
select pg_temp.expect((select quantity from public.wines) = 5, 'drinking one leaves five');
delete from public.moves where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.expect((select quantity from public.wines) = 6, 'undo puts it back');
select pg_temp.fails($$ insert into public.moves (id, wine_id, kind, score) values (gen_random_uuid(), '20000000-0000-0000-0000-000000000001', 'drunk', 101) $$, 'a score over 100');
insert into storage.objects (bucket_id, name) values ('labels', '20000000-0000-0000-0000-000000000001/front.jpg');
select pg_temp.expect(true, 'Jo uploads a label photo');
reset role;

-- The code can't be used twice.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.fails($$ select public.redeem_invite((select c from code)) $$, 'a used code again');
select pg_temp.expect((select count(*) from public.wines) = 0, 'stranger still sees no wines');
reset role;

-- The admin sees Jo's wine and can remove Jo's phone.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect((select count(*) from public.wines) = 1, 'admin sees the family''s wines');
delete from public.members where id = public.my_member_id();
select pg_temp.expect(public.is_admin(), 'admin cannot remove themself');
delete from public.devices where user_id = '00000000-0000-0000-0000-00000000000b';
reset role;
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.expect(not public.is_member(), 'a removed phone is out');
select pg_temp.expect((select count(*) from public.wines) = 0, 'a removed phone sees nothing');
reset role;

\echo All security checks passed.
