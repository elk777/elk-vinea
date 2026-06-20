# v1 MVP 实施计划 · 00 索引 + Monorepo 骨架

> **For agentic workers:** REQUIRED SUB-SKILL: 用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐 task 执行本计划。步骤用 checkbox（`- [ ]`）跟踪。

**Goal:** 把根目录的 Nuxt 4 脚手架重构成 spec §2.2 要求的 pnpm monorepo（`apps/web` + `packages/*`），配齐 COOP/COEP、git、CI，作为后续 7 份计划的地基。

**Architecture:** 现有 Nuxt 应用整体下移到 `apps/web/`；新建三个空 TS 包（`agent-core` / `shared-schema` / `webcontainer-runtime`），每个带独立 `package.json` + `tsconfig`，通过 pnpm workspace `workspace:*` 协议互相引用。根目录只保留 workspace 配置、CI、git 元数据。

**Tech Stack:** pnpm workspaces · Nuxt 4 · TypeScript strict · GitHub Actions · Vercel

## Global Constraints

> 以下为全 v1 项目级约束，每个 task 的要求都隐含包含本节。值逐字抄自 spec / CLAUDE.md。

- 框架：Nuxt 4（`nuxt ^4.4.8`）+ Vue 3.5+ + TypeScript `strict: true`；源码放 `apps/web/app/`，服务端放 `apps/web/server/`（与 `app/` 同级）。
- 包管理：pnpm workspaces；Node ≥ 20.9（当前环境 Node 24.15 / pnpm 9.14）。
- 部署目标 headers（不变量，缺失则 WebContainer 拒启动）：`Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: credentialless`。
- 禁止：React/Svelte 组件、Redis、CRDT 库、把 LLM key 暴露浏览器、native binding 依赖（如 `better-sqlite3`）。
- 提示词集中放 `packages/agent-core/prompts/`；API 边界类型从 `packages/shared-schema/` 推导。
- commit 中文，格式 `<type>: <subject>`；禁 commit `.env*`（除 `.env.example`）。
- 单文件 >400 行考虑拆，>600 行视为 smell。
- 模型 ID：OpenAI `gpt-5`/`gpt-5-mini`；Anthropic `claude-opus-4-7`/`claude-sonnet-4-6`/`claude-haiku-4-5`；compatible `deepseek-chat`/`qwen-max`。不要写过时 `gpt-4`/`claude-3-opus`。

## 计划清单与依赖图

| # | 计划文件 | 依赖 | 可并行 |
|---|---|---|---|
| 00 | `2026-06-17-v1-00-index-scaffold.md`（本文件） | — | — |
| 01 | `2026-06-17-v1-01-infra-auth.md` | 00 | — |
| 02 | `2026-06-17-v1-02-workspace-shell.md` | 01 | — |
| 03 | `2026-06-17-v1-03-webcontainer.md` | 02 | 与 04 并行 |
| 04 | `2026-06-17-v1-04-persistence-lock.md` | 02 | 与 03 并行 |
| 05 | `2026-06-17-v1-05-agent-mode-a.md` | 03, 04 | — |
| 06 | `2026-06-17-v1-06-agent-mode-b.md` | 05 | — |
| 07 | `2026-06-17-v1-07-byok.md` | 01 | 与 05/06 并行 |

```
00 ──> 01 ──> 02 ──┬──> 03 ──┐
                   └──> 04 ──┴──> 05 ──> 06
       01 ──────────────────────> 07 (与 05/06 并行)
```

## 已确认的开放项裁决（spec §12）

- v1 **不引入 MSW**。后端用 Nitro 直接跑。
- 强制释放锁的审计**写入 `conversations` 表的 system 消息**，不新建审计表。
- `subscription_tier` 默认 `'free'` 已够，v1 不加更多计费字段。

## 跨计划 Seam（05 ↔ 07 并行开发的接口约定）

05（Agent 模式 A）与 07（BYOK）可并行。二者通过两个签名对接，**任何一方不得擅自改动**：

