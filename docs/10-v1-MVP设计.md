# v1 MVP · 详细技术设计

> 状态：已与产品方对齐，等待最终批准 → writing-plans 生成实施计划
> 估算：~6 周
> 范围：单栈（Nuxt 4 全栈）+ 严格独占编辑 + BYOK

---

## 1. 总体架构

### 1.1 产品定位（v1）

公开 SaaS，用户注册登录后，用自然语言描述需求 → AI 在浏览器内 WebContainer 中实时生成可运行的 Nuxt 4 全栈项目 → 用户能看到文件结构 / 对话 / 真实运行的预览。模型 key 由用户自带（BYOK），平台不承担 LLM 费用。

### 1.2 三栏工作台拓扑

```
┌────────────────────────────────────────────────────────────────┐
│  浏览器 (用户)                                                  │
│  ┌──────────────┬─────────────────────┬──────────────────────┐  │
│  │ 左：文件树    │ 中：对话窗口         │ 右：WebContainer    │  │
│  │ (Monaco 编辑) │ (Stream UI)         │ iframe 预览         │  │
│  └──────┬───────┴──────────┬──────────┴──────────┬───────────┘  │
│         │                  │                     │              │
│         └──── 全部共享一个浏览器内 WebContainer FS（SSOT）────┘   │
└────────────────────────┬───────────────────────────────────────┘
                         │ HTTPS（必须带 COOP/COEP headers）
                         ▼
┌────────────────────────────────────────────────────────────────┐
│  Nuxt 4 服务端 (Edge / Node runtime)                            │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ /api/chat        — 转发到 LLM（流式），key 不下发浏览器   │  │
│  │ /api/projects    — 项目元数据 CRUD                        │  │
│  │ /api/projects/:id/files/batch — 文件级增量同步           │  │
│  │ /api/projects/:id/snapshots   — tarball 快照             │  │
│  │ /api/projects/:id/{lock,unlock,heartbeat} — 编辑锁       │  │
│  │ /api/keys        — 用户 BYOK 配置（加密存储）            │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────┬───────────────────────────────────────┘
                         │
                         ▼
┌────────────────────────────────────────────────────────────────┐
│  Supabase                                                       │
│  Auth (邮箱+密码 / 魔法链接 / GitHub / Google OAuth)            │
│  Postgres (用户/项目/对话/key/锁)                                │
│  Storage (文件内容寻址、tarball 快照)                            │
└────────────────────────────────────────────────────────────────┘
                         ▲
                         │
┌────────────────────────┴───────────────────────────────────────┐
│  外部：用户配置的 LLM（OpenAI / Anthropic / 兼容 baseUrl）      │
│  服务端代理调用，明文 key 仅活在请求闭包内                       │
└────────────────────────────────────────────────────────────────┘
```

### 1.3 三个核心不变量

1. **WebContainer FS = SSOT**：项目活跃状态以浏览器内 FS 为准，云端只是快照。
2. **明文 key 永不下发浏览器**：解密只在服务端 `/api/chat` 函数闭包内，不写日志、不入缓存。
3. **单项目严格独占编辑**：Postgres 行锁 + 90s 心跳 TTL，第二个标签被友好拒绝。

---

## 2. 技术栈与仓库结构

### 2.1 关键依赖

| 用途 | 选择 |
|---|---|
| 框架 | Nuxt 4 + Vue 3.4+ + TypeScript |
| AI SDK | `ai` + `@ai-sdk/vue` + `@ai-sdk/openai` + `@ai-sdk/anthropic` |
| 编辑器 | Monaco（`monaco-editor` + `monaco-editor-vue3`） |
| WebContainer | `@webcontainer/api` |
| 终端展示 | xterm.js |
| Markdown | `markdown-it` + Shiki 高亮 |
| 持久化（浏览器） | OPFS 原生 API + `idb-keyval` 兜底 |
| Supabase 客户端 | `@nuxtjs/supabase` |
| Schema 校验 | zod |
| UI 组件库 | **Nuxt UI v4** |
| 状态管理 | Pinia |
| BYOK 加密 | Node `crypto` AES-256-GCM |
| 部署 | Vercel（推荐）或 Cloudflare Pages |

### 2.2 Monorepo 结构（pnpm workspaces）

