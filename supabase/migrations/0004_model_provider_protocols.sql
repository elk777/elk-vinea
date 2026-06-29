alter table public.user_model_configs
  drop constraint if exists user_model_configs_provider_check;

alter table public.user_model_configs
  add constraint user_model_configs_provider_check
  check (provider in ('openai', 'anthropic', 'openai-compatible', 'anthropic-compatible'));
