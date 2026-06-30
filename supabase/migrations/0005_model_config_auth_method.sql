alter table public.user_model_configs
  add column if not exists auth_method text
  check (auth_method in ('api-key', 'bearer'))
  default 'api-key';