```
ai-coder/
├── apps/
│   └── web/                       # Nuxt 4 主应用（前端 + 服务端 API）
│       ├── pages/
│       │   ├── index.vue          # 落地页
│       │   ├── login.vue
│       │   └── projects/
│       │       ├── index.vue      # 项目列表（含"编辑中"标识）
│       │       └── [id].vue       # 三栏工作台
│       ├── components/
│       │   ├── workspace/
│       │   │   ├── FileTree.vue          # 左栏
│       │   │   ├── ChatPanel.vue         # 中栏
│       │   │   ├── Preview.vue           # 右栏（iframe）
│       │   │   ├── TerminalCard.vue      # 折叠式终端卡片
│       │   │   └── PartialStackPicker.vue # 部分指定时的栈追问卡片
│       │   └── settings/
│       │       └── ModelConfig.vue        # BYOK 设置
│       ├── composables/
│       │   ├── useWebContainer.ts        # 单例 boot / FS IO
│       │   ├── useAgent.ts               # 流式 Action 解析 + 工具调用
│       │   ├── useProjectSync.ts         # OPFS ↔ Supabase 增量同步
│       │   ├── useProjectLock.ts         # 锁申请 + 心跳 + 释放
│       │   └── useAuth.ts
│       ├── server/api/
│       │   ├── chat.post.ts              # LLM 流式代理
│       │   ├── projects/
│       │   │   ├── index.get.ts
│       │   │   ├── index.post.ts
│       │   │   └── [id]/
│       │   │       ├── index.get.ts
│       │   │       ├── lock.post.ts
│       │   │       ├── unlock.post.ts
│       │   │       ├── heartbeat.put.ts
│       │   │       ├── files/batch.post.ts
│       │   │       └── snapshots.post.ts
│       │   └── keys/
│       │       ├── index.get.ts
│       │       └── index.post.ts
│       └── nuxt.config.ts                # 关键：COOP/COEP headers
├── packages/
│   ├── agent-core/                       # 与 Nuxt 解耦的纯 TS 包
│   │   ├── prompts/
│   │   │   ├── system.ts
│   │   │   ├── action-protocol.ts
│   │   │   ├── tool-use-rules.ts
│   │   │   ├── templates/
│   │   │   │   └── nuxt4-fullstack.ts    # v1 唯一模板
│   │   │   └── context-builder.ts
│   │   ├── stream-parser.ts              # 解析 <ai-action> 流
│   │   ├── tools/                        # 工具调用模式
│   │   │   ├── list-files.ts
│   │   │   ├── read-file.ts
│   │   │   ├── write-file.ts
│   │   │   ├── apply-patch.ts
│   │   │   ├── delete-file.ts
│   │   │   ├── run-shell.ts
│   │   │   └── read-logs.ts
│   │   └── providers/
│   │       ├── openai.ts
│   │       ├── anthropic.ts
│   │       └── openai-compatible.ts
│   ├── shared-schema/                    # zod schema 前后端共享
│   │   ├── project.ts
│   │   ├── conversation.ts
│   │   ├── action.ts
│   │   └── api-contracts.ts
│   └── webcontainer-runtime/
│       ├── boot.ts                       # 单例 boot
│       ├── fs-watcher.ts                 # 文件变更监听 + 节流
│       ├── shell.ts                      # jsh 命令执行
│       └── opfs-mirror.ts                # OPFS 缓存层
├── supabase/
│   ├── migrations/                       # SQL DDL
│   └── seed.sql
└── pnpm-workspace.yaml
```

### 2.3 关键部署要求

`nuxt.config.ts` 必须配置：

```ts
nitro: {
  routeRules: {
    '/**': {
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'credentialless',
      },
    },
  },
}
```

否则 WebContainer 因缺少 SharedArrayBuffer 拒绝启动。

### 2.4 Nuxt 4 相关注意事项

v1 使用 **Nuxt 4**（非 Nuxt 3），实施时需注意以下差异：