```ts
// 05 在 packages/agent-core/providers/index.ts 产出，07 消费：
export type ProviderConfig =
  | { kind: 'openai'; apiKey: string; model: string }
  | { kind: 'anthropic'; apiKey: string; model: string }
  | { kind: 'openai-compatible'; apiKey: string; baseUrl: string; model: string }
export function pickProvider(cfg: ProviderConfig): LanguageModel

// 07 在 apps/web/server/utils/model-config.ts 产出，05 消费：
export function loadAndDecryptModelConfig(
  client: SupabaseClient, userId: string, modelConfigId: string,
): Promise<ProviderConfig>
```

05 Task 6 先放一个 **dev stub** 版 `model-config.ts`（读环境变量），让 05 能端到端冒烟；07 Task 4 用真实 DB 解密整体替换该文件 body，**签名不变**，故 `/api/chat`（05 Task 7）无需改动。06（模式 B）复用 05 的 `pickProvider` / `buildMessages` / `buildSystemPrompt`，并补全 `chat.post.ts` 的 `mode==='B'` 分支（替换 05 的 501 占位）。

## File Structure（本计划交付后的目标树）

```
elk-vinea/
├── .git/                         # 新建
├── .github/workflows/ci.yml      # 新建：lint + typecheck + build
├── .gitignore                    # 已存在，补充 monorepo 忽略项
├── .npmrc                        # 新建：shamefully-hoist 等
├── package.json                  # 改：根 package（私有，scripts 转发）
├── pnpm-workspace.yaml           # 已存在，确认 apps/* + packages/*
├── tsconfig.base.json            # 新建：共享 strict 配置
├── docs/                         # 已存在
├── apps/
│   └── web/                      # 由根 Nuxt 应用整体迁入
│       ├── app/app.vue
│       ├── public/
│       ├── nuxt.config.ts        # 改：加 COOP/COEP
│       ├── package.json          # 改：name=@elk/web
│       └── tsconfig.json
└── packages/
    ├── agent-core/
    │   ├── package.json          # name=@elk/agent-core
    │   ├── tsconfig.json
    │   └── src/index.ts
    ├── shared-schema/
    │   ├── package.json          # name=@elk/shared-schema
    │   ├── tsconfig.json
    │   └── src/index.ts
    └── webcontainer-runtime/
        ├── package.json          # name=@elk/webcontainer-runtime
        ├── tsconfig.json
        └── src/index.ts
```

---

### Task 1: 初始化 git 仓库

**Files:**
- Modify: `.gitignore`（补充 monorepo 项）

**Interfaces:**
- Produces: 一个干净的 git 仓库，main 分支，首个 commit 包含现有脚手架。

- [ ] **Step 1: 初始化仓库并确认忽略项**

Run: `git init -b main`
Expected: `Initialized empty Git repository ...`

- [ ] **Step 2: 补充 `.gitignore`**

在文件末尾追加（现有已含 `.nuxt` / `node_modules` / `.env.*`）：

```gitignore
# Monorepo build outputs
apps/*/.nuxt
apps/*/.output
packages/*/dist
*.tsbuildinfo

# Editor / OS
.vscode/*
!.vscode/extensions.json
```

- [ ] **Step 3: 确认无敏感文件被跟踪**

Run: `git status --short | grep -E '\.env($|\.)' || echo "no env tracked"`
Expected: `no env tracked`

- [ ] **Step 4: 首个 commit**

```bash
git add .gitignore README.md CLAUDE.md docs nuxt.config.ts package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json app public
git commit -m "chore: 初始化仓库与现有 Nuxt 脚手架"
```
Expected: 提交成功，列出已跟踪文件。

---

### Task 2: 把 Nuxt 应用迁入 apps/web

**Files:**
- Create: `apps/web/`（移动现有 `app/` `public/` `nuxt.config.ts` `tsconfig.json` 进入）
- Modify: 根 `package.json`（移除 Nuxt 依赖，改为 workspace 转发）
- Create: `apps/web/package.json`

**Interfaces:**
- Produces: `@elk/web` 应用包，`pnpm --filter @elk/web dev` 可启动；根目录不再直接是 Nuxt 应用。

- [ ] **Step 1: 移动应用文件到 apps/web**

