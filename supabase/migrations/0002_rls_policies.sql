alter table public.user_profiles enable row level security;
create policy "profiles_self" on public.user_profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

alter table public.user_model_configs enable row level security;
create policy "configs_owner" on public.user_model_configs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.projects enable row level security;
create policy "projects_owner" on public.projects
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

alter table public.project_files enable row level security;
create policy "files_owner" on public.project_files
  for all using (exists (select 1 from public.projects p
    where p.id = project_files.project_id and p.owner_id = auth.uid()));

alter table public.project_snapshots enable row level security;
create policy "snapshots_owner" on public.project_snapshots
  for all using (exists (select 1 from public.projects p
    where p.id = project_snapshots.project_id and p.owner_id = auth.uid()));

alter table public.conversations enable row level security;
create policy "conversations_owner" on public.conversations
  for all using (exists (select 1 from public.projects p
    where p.id = conversations.project_id and p.owner_id = auth.uid()));

alter table public.conversation_drafts enable row level security;
create policy "drafts_owner" on public.conversation_drafts
  for all using (exists (select 1 from public.projects p
    where p.id = conversation_drafts.project_id and p.owner_id = auth.uid()));

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on
  public.user_profiles,
  public.user_model_configs,
  public.projects,
  public.project_files,
  public.project_snapshots,
  public.conversations,
  public.conversation_drafts
to anon, authenticated;