| 项 | Nuxt 4 行为 |
|---|---|
| 目录结构 | 默认启用 `srcDir: 'app/'`，所有源码（pages / components / composables / layouts）放在 `app/` 下；`server/` 仍在仓库根（与 `app/` 同级）。本文档第 2.2 节的目录结构按此约定 |
| `@nuxtjs/supabase` 兼容性 | 必须使用兼容 Nuxt 4 的版本（≥ 1.5.x）；安装时锁定 minor 版本 |
| `@nuxt/ui` v4 | Nuxt UI v4 与 Nuxt 4 配套，组件 API、Tailwind v4 配置与 v3 有差异；实施时不要照搬 v3 文档 |
| Node 版本 | 要求 Node ≥ 20.9（Vercel / Cloudflare Pages 默认运行时已满足） |
| TypeScript | 默认更严格的类型推导，`strict: true` 必启用 |
| `useFetch` / `$fetch` | API 行为基本兼容 v3，但 SSR hydration 边界有微调，注意流式 SSE 接口写法 |
| 模板生成（agent-core） | `nuxt4-fullstack` 模板的脚手架文件必须按 Nuxt 4 的 `app/` 结构生成，而非 v3 的根目录结构 |

> **风险提示**：Nuxt 4 与 Nuxt UI v4 都是新版本，社区示例较少。实施时遇到不确定的 API 行为，优先查官方迁移文档（Nuxt 4 migration guide / Nuxt UI v4 release notes），不要凭 v3 经验猜。

---

## 3. 认证与数据模型

### 3.1 认证方式（v1）

| 方式 | v1 必做 |
|---|---|
| 邮箱 + 密码 | ✅ |
| 邮箱魔法链接 | ✅ |
| GitHub OAuth | ✅ |
| Google OAuth | ✅ |
| 邮箱验证 | ✅ |
| 密码重置 | ✅ |
| hCaptcha / Turnstile 注册防刷 | ✅ |

JWT 7 天，refresh token 90 天。邮件走自定义发件域（Resend / SES）。

### 3.2 完整数据模型

```sql
-- 用户由 auth.users 提供（Supabase 内置）

create table public.user_profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz default now()
);

create table public.user_model_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade,
  provider text check (provider in ('openai','anthropic','openai-compatible')),
  display_name text,                 -- 用户自定义昵称
  base_url text,                     -- 仅 openai-compatible 用
  api_key_ciphertext text not null,  -- AES-256-GCM 密文（含 IV）
  default_model text,
  is_default boolean default false,
  created_at timestamptz default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users on delete cascade,
  name text not null,
  description text,
  template text not null default 'nuxt4-fullstack',  -- v1 仅此一种
  tech_stack jsonb not null,                         -- 锁定后不可变
  tech_stack_source text,                            -- 'platform_default'|'user_explicit'|'llm_inferred'
  current_version int not null default 0,
  active_session_id uuid,                            -- 当前持锁会话
  active_session_expires_at timestamptz,             -- 锁过期时间
  last_opened_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  -- 预留 v2 用
  subscription_tier text default 'free'
);

create table public.project_files (
  project_id uuid references projects on delete cascade,
  path text,
  content_hash text not null,
  size int,
  storage_key text not null,         -- 'files/<hash>' 内容寻址
  updated_at timestamptz default now(),
  primary key (project_id, path)
);

create table public.project_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  version int not null,
  tarball_storage_key text not null,
  message text,                      -- "用户主动保存" / "切换项目自动"
  created_at timestamptz default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  role text check (role in ('user','assistant','system')),
  content_json jsonb not null,       -- 文本 + actions + tool_calls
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
```

### 3.3 Row-Level Security

```sql
alter table projects enable row level security;
create policy "owner_all" on projects
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

alter table project_files enable row level security;
create policy "files_owner" on project_files
  for all using (
    exists (select 1 from projects p
            where p.id = project_files.project_id
              and p.owner_id = auth.uid())
  );

-- 其余表（snapshots / conversations / drafts / model_configs）照此模板
```

### 3.4 Supabase Storage

- 桶 `project-content`（私有）：内容寻址文件，路径 `<owner_id>/<hash>`
- 桶 `project-snapshots`（私有）：tarball，路径 `<owner_id>/<project_id>/v<version>.tar.gz`
- 桶策略 RLS：只允许 owner 读写自己路径下的对象

### 3.5 严格独占编辑锁

