-- Supabase grants EXECUTE on new functions to anon and authenticated by
-- default, so "revoke ... from public" alone left them callable without
-- joining. Only keepalive() is meant for anon (the daily GitHub ping). The
-- trigger functions are never called directly. (Found by the security
-- advisor after the first migrations.)

revoke execute on function
  public.my_member_id(), public.is_member(), public.is_admin(),
  public.create_invite(text, uuid), public.redeem_invite(text, text), public.seen(),
  public.moves_count(), public.member_cellar(), public.member_rename(), public.touch()
  from anon;

revoke execute on function
  public.moves_count(), public.member_cellar(), public.member_rename(), public.touch()
  from authenticated;
