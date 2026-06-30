create table public.user_profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz default now()
);

create table public.user_model_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  provider text check (provider in ('openai','anthropic','openai-compatible','anthropic-compatible')),
  display_name text,
  base_url text,
  auth_method text check (auth_method in ('api-key','bearer')) default 'api-key',
  api_key_ciphertext text not null,
  default_model text,
  is_default boolean default false,
  created_at timestamptz default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users on delete cascade,
  name text not null,
  description text,
  template text not null default 'nuxt4-fullstack',
  tech_stack jsonb not null,
  tech_stack_source text,
  current_version int not null default 0,
  active_session_id uuid,
  active_session_expires_at timestamptz,
  last_opened_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  subscription_tier text default 'free'
);

create table public.project_files (
  project_id uuid references projects on delete cascade,
  path text,
  content_hash text not null,
  size int,
  storage_key text not null,
  updated_at timestamptz default now(),
  primary key (project_id, path)
);

create table public.project_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  version int not null,
  tarball_storage_key text not null,
  message text,
  created_at timestamptz default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  role text check (role in ('user','assistant','system')),
  content_json jsonb not null,
  model_provider text,
  model_name text,
  tokens_input int,
  tokens_output int,
  created_at timestamptz default now()
);

create table public.conversation_drafts (
  project_id uuid primary key references projects on delete cascade,
  draft_text text,
  updated_at timestamptz default now()
);

create index on project_files(project_id);
create index on conversations(project_id, created_at);
create index on user_model_configs(user_id);
create index on projects(owner_id, last_opened_at desc);