```
锁字段: projects.active_session_id + active_session_expires_at
TTL:    90 秒
心跳:   编辑标签每 30 秒 PUT /api/projects/:id/heartbeat 续约

打开项目流程:
  POST /api/projects/:id/lock
    ├─ 无锁或锁过期 → 写入 active_session_id = 本次 sid, expires = now + 90s
    │                  返回 { ok: true }
    │                  前端启动 30s 心跳计时器
    │
    └─ 锁未过期且 sid != 本次 sid
       → 返回 409 + { heldByOther: true, lastActivityAt: ..., expiresAt: ... }
       → 前端展示友好提示:
          "项目正在另一标签/设备编辑中（最后活动 X 秒前）
           请先关闭其他编辑窗口后重试"
          [我已关闭，重试]
          (等待 30 秒后追加) [我确认那是我自己，强制释放锁]

关闭项目:
  beforeunload 事件 → navigator.sendBeacon('/api/projects/:id/unlock', { sid })
  正常关闭则锁立刻释放，下次秒开

强制释放（兜底）:
  POST /api/projects/:id/lock?force=true
    → 直接覆盖 active_session_id = 本次 sid
    → 原持锁标签下次心跳/保存会发现自己已不再持锁
       → 弹窗"编辑权已转移到其他地方，本地未保存修改：
              [导出 ZIP 留底] [丢弃，加载最新] [尝试合并（v1 不支持，跳过）]"

项目列表展示:
  每个项目 card 显示一个"编辑中"小标识（如果 active_session_expires_at > now）
```

锁是准入控制，**version 字段是保存兜底**：即使锁机制有边角漏洞，每次文件批量上传携带 `expectedVersion`，服务器比对失败返回 409 防止覆盖。

---

## 4. 持久化策略（C：文件级增量 + tarball 快照）

### 4.1 三类数据职责

| 数据 | 位置 | 同步策略 |
|---|---|---|
| 项目元数据（name / version / tech_stack） | Postgres | 单点写 |
| 文件清单（path / hash / storage_key） | `project_files` 表 | 文件级增量 |
| 文件内容 | Supabase Storage `project-content` 桶（按 hash 寻址） | 内容寻址自动去重 |
| 重大节点 tarball | Supabase Storage `project-snapshots` 桶 | 切换项目 / 关闭时打 |
| 浏览器缓存 | OPFS（按 projectId 分目录） | 与同步并行写 |
| 对话历史 | `conversations` 表 | 每轮即时写 |
| 草稿（用户在输入框打字但未发） | `conversation_drafts` 表 | 5s 节流写 |

### 4.2 打开旧项目

```
1. GET /api/projects/:id → 元数据 + current_version
2. 检查 OPFS：有缓存且 version 一致？
     是 → 直接从 OPFS 加载到 WebContainer（秒级）
     否 → 拉最新 tarball 快照 → 增量同步 version 差异文件
3. 并行加载 conversations + draft
4. WebContainer boot → mount FS → 跑 postScaffoldCommands
5. 端口 ready 后右栏 iframe 注入 dev server URL
```

### 4.3 编辑中节流自动保存

```
WebContainer fs-watcher 监听文件变更
  ↓ debounce 5s
批量处理:
  1. 计算每个变更文件的 sha256
  2. diff 出真正变化的（避免重传相同内容）
  3. 上传新内容到 Storage（hash 作为 key）
  4. POST /api/projects/:id/files/batch
     body: { files: [...], expectedVersion: N }
     ├─ 成功 → current_version = N+1
     └─ 409 → 提示"另一端已更新，请同步"
  5. 同时写入 OPFS 缓存
```

### 4.4 忽略列表（绝不同步）

`node_modules/`、`.git/`、`dist/`、`.nuxt/`、`.output/`、`.cache/`、`.vite/`、超 5MB 的二进制文件。

### 4.5 关闭项目

```
强制 flush 最后一次同步
异步触发 tarball 快照（不阻塞 UI）
关闭 WebContainer 实例
释放锁（sendBeacon）
```

### 4.6 跨设备

B 设备 OPFS 没缓存 → 走"打开旧项目"全量拉取路径。锁机制保证 A 设备未关时 B 设备拿不到编辑权。

---

## 5. Agent 内核

### 5.1 v1 仅默认 Nuxt 4 全栈（单栈策略）

