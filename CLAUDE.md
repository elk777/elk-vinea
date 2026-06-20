# CLAUDE.md

> Claude Code 在本仓库工作时必读。规则越靠前优先级越高。
> 完整背景：`/docs/00-总览.md` 与 `/docs/10-v1-MVP设计.md`。

---

## 1. 项目身份

- 产品：AI Coding Agent 平台（公开 SaaS，浏览器内三栏工作台）
- 当前阶段：**v1 MVP**。除 v1 外的特性一律不实施。
- v1 范围：Nuxt 4 单栈 + WebContainer + Supabase + BYOK，目标 6-7 周交付。

---

## 2. 不可违反的不变量（违反即破坏式改动，需用户明确批准）

**架构：**
1. WebContainer FS 是项目状态的 single source of truth；云端只是快照。禁止"云端权威 + 双向同步"。
2. 同一项目同时只能有一个编辑会话持锁：`active_session_id` + 90s TTL + 30s 心跳 + `sendBeacon` 释放。
3. 所有文件批量上传必须携带 `expectedVersion`，服务端比对失败返回 409。

**安全：**
1. 明文 LLM key 永不下发浏览器：密文存 Postgres，仅在 `/api/chat` 闭包内解密，不写日志、不入缓存。任何返回前端的 key 字段必须脱敏为 `sk-***...last4`。
2. 所有用户数据表必须开 RLS，按 `auth.uid()` 隔离。
3. SSRF 防御：BYOK 的 `baseUrl` 服务端拒绝 `localhost` / `127.0.0.1` / `0.0.0.0` / `10.*` / `172.16-31.*` / `192.168.*` / `169.254.*`。
4. `/api/chat` per-user 限流 ≤ 30 次/分钟。`/api/keys` 入库前必须发一次最小测试调用验证 key 有效。

**部署：**
1. `nuxt.config.ts` 必须配 `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: credentialless`，否则 WebContainer 拒启动。

---

## 3. 技术栈（钉死，不混用替代品）

| 用途 | 选择 |
|---|---|
| 框架 | Nuxt 4 + Vue 3.4+ + TypeScript（strict）；默认 `srcDir: 'app/'`，源码全部放 `app/` 下，`server/` 在仓库根 |
| AI SDK | `ai` + `@ai-sdk/vue` + `@ai-sdk/openai` + `@ai-sdk/anthropic` |
| 沙箱 | `@webcontainer/api` |
| 编辑器 / 终端 | `monaco-editor-vue3` / `xterm.js` |
| UI | Nuxt UI v4（与 v3 不兼容，组件 API / Tailwind v4 配置有差异，不要照搬 v3 文档） |
| 后端 | Supabase（Auth + Postgres + Storage） |
| 状态 / Schema | Pinia / zod |
| 浏览器缓存 | OPFS（`idb-keyval` 兜底） |
| Monorepo / 包管理 | pnpm workspaces |
| 部署 | Vercel 首选 |

**禁止：** React/Svelte 组件 · Redis（v1.1+） · CRDT 库 · 自建 WebSocket for chat · 把 LLM key 暴露到浏览器的任何方案 · native binding 依赖（如 `better-sqlite3`，模板里要禁）。

---

## 4. v1 范围红线（**坚决不做**，即使顺手）

平台默认 key / 免费额度 / 计费 · H5 手机壳（仅做尺寸切换） · App / 小程序 · 多个项目模板（仅 `nuxt4-fullstack`） · 部分指定追问 UI · 跨栈派生工具 · Honest mode · MSW 自动生成 · ZIP 下载 · 流式断线续传 · 多人协同 · Git 集成 · 一键部署公网 · Ollama localhost 直连 · 主辅模型分离 · Master key 轮转 · 错误自动喂回。

发现"顺便就能加"时**停**，写进 v1.1 候选清单，不要在 v1 实施。

---

## 5. 决策与文档对齐

- `docs/10-v1-MVP设计.md` § 11 的决策清单已与用户对齐，**禁止反向改动**。如要调整：先与用户讨论 → 更新 spec → 再写代码。
- spec 缺失细节 → 补写到 § 12（开放问题）+ 标日期 → 再实施
- spec 明显错误或实施障碍 → **停下**，向用户报告
- 数据模型 / API 契约 / 范围调整 → 必须同步更新 spec
- 不要新建散落的 README / NOTES / TODO，文档统一进 `docs/`

---

## 6. 代码与工作流要点

- **YAGNI**：不为未来抽象，不留无用 hook，不写未使用的导出
- **不写注释**，除非 WHY 非显然；不写实现细节注释、任务引用、版本引用
- **不裹无用 try/catch**；错误边界只在外层（API handler / composable 入口）
- **不做内部调用的防御性校验**；只在系统边界（用户输入 / 外部 API）用 zod 校验
- **新依赖必须先问**："为什么不能用已有的或原生 API"
- TypeScript `strict: true`；禁 `any` 与 `@ts-ignore`；公开导出函数显式返回类型
- API 边界类型从 `packages/shared-schema/` 推导，不在两端各自定义
- 单文件 >400 行考虑拆，>600 行视为 smell
- 提示词集中放 `packages/agent-core/prompts/`；provider 适配集中放 `packages/agent-core/providers/`
- 实施前必须先有 plan（调用 `writing-plans` skill）；任务粒度 ≤ 0.5 天；每 task 一个 commit
- commit 中文，格式 `<type>: <subject>`；禁 commit `.env*`（除 `.env.example`）/ Supabase service_role key / 任何测试 key

---

## 7. 模型 ID（文档与示例代码中使用）

- OpenAI: `gpt-5` / `gpt-5-mini`
- Anthropic: `claude-opus-4-7`（首选）/ `claude-sonnet-4-6` / `claude-haiku-4-5`
- openai-compatible: `deepseek-chat` / `qwen-max` 等

不要写过时的 `gpt-4` / `claude-3-opus`。

---

## 8. 冲突仲裁

- 本文件 vs spec：**安全与不变量类**以本文件为准（更保守）；**业务范围与技术选型**以 spec 为准（更详细）
- 本文件 vs 用户当前消息：**用户消息优先**，但**先提醒"该改动违反 CLAUDE.md § X"**，等用户确认后执行
- 遇引入新依赖 / 修改不变量 / 触及红线时**立刻停**，向用户报告
