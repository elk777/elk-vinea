#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_ENV="$ROOT_DIR/apps/web/.env"
WEB_ENV_EXAMPLE="$ROOT_DIR/apps/web/.env.example"
SUPABASE_ENV="$ROOT_DIR/supabase/.env"

INSTALL_DEPS=0
RESET_DB=0

usage() {
  cat <<'EOF'
Usage: ./scripts/start-local.sh [options]

Options:
  --install     强制执行 pnpm install
  --reset-db    启动后重置本地 Supabase 数据库（会清空本地数据）
  -h, --help    显示帮助
EOF
}

log() {
  printf '\033[1;36m[local]\033[0m %s\n' "$1"
}

warn() {
  printf '\033[1;33m[local]\033[0m %s\n' "$1"
}

fail() {
  printf '\033[1;31m[local]\033[0m %s\n' "$1" >&2
  exit 1
}

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || fail "缺少命令：$1"
}

get_env_value() {
  local file="$1"
  local key="$2"
  [ -f "$file" ] || return 0
  awk -F= -v key="$key" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "$file"
}

is_filled_env_value() {
  local file="$1"
  local key="$2"
  local value
  value="$(get_env_value "$file" "$key")"

  [ -n "$value" ] || return 1
  case "$value" in
    \<*|changeme|CHANGE_ME|placeholder|PLACEHOLDER)
      return 1
      ;;
  esac

  return 0
}

set_env_value() {
  local file="$1"
  local key="$2"
  local value="$3"
  local tmp="${file}.tmp.$$"

  touch "$file"
  if grep -q "^${key}=" "$file"; then
    awk -v key="$key" -v value="$value" '
      BEGIN { replaced = 0 }
      $0 ~ "^" key "=" {
        print key "=" value
        replaced = 1
        next
      }
      { print }
      END {
        if (!replaced) print key "=" value
      }
    ' "$file" > "$tmp"
    mv "$tmp" "$file"
  else
    {
      printf '\n'
      printf '%s=%s\n' "$key" "$value"
    } >> "$file"
  fi
}

random_hex_32() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
    return
  fi
  node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
}

extract_status_var() {
  local text="$1"
  shift
  local key
  for key in "$@"; do
    local value
    value="$(printf '%s\n' "$text" | awk -F= -v key="$key" '$1 == key { sub(/^[^=]*=/, ""); print; exit }')"
    if [ -n "$value" ]; then
      printf '%s' "$value"
      return 0
    fi
  done
}

for arg in "$@"; do
  case "$arg" in
    --)
      ;;
    --install)
      INSTALL_DEPS=1
      ;;
    --reset-db)
      RESET_DB=1
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      usage
      fail "未知参数：$arg"
      ;;
  esac
done

cd "$ROOT_DIR"

need_cmd pnpm
need_cmd node
need_cmd docker
need_cmd supabase

if ! docker info >/dev/null 2>&1; then
  fail "Docker 未运行。请先启动 Docker Desktop。"
fi

if [ "$INSTALL_DEPS" -eq 1 ] || [ ! -d "$ROOT_DIR/node_modules" ]; then
  log "安装依赖：pnpm install"
  pnpm install
else
  log "依赖已存在，跳过 pnpm install（需要强制安装可加 --install）"
fi

if [ ! -f "$WEB_ENV" ]; then
  [ -f "$WEB_ENV_EXAMPLE" ] || fail "找不到 $WEB_ENV_EXAMPLE"
  cp "$WEB_ENV_EXAMPLE" "$WEB_ENV"
  log "已创建 apps/web/.env"
fi

if [ ! -f "$SUPABASE_ENV" ]; then
  set_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_CAPTCHA_SECRET" "1x0000000000000000000000000000000AA"
  set_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_EXTERNAL_GITHUB_CLIENT_ID" ""
  set_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_EXTERNAL_GITHUB_SECRET" ""
  set_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID" ""
  set_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET" ""
  log "已创建 supabase/.env"
fi