- `projects.template` 永远 = `'nuxt4-fullstack'`
- `projects.tech_stack` = `{ frontend: 'nuxt4', ui: 'nuxt-ui', db: 'sqlite-libsql', source: 'platform_default' }`
- v1 不接受用户指定其他栈；如果用户消息明确要求 React/Java/Python 等，AI 礼貌告知 "v1 暂仅支持 Nuxt 4 全栈，后续版本将扩展"
- 模板注册中心 / 部分指定追问 / 跨栈派生这些机制在代码层留好接口，但只挂一个模板，避免 v2 大改

### 5.2 双模式判定

```
用户消息进入 ChatPanel
  ├─ 当前项目是「空白」（version=0）？  → 模式 A：流式 Action
  ├─ 用户消息明确要求「重写 / 从头来」？ → 模式 A：流式 Action
  └─ 其他情况                            → 模式 B：工具调用循环（maxSteps=12）
```

### 5.4 模式 A · 流式 Action 协议

模型按系统提示词输出：

```xml
<ai-response>
  <ai-message>给用户看的解释文本（Markdown）。</ai-message>
  <ai-artifact id="initial-scaffold" title="Vue 3 Todo App">
    <ai-action type="file" path="package.json">{ ... }</ai-action>
    <ai-action type="file" path="app.vue">...</ai-action>
    <ai-action type="shell">npm install</ai-action>
    <ai-action type="shell">npm run dev</ai-action>
  </ai-artifact>
</ai-response>
```

**前端流式解析器状态机：**

| 状态 | 触发事件 | 行为 |
|---|---|---|
| IDLE → IN_MESSAGE | 遇 `<ai-message>` | 中间面板气泡开始接收 chunks |
| → IN_ARTIFACT | 遇 `<ai-artifact>` | 准备接收 actions |
| → IN_FILE_ACTION | 遇 `<ai-action type="file" path="...">` | 左栏文件树创建占位（生成中）+ Monaco 流式写入 |
| → IN_SHELL_ACTION | 遇 `<ai-action type="shell">` | 中间面板插入终端卡片 |
| END | 遇 `</ai-action>` | 文件 → 写入 WebContainer FS / shell → 推入命令队列 |

### 5.4 模式 B · 工具调用循环

Vercel AI SDK 的 `streamText({ tools, maxSteps: 12 })`：

| 工具 | 参数 | 返回 |
|---|---|---|
| `list_files` | `{ path?: string }` | 文件树 JSON |
| `read_file` | `{ path }` | `{ content, hash }` |
| `write_file` | `{ path, content }` | `{ ok, hash }` |
| `apply_patch` | `{ path, unified_diff }` | `{ ok, hash }`；失败自动 fallback 到 `write_file` |
| `delete_file` | `{ path }` | `{ ok }` |
| `run_shell` | `{ cmd, cwd?, timeout_ms? }` | `{ stdout, stderr, exit_code }` |
| `read_logs` | `{ source: 'dev'\|'build' }` | 最近 N 行日志 |

**循环约束：**
- `maxSteps: 12` 硬上限
- 每轮调用前端展示卡片，**用户可点暂停 / 取消**
- 工具结果摘要后再喂回（如 `list_files` > 200 项截断 + 总数）
- 单工具响应体 > 50 KB 自动截断 + 警示模型

### 5.5 系统提示词分层

```
packages/agent-core/prompts/
├── system.ts                    # 人设、能力边界、必须遵守规约
├── action-protocol.ts           # 模式 A 用：详细 XML 语法 + 示例 + 陷阱
├── tool-use-rules.ts            # 模式 B 用：何时用 patch、何时停止
├── templates/
│   └── nuxt4-fullstack.ts       # 模板规约 + 基础脚手架文件清单
└── context-builder.ts           # 每轮注入文件树摘要 + dev 日志尾部
```

### 5.6 上下文管理

- 永远保留最近 12 条消息原文
- 更早 user 消息保原文（用户需求是 ground truth）
- 更早 assistant 消息压缩成"已完成 X / Y / Z"
- 每次请求开头注入：当前文件树（路径列表 + size，不含内容）+ 最近 dev 日志 200 行 + 当前激活模型
- 工具调用历史只保留最近 6 轮

### 5.7 服务端代理（`server/api/chat.post.ts`）