```bash
mkdir -p apps/web
git mv app apps/web/app
git mv public apps/web/public
git mv nuxt.config.ts apps/web/nuxt.config.ts
git mv tsconfig.json apps/web/tsconfig.json
```
Expected: 四项移动成功。

- [ ] **Step 2: 写 `apps/web/package.json`**

```json
{
  "name": "@elk/web",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "nuxt dev",
    "build": "nuxt build",
    "generate": "nuxt generate",
    "preview": "nuxt preview",
    "typecheck": "nuxt typecheck",
    "postinstall": "nuxt prepare"
  },
  "dependencies": {
    "nuxt": "^4.4.8",
    "vue": "^3.5.35",
    "vue-router": "^5.1.0",
    "@elk/agent-core": "workspace:*",
    "@elk/shared-schema": "workspace:*",
    "@elk/webcontainer-runtime": "workspace:*"
  }
}
```

- [ ] **Step 3: 改根 `package.json` 为 workspace 转发**

```json
{
  "name": "elk-vinea",
  "type": "module",
  "private": true,
  "scripts": {
    "dev": "pnpm --filter @elk/web dev",
    "build": "pnpm --filter @elk/web build",
    "typecheck": "pnpm -r typecheck",
    "lint": "pnpm -r lint"
  },
  "packageManager": "pnpm@9.14.2"
}
```

- [ ] **Step 4: 调整 `apps/web/tsconfig.json` 的 .nuxt 引用路径**

`.nuxt` 现在在 `apps/web/.nuxt`，引用路径不变（相对当前文件），无需改动；确认内容仍为：

```json
{
  "files": [],
  "references": [
    { "path": "./.nuxt/tsconfig.app.json" },
    { "path": "./.nuxt/tsconfig.server.json" },
    { "path": "./.nuxt/tsconfig.shared.json" },
    { "path": "./.nuxt/tsconfig.node.json" }
  ]
}
```

- [ ] **Step 5: 重装依赖并验证 prepare**

Run: `pnpm install`
Expected: 安装成功，`apps/web/.nuxt` 由 postinstall 生成。

- [ ] **Step 6: commit**

```bash
git add -A
git commit -m "refactor: 将 Nuxt 应用迁入 apps/web 工作区"
```

---

### Task 3: 创建三个空 TS 包

**Files:**
- Create: `packages/agent-core/{package.json,tsconfig.json,src/index.ts}`
- Create: `packages/shared-schema/{package.json,tsconfig.json,src/index.ts}`
- Create: `packages/webcontainer-runtime/{package.json,tsconfig.json,src/index.ts}`
- Create: `tsconfig.base.json`

**Interfaces:**
- Produces: 三个可被 `@elk/web` 通过 `workspace:*` import 的包，各导出一个占位常量供后续替换。

- [ ] **Step 1: 写共享 `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ESNext",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true,
    "verbatimModuleSyntax": true
  }
}
```

- [ ] **Step 2: 写 `packages/shared-schema/package.json`**

```json
{
  "name": "@elk/shared-schema",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": { "typecheck": "tsc --noEmit" },
  "dependencies": { "zod": "^3.23.8" }
}
```

- [ ] **Step 3: 写 `packages/agent-core/package.json` 与 `packages/webcontainer-runtime/package.json`**

`agent-core`（依赖 shared-schema）：

```json
{
  "name": "@elk/agent-core",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": { "typecheck": "tsc --noEmit" },
  "dependencies": { "@elk/shared-schema": "workspace:*", "zod": "^3.23.8" }
}
```

`webcontainer-runtime`：

```json
{
  "name": "@elk/webcontainer-runtime",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "scripts": { "typecheck": "tsc --noEmit" }
}
```

- [ ] **Step 4: 每个包写 `tsconfig.json`**

