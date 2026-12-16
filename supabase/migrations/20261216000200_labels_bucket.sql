-- Label photos: a private bucket. Only people who have joined the family can
-- read or add photos; the app shows them through short-lived signed links.
-- Photos are shrunk on the phone first (about 1600 px, a few hundred KB).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('labels', 'labels', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy labels_read on storage.objects for select to authenticated
  using (bucket_id = 'labels' and (select public.is_member()));
create policy labels_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'labels' and (select public.is_member()));
create policy labels_update on storage.objects for update to authenticated
  using (bucket_id = 'labels' and (select public.is_member()))
  with check (bucket_id = 'labels' and (select public.is_member()));
create policy labels_delete on storage.objects for delete to authenticated
  using (bucket_id = 'labels' and (select public.is_member()));