```ts
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readValidatedBody(event, chatRequestSchema.parse)
  // body: { projectId, mode: 'A'|'B', userMessage, modelConfigId }

  // 1. RLS + 应用层校验项目所有权
  // 2. 加载并解密用户 model_config（明文仅活在闭包）
  const cfg = await loadAndDecryptModelConfig(user.id, body.modelConfigId)
  const model = pickProvider(cfg)
  // 3. 构造 messages + tools
  const messages = await buildMessages(body.projectId, body.userMessage)

  if (body.mode === 'A') {
    return streamText({ model, messages, system: actionProtocolSystem })
      .toUIMessageStreamResponse()
  } else {
    return streamText({
      model, messages, tools,
      system: toolUseSystem,
      maxSteps: 12,
      onStepFinish: async ({ toolCalls, toolResults }) => {
        // 写入 conversations 表（含 token 计数）
      },
    }).toUIMessageStreamResponse()
  }
})
```

### 5.8 速率限制

per-user `/api/chat` 每分钟 30 次（即使 BYOK，防止平台带宽滥用）。

### 5.9 错误恢复

| 错误 | 处理 |
|---|---|
| 模型输出非合法 XML | fallback：当作普通消息显示 + 重试按钮 |
| `npm install` 卡 90s 无输出 | 超时 + 显示日志尾部 + "换镜像或重试" |
| 依赖含 native binding | dev 日志 → 模型下一轮读到 → 自动换库 |
| 工具循环无限自调 | maxSteps 兜底 + 前端取消 |
| 流式 SSE 中断 | v1 提示用户重试；v1.1 加 last_seq 续传 |

---

## 6. WebContainer 集成与右栏预览

### 6.1 单例 boot

```ts
let instance: WebContainer | null = null
let bootPromise: Promise<WebContainer> | null = null

export async function getWebContainer(): Promise<WebContainer> {
  if (instance) return instance
  if (bootPromise) return bootPromise
  bootPromise = WebContainer.boot({
    coep: 'credentialless',
    workdirName: 'project',
  })
  instance = await bootPromise
  return instance
}

export async function loadProject(files: FileSystemTree, cmds: string[]) {
  const wc = await getWebContainer()
  await wc.fs.rm('/', { recursive: true, force: true })
  await wc.mount(files)
  for (const cmd of cmds) {
    const p = await wc.spawn('jsh', ['-c', cmd])
    const code = await p.exit
    if (code !== 0) throw new BootError(cmd, code)
  }
}
```

### 6.2 文件变更监听

`watchWebContainerFs` 5s debounce 批量收集 → 写 OPFS + 调用 `/api/projects/:id/files/batch`（含 `expectedVersion`）。详见第 4 节。

### 6.3 右栏 iframe 通道

```ts
const wc = await getWebContainer()
wc.on('server-ready', (port, url) => {
  previewSrc.value = url     // WebContainer 暴露的预览 URL
})
```

预览面板提供：
- 设备尺寸切换（桌面 / 平板 / 手机 375px，**为 v1.1 H5 壳铺路**）
- "在新标签打开"按钮
- "刷新"按钮
- 终端折叠面板
- dev server 健康指示器

### 6.4 终端卡片（中间对话面板默认折叠）

```
Shell action 解析 → 在对话面板追加终端卡片（折叠态，只显示最后一行 + 状态）
点击卡片展开 → xterm.js 全量输出
失败时:
  红色 ✗ + 卡片保持展开
  显示 "把错误反馈给 AI 修复" 按钮
    点击 → 自动构造下一轮: 退出码 + 末尾 50 行 + "刚才命令失败了，请修复"
```

### 6.5 长跑服务（dev server）

```
解析到 npm run dev:
  spawn 但不等 exit
  监听 server-ready 事件
  60s 无 ready → 标红 + 终端日志
```

### 6.6 常见踩坑预防

| 坑 | 处理 |
|---|---|
| npm registry 慢 | settings 提供镜像可选 + 写入生成的 `.npmrc` |
| native binding（`better-sqlite3`） | 模板规约禁用，推 `libsql` / `sql.js` |
| iframe 显示空白 | `key=url+timestamp` 强制重渲染 |
| 剪贴板权限 | 走主框架 `navigator.clipboard`，不放 iframe 内 |
| OPFS quota（Safari ~1GB） | 检测 80% 提示清理，只缓存最近 5 个项目 |