三个包共用同一份（放各自目录）：

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "rootDir": "src", "outDir": "dist" },
  "include": ["src"]
}
```

- [ ] **Step 5: 每个包写占位 `src/index.ts`**

`shared-schema/src/index.ts`：

```ts
export const SHARED_SCHEMA_PACKAGE = '@elk/shared-schema' as const
```

`agent-core/src/index.ts`：

```ts
export const AGENT_CORE_PACKAGE = '@elk/agent-core' as const
```

`webcontainer-runtime/src/index.ts`：

```ts
export const WEBCONTAINER_RUNTIME_PACKAGE = '@elk/webcontainer-runtime' as const
```

- [ ] **Step 6: 安装并 typecheck 全部包**

Run: `pnpm install && pnpm -r typecheck`
Expected: 三个包 typecheck 通过（`@elk/web` 若尚无 typecheck 依赖可跳过，不报错）。

- [ ] **Step 7: commit**

```bash
git add -A
git commit -m "feat: 新建 agent-core/shared-schema/webcontainer-runtime 空包"
```

---

### Task 4: 配置 COOP/COEP headers

**Files:**
- Modify: `apps/web/nuxt.config.ts`

**Interfaces:**
- Produces: 所有路由响应带 COOP/COEP，满足 WebContainer SharedArrayBuffer 前置条件。

- [ ] **Step 1: 写失败验证脚本（手动断言）**

先记录预期：dev server 启动后 `curl -I` 应看到两个 header。当前 `nuxt.config.ts` 没有 → 这是"失败"基线。

Run: `pnpm --filter @elk/web dev &` 然后 `sleep 8 && curl -sI http://localhost:3000 | grep -i cross-origin || echo "MISSING (expected at baseline)"`
Expected: `MISSING (expected at baseline)`；随后 `kill %1`。

- [ ] **Step 2: 修改 `apps/web/nuxt.config.ts`**

```ts
// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  nitro: {
    routeRules: {
      '/**': {
        headers: {
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'credentialless',
        },
      },
    },
  },
})
```

- [ ] **Step 3: 验证 header 存在**

Run: `pnpm --filter @elk/web dev &` 然后 `sleep 8 && curl -sI http://localhost:3000 | grep -i cross-origin`
Expected: 两行：
```
cross-origin-opener-policy: same-origin
cross-origin-embedder-policy: credentialless
```
随后 `kill %1`。

- [ ] **Step 4: commit**

```bash
git add apps/web/nuxt.config.ts
git commit -m "feat: 配置 COOP/COEP headers 以支持 WebContainer"
```

---

### Task 5: CI 流水线（lint + typecheck + build）

**Files:**
- Create: `.github/workflows/ci.yml`
- Create: `.npmrc`

**Interfaces:**
- Produces: push / PR 时跑 install → typecheck → build 的 CI；本地 `pnpm -r typecheck` 一致可跑。

- [ ] **Step 1: 写 `.npmrc`**

```ini
shamefully-hoist=false
strict-peer-dependencies=false
auto-install-peers=true
```

- [ ] **Step 2: 写 `.github/workflows/ci.yml`**

```yaml
name: CI
on:
  push: { branches: [main] }
  pull_request: {}
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with: { version: 9.14.2 }
      - uses: actions/setup-node@v4
        with: { node-version: 20.9.0, cache: pnpm }
      - run: pnpm install --frozen-lockfile
      - run: pnpm -r typecheck
      - run: pnpm --filter @elk/web build
```

- [ ] **Step 3: 本地预跑 CI 步骤**

Run: `pnpm install --frozen-lockfile && pnpm -r typecheck && pnpm --filter @elk/web build`
Expected: 三步全绿；`apps/web/.output` 生成。

- [ ] **Step 4: commit**

```bash
git add .github/workflows/ci.yml .npmrc
git commit -m "ci: 新增 install/typecheck/build 流水线"
```

---

## Self-Review

- **Spec 覆盖**：本计划对应 spec §2.2（monorepo 结构）+ §2.3（COOP/COEP）+ §9 基础设施阶段的"CI/Vercel/结构"部分。Supabase/Auth/RLS 在 01 计划。✅
- **Placeholder 扫描**：无 TBD / TODO；每个 code 步骤均有完整内容。✅
- **类型一致性**：三个包名 `@elk/agent-core`/`@elk/shared-schema`/`@elk/webcontainer-runtime` 与后续计划引用一致；`@elk/web` 依赖三者。✅
- **风险**：现有 `pnpm-lock.yaml` 在迁移后会因结构变化重建，Task 2 Step 5 的 `pnpm install` 会更新它，属预期。
