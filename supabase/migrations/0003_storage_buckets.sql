insert into storage.buckets (id, name, public) values
  ('project-content', 'project-content', false),
  ('project-snapshots', 'project-snapshots', false)
on conflict (id) do nothing;

create policy "content_owner_rw" on storage.objects
  for all using (
    bucket_id = 'project-content'
    and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'project-content'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "snapshots_owner_rw" on storage.objects
  for all using (
    bucket_id = 'project-snapshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  ) with check (
    bucket_id = 'project-snapshots'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