---

## 7. BYOK 多模型适配

### 7.1 三个 Provider 适配

```ts
type ProviderConfig =
  | { kind: 'openai'; apiKey: string; model: string }
  | { kind: 'anthropic'; apiKey: string; model: string }
  | { kind: 'openai-compatible'; apiKey: string; baseUrl: string; model: string }

export function pickProvider(cfg: ProviderConfig) {
  switch (cfg.kind) {
    case 'openai':       return openai({ apiKey: cfg.apiKey })(cfg.model)
    case 'anthropic':    return anthropic({ apiKey: cfg.apiKey })(cfg.model)
    case 'openai-compatible':
      return createOpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseUrl })(cfg.model)
  }
}
```

`openai-compatible` 覆盖 DeepSeek / Moonshot / 智谱 / 通义兼容端点 / OpenRouter / vLLM 等。

### 7.2 加密存储

```
保存:
  HTTPS POST /api/keys → 服务端用 MASTER_ENCRYPTION_KEY (32 字节, env var)
  AES-256-GCM: cipher = AES_GCM(plaintext, master, random_iv_12)
  存格式: base64(iv) + ':' + base64(cipher_with_tag)
  写入 user_model_configs.api_key_ciphertext
  返回前端 key 字段永远脱敏 "sk-***...***last4"

读取（仅 /api/chat 内部）:
  ciphertext → AES-GCM 解密 → plaintext 仅在函数闭包
  → 构造 SDK client → 发起 LLM 调用
  → 函数返回时 plaintext 被 GC
  → 日志/审计仅记 model_config_id
```

Master key 管理：
- Vercel Environment Variables（部署面板配）
- 自身轮转策略推到 v2

### 7.3 settings 推荐型号清单

| Provider | 推荐型号 |
|---|---|
| OpenAI | `gpt-5` / `gpt-5-mini` |
| Anthropic | `claude-opus-4-7` / `claude-sonnet-4-6` |
| openai-compatible | `deepseek-chat` / `qwen-max` |

### 7.4 安全 / 合规

| 项 | 措施 |
|---|---|
| key 不下发浏览器 | 任何 API 响应里 key 字段都是脱敏 |
| key 不入日志 | logger redact 规则扫 `key/Authorization/Bearer` |
| key 加密 at rest | AES-256-GCM + IV per record |
| 速率限制 | per-user 每分钟 30 次 `/api/chat` |
| **SSRF 防御** | baseUrl 阻止 `localhost` / `127.0.0.1` / `192.168.*` / `10.*` / `172.16-31.*` |
| key 入库前校验 | 发一次最小测试调用，失败拒绝保存 |
| 账户删除 | cascade 删 model_configs + 项目 + 对话 |

> **注**：v1 不支持用户在自己电脑跑 Ollama localhost 直连（受 SSRF 拦截）。v2 若要支持，需另设计浏览器直连通道。

### 7.5 v1 简化：主辅模型不分离

模板选择 / 意图分类等轻量调用全部走用户主 key。v1.1 再做主辅分离。

---

## 8. v1 范围红线

**v1 不做：**
- 平台默认 LLM key、免费额度、计费系统
- H5 手机壳预览（v1.1）
- App / 小程序生成
- 非 Node 后端的运行预览
- 非 Node 后端的代码生成（v1 单栈 = Nuxt 4，v2 扩展）
- 多人协同编辑 / 实时光标
- Git 集成 / 推送到 GitHub
- 项目部署到公开 URL
- 主辅模型分离
- Ollama localhost 直连
- Master key 轮转
- 隧道接入用户本地后端
- 模板注册中心多模板（结构留好，仅挂 1 个）

---

## 9. 时间估算（v1 单栈，约 6 周）