if [ -z "$(get_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_CAPTCHA_SECRET")" ]; then
  set_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_CAPTCHA_SECRET" "1x0000000000000000000000000000000AA"
fi

for oauth_key in \
  SUPABASE_AUTH_EXTERNAL_GITHUB_CLIENT_ID \
  SUPABASE_AUTH_EXTERNAL_GITHUB_SECRET \
  SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID \
  SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET; do
  if ! grep -q "^${oauth_key}=" "$SUPABASE_ENV"; then
    set_env_value "$SUPABASE_ENV" "$oauth_key" ""
  fi
done

if [ -z "$(get_env_value "$WEB_ENV" "MASTER_ENCRYPTION_KEY")" ]; then
  set_env_value "$WEB_ENV" "MASTER_ENCRYPTION_KEY" "$(random_hex_32)"
  log "已生成 MASTER_ENCRYPTION_KEY"
fi

if supabase status >/dev/null 2>&1; then
  log "重启 Supabase 以应用本地配置"
  supabase stop
fi

log "启动 Supabase"
supabase start

if [ "$RESET_DB" -eq 1 ]; then
  warn "正在重置本地 Supabase 数据库"
  supabase db reset
fi

STATUS_ENV="$(supabase status -o env 2>/dev/null || true)"
SUPABASE_URL_VALUE="$(extract_status_var "$STATUS_ENV" "SUPABASE_URL" "API_URL")"
SUPABASE_ANON_VALUE="$(extract_status_var "$STATUS_ENV" "SUPABASE_KEY" "SUPABASE_ANON_KEY" "ANON_KEY")"
SUPABASE_SERVICE_VALUE="$(extract_status_var "$STATUS_ENV" "SUPABASE_SERVICE_ROLE_KEY" "SERVICE_ROLE_KEY")"

if [ -z "$SUPABASE_URL_VALUE" ] || [ -z "$SUPABASE_ANON_VALUE" ] || [ -z "$SUPABASE_SERVICE_VALUE" ]; then
  warn "无法从 supabase status -o env 自动解析全部 key。请手动检查 apps/web/.env。"
else
  set_env_value "$WEB_ENV" "SUPABASE_URL" "$SUPABASE_URL_VALUE"
  set_env_value "$WEB_ENV" "SUPABASE_KEY" "$SUPABASE_ANON_VALUE"
  set_env_value "$WEB_ENV" "SUPABASE_SERVICE_ROLE_KEY" "$SUPABASE_SERVICE_VALUE"
  log "已同步 Supabase URL / anon key / service role key 到 apps/web/.env"
fi

set_env_value "$WEB_ENV" "NUXT_PUBLIC_TURNSTILE_SITE_KEY" "1x00000000000000000000AA"
log "本地验证码已开启（Cloudflare Turnstile 测试 key）"

if is_filled_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_EXTERNAL_GITHUB_CLIENT_ID" \
  && is_filled_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_EXTERNAL_GITHUB_SECRET"; then
  set_env_value "$WEB_ENV" "NUXT_PUBLIC_AUTH_GITHUB_ENABLED" "true"
  log "GitHub OAuth 已配置"
else
  set_env_value "$WEB_ENV" "NUXT_PUBLIC_AUTH_GITHUB_ENABLED" "false"
  warn "GitHub OAuth 未配置：请在 supabase/.env 写入 client id / secret"
fi

if is_filled_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID" \
  && is_filled_env_value "$SUPABASE_ENV" "SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET"; then
  set_env_value "$WEB_ENV" "NUXT_PUBLIC_AUTH_GOOGLE_ENABLED" "true"
  log "Google OAuth 已配置"
else
  set_env_value "$WEB_ENV" "NUXT_PUBLIC_AUTH_GOOGLE_ENABLED" "false"
  warn "Google OAuth 未配置：请在 supabase/.env 写入 client id / secret"
fi

log "启动 Nuxt： http://localhost:3000"
exec pnpm --filter @elk/web dev