| 阶段 | 内容 | 周次 |
|---|---|---|
| 基础设施 | Nuxt 4 + Supabase + Nuxt UI + Auth + RLS + CI + Vercel + COOP/COEP | 1.0 |
| 三栏 Shell | 路由 / 布局 / 项目列表 / Monaco / 文件树 / 对话面板骨架 | 0.8 |
| WebContainer 内核 | boot 单例 / FS IO / 命令执行 / 终端卡片 / iframe 预览 | 1.2 |
| 持久化 | OPFS + 增量同步 + tarball + version 乐观锁 + 严格锁 + 心跳 + sendBeacon | 1.0 |
| Agent 模式 A | 流式 Action 解析 + 状态机 + 提示词 + Nuxt 模板 | 1.0 |
| Agent 模式 B | 7 个工具 + tool-use 循环 + 上下文管理 | 0.7 |
| BYOK | 加密存储 + provider 适配 + settings UI + SSRF 防御 | 0.5 |
| 调试 / 内测 / QA / 文档 | 端到端跑通 + prompt 打磨 | 0.8 |
| **合计** | | **~7 周** |

> 备注：原始预估"约 6 周"是较激进口径；上面拆细后给出更接近真实的 ~7 周。开发实际值取决于团队规模和并行度。

---

## 10. 成本估算（月度，假设月活 100 / 人均 5 项目）

| 项 | 量级 | 月费 |
|---|---|---|
| Vercel Pro 或 Cloudflare Pages | 1 | $20 |
| Supabase Pro | Postgres + Storage | $25 |
| LLM 调用 | BYOK，用户自付 | $0 |
| WebContainer 商业 license | StackBlitz 按 MAU 谈 | $100–500（待询） |
| Resend 邮件 | < 10K 封 | $0–20 |
| 域名 + 证书 | | ~$2 |
| 监控（Axiom / BetterStack） | 免费层 | $0 |
| **合计（含 WC license 中位）** | | **~$200–300** |

---

## 11. 已确认的关键决策清单

> 这一节是设计中"用户已拍板"的事项汇总，写在这里方便后续 plan / 实施时无歧义。

| # | 决策项 | 选择 |
|---|---|---|
| 1 | MVP 范围 | Web + H5 兼容（H5 壳推 v1.1） |
| 2 | 使用场景 | 公开 SaaS |
| 3 | 沙箱 | WebContainer（接受商业 license） |
| 4 | 主技术栈 | Nuxt 4 + Vue |
| 5 | BYOK 策略 | v1 纯 BYOK（不提供平台 key 与额度，v2 再加） |
| 6 | 后端服务 | Supabase 一站式 |
| 7 | Agent 模式 | 混合：模式 A（首生成）+ 模式 B（增量改） |
| 8 | MVP 完成度 | "能跳动"级（v1 单栈，~7 周） |
| 9 | 持久化策略 | C：文件级增量 + tarball 节点快照 |
| 10 | OAuth | GitHub + Google 全做 |
| 11 | 多端冲突处理 | 严格独占锁 + 友好拒绝 + 90s 心跳 + sendBeacon + 30 秒后强制释放按钮 |
| 12 | UI 组件库 | Nuxt UI v4 |
| 13 | 右栏预览范围 | 只跑前端（v2 honest mode 加 mock 自动生成） |
| 14 | 默认栈 | v1 平台硬编码 Nuxt 4，v2 加模板注册中心 + 部分指定追问（追问另一端） |
| 15 | 模板选择器/意图分类调用 | v1 走用户主 key（不分主辅） |
| 16 | SSRF 防御 | v1 启用，禁 localhost / 私有 IP（Ollama 暂不支持） |

---

## 12. 实施前的开放问题（不阻塞 spec，但 plan 阶段需明确）

1. **Nuxt 4 模板的基础脚手架文件清单**：需要详细定义初始 `package.json` / `nuxt.config.ts` / `app.vue` / `server/` 目录结构 / `assets/` 等。
2. **MSW mock 在 v1 是否引入**：v1 默认 Nuxt 全栈，后端用 Nitro 直接跑，不一定需要 mock。建议 v1 不引入，留到 v2 honest mode 使用。
3. **付费层 schema 字段**：`subscription_tier` 默认 `'free'` 已留好，无需更多字段，但 v2 启动时要规划价格档。
4. **Master key 轮转预案**：v1 不做，但需文档说明操作流程（导出 → 重加密 → 切换）。
5. **强制释放锁的审计日志**：是否单独建表记录"谁强制释放了谁"？v1 可写入 `conversations` 表的 system 消息中。

---

## 13. 下一步

→ 调用 writing-plans skill 把本文档转化为详细的实施计划（任务粒度、依赖、并行度）。
