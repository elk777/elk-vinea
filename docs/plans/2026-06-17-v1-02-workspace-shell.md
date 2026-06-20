# v1 MVP 实施计划 · 02 三栏工作台 Shell

> **For agentic workers:** REQUIRED SUB-SKILL: 用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐 task 执行。步骤用 checkbox（`- [ ]`）跟踪。

**Goal:** 搭出可登录后使用的应用骨架：项目列表页（含"编辑中"标识 + 新建项目）、三栏工作台布局（左 Monaco 文件树 / 中对话面板 / 右预览占位），以及 `/api/projects` CRUD 与 Pinia 工作台 store。本计划只交付**结构与静态交互**，WebContainer、同步、Agent 留给 03–06。

**Architecture:** 页面 `pages/projects/index.vue`（列表）与 `pages/projects/[id].vue`（工作台）。工作台用 CSS grid 三栏布局，三个子组件（`FileTree` / `ChatPanel` / `Preview`）通过 Pinia `useWorkspaceStore` 共享当前项目状态。文件树数据 v1 先从一个内存 `FileNode` 树渲染（真实 FS 接入在 03）。`/api/projects` 走 Supabase + `requireUser`。

**Tech Stack:** Nuxt 4 pages/路由 · Nuxt UI v4 · Pinia · monaco-editor-vue3 · `@elk/shared-schema`

## Global Constraints

> 继承 00 / 01 计划 Global Constraints 全部条款。本计划额外强调：

- API 边界类型从 `@elk/shared-schema` 推导（不在前后端各写一份）。
- 工作台路由必须登录才可访问（`@nuxtjs/supabase` 默认中间件已覆盖，`/` 在 exclude 列表）。
- 文件 >400 行考虑拆；三栏子组件各自独立文件。
- Monaco 必须按需 client-only 加载（SSR 不渲染编辑器）。

## File Structure

```
apps/web/
├── app/
│   ├── pages/projects/
│   │   ├── index.vue                 # 项目列表（含编辑中标识 + 新建）
│   │   └── [id].vue                  # 三栏工作台容器
│   ├── components/workspace/
│   │   ├── FileTree.vue              # 左栏：树 + Monaco
│   │   ├── ChatPanel.vue             # 中栏：消息列表 + 输入框骨架
│   │   └── Preview.vue               # 右栏：iframe 占位 + 工具条
│   ├── stores/
│   │   └── workspace.ts              # Pinia：当前项目 / 文件树 / 选中文件
│   └── composables/
│       └── useProjectsApi.ts         # 列表/新建/读取 项目的前端封装
├── server/api/projects/
│   ├── index.get.ts                  # 列表
│   ├── index.post.ts                 # 新建
│   └── [id]/index.get.ts             # 单项目读取
packages/shared-schema/src/
└── api-contracts.ts                  # 新建：API 请求/响应 schema
```

---

### Task 1: API 契约 schema

**Files:**
- Create: `packages/shared-schema/src/api-contracts.ts`
- Modify: `packages/shared-schema/src/index.ts`
- Test: `packages/shared-schema/test/api-contracts.test.ts`

**Interfaces:**
- Produces:
  - `createProjectRequestSchema` → `{ name: string; description?: string }`
  - `projectListItemSchema` → `ProjectListItem`（`{ id, name, description, current_version, last_opened_at, is_editing: boolean }`）
  - `projectListResponseSchema` → `{ projects: ProjectListItem[] }`
  - 后续 03–07 的 API 计划继续往本文件追加契约。

- [ ] **Step 1: 写失败测试 `test/api-contracts.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import { createProjectRequestSchema, projectListItemSchema } from '../src/index'

describe('api-contracts', () => {
  it('新建项目请求需要 name', () => {
    expect(() => createProjectRequestSchema.parse({})).toThrow()
    expect(createProjectRequestSchema.parse({ name: 'demo' }).name).toBe('demo')
  })
  it('列表项含 is_editing 布尔', () => {
    const item = projectListItemSchema.parse({
      id: '11111111-1111-1111-1111-111111111111',
      name: 'demo', description: null, current_version: 0,
      last_opened_at: null, is_editing: false,
    })
    expect(item.is_editing).toBe(false)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm --filter @elk/shared-schema test api-contracts`
Expected: FAIL —— 找不到导出。

- [ ] **Step 3: 写 `src/api-contracts.ts`**

```ts
import { z } from 'zod'

export const createProjectRequestSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
})
export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>

export const projectListItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  current_version: z.number().int(),
  last_opened_at: z.string().datetime().nullable(),
  is_editing: z.boolean(),
})
export type ProjectListItem = z.infer<typeof projectListItemSchema>

export const projectListResponseSchema = z.object({
  projects: z.array(projectListItemSchema),
})
export type ProjectListResponse = z.infer<typeof projectListResponseSchema>
```

- [ ] **Step 4: 追加到 `src/index.ts`**

```ts
export * from './api-contracts'
```

- [ ] **Step 5: 跑测试确认通过**

Run: `pnpm --filter @elk/shared-schema test api-contracts`
Expected: PASS。

- [ ] **Step 6: commit**

```bash
git add packages/shared-schema
git commit -m "feat: shared-schema 新增项目 API 契约 schema"
```

---

### Task 2: GET /api/projects（列表）

**Files:**
- Create: `apps/web/server/api/projects/index.get.ts`
- Test: `apps/web/server/api/projects/index.get.test.ts`

**Interfaces:**
- Consumes: `requireUser`（01 Task 9）、`projectListItemSchema`。
- Produces: 返回当前用户项目列表，`is_editing = active_session_expires_at > now()`。

- [ ] **Step 1: 写失败测试**

```ts
import { describe, it, expect } from 'vitest'
import { projectListResponseSchema } from '@elk/shared-schema'

describe('projects list response shape', () => {
  it('空列表符合 schema', () => {
    expect(projectListResponseSchema.parse({ projects: [] }).projects).toEqual([])
  })
})
```

> 说明：handler 自身依赖 Nuxt 运行时，端到端测试在 QA 阶段做；此处先用契约测试守住返回形状（TDD 红→绿仍以 schema 为锚）。

- [ ] **Step 2: 跑测试确认通过（契约已存在）**

Run: `pnpm --filter @elk/shared-schema test`
Expected: PASS。

- [ ] **Step 3: 写 `index.get.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import { projectListResponseSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('projects')
    .select('id,name,description,current_version,last_opened_at,active_session_expires_at')
    .eq('owner_id', user.id)
    .order('last_opened_at', { ascending: false, nullsFirst: false })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  const now = Date.now()
  const projects = (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    current_version: p.current_version,
    last_opened_at: p.last_opened_at,
    is_editing: !!p.active_session_expires_at
      && new Date(p.active_session_expires_at).getTime() > now,
  }))
  return projectListResponseSchema.parse({ projects })
})
```

- [ ] **Step 4: 手动验证（需登录态）**

Run: dev server 登录后浏览器执行 `await $fetch('/api/projects')`（或 02 Task 6 页面加载）。
Expected: 返回 `{ projects: [] }`（新账号空列表）。

- [ ] **Step 5: commit**

```bash
git add apps/web/server/api/projects/index.get.ts apps/web/server/api/projects/index.get.test.ts
git commit -m "feat: 新增 GET /api/projects 列表接口"
```

---

### Task 3: POST /api/projects（新建）

**Files:**
- Create: `apps/web/server/api/projects/index.post.ts`

**Interfaces:**
- Consumes: `requireUser`、`createProjectRequestSchema`、`techStackSchema`。
- Produces: 插入一行 `projects`，硬编码 `template='nuxt4-fullstack'`、平台默认 `tech_stack`，返回 `{ id }`。后续工作台用此 id 路由。

- [ ] **Step 1: 写 `index.post.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import { createProjectRequestSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

const PLATFORM_TECH_STACK = {
  frontend: 'nuxt4', ui: 'nuxt-ui', db: 'sqlite-libsql', source: 'platform_default',
} as const

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readValidatedBody(event, createProjectRequestSchema.parse)
  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('projects')
    .insert({
      owner_id: user.id,
      name: body.name,
      description: body.description ?? null,
      template: 'nuxt4-fullstack',
      tech_stack: PLATFORM_TECH_STACK,
      tech_stack_source: 'platform_default',
      last_opened_at: new Date().toISOString(),
    })
    .select('id')
    .single()
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { id: data.id }
})
```

- [ ] **Step 2: 手动验证**

Run: 登录后浏览器 `await $fetch('/api/projects', { method: 'POST', body: { name: 't1' } })`。
Expected: 返回 `{ id: '<uuid>' }`；再调 GET 列表能看到该项目，`is_editing=false`。

- [ ] **Step 3: commit**

```bash
git add apps/web/server/api/projects/index.post.ts
git commit -m "feat: 新增 POST /api/projects 新建接口（硬编码 nuxt4 栈）"
```

---

### Task 4: GET /api/projects/:id（单项目）

**Files:**
- Create: `apps/web/server/api/projects/[id]/index.get.ts`

**Interfaces:**
- Consumes: `requireUser`、`projectSchema`。
- Produces: 返回完整 project 行（含 version / 锁字段），并把 `last_opened_at` 刷为 now。404 当 id 不属于该用户。

- [ ] **Step 1: 写 `[id]/index.get.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import { projectSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')
  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('projects').select('*').eq('id', id).eq('owner_id', user.id).single()
  if (error || !data) throw createError({ statusCode: 404, statusMessage: '项目不存在' })
  await client.from('projects')
    .update({ last_opened_at: new Date().toISOString() }).eq('id', id)
  return projectSchema.parse(data)
})
```

- [ ] **Step 2: 手动验证**

Run: 用 Task 3 返回的 id：`await $fetch('/api/projects/<id>')`。
Expected: 返回完整 project，`tech_stack.frontend='nuxt4'`，`current_version=0`。

- [ ] **Step 3: commit**

```bash
git add apps/web/server/api/projects/[id]/index.get.ts
git commit -m "feat: 新增 GET /api/projects/:id 单项目接口"
```

---

### Task 5: Pinia 工作台 store

**Files:**
- Create: `apps/web/app/stores/workspace.ts`
- Test: `apps/web/app/stores/workspace.test.ts`
- Modify: `apps/web/nuxt.config.ts`（加 `@pinia/nuxt`）
- Modify: `apps/web/package.json`

**Interfaces:**
- Produces: `useWorkspaceStore` —— state `{ project: Project|null; fileTree: FileNode[]; selectedPath: string|null }`；actions `setProject(p)`、`selectFile(path)`、`setFileTree(nodes)`。`FileNode` 类型在此定义并导出，03 计划的 FS watcher 复用。

- [ ] **Step 1: 装 Pinia**

Run: `pnpm --filter @elk/web add pinia @pinia/nuxt`
Expected: 写入依赖。

- [ ] **Step 2: nuxt.config 注册**

`modules` 数组追加 `'@pinia/nuxt'`：

```ts
modules: ['@nuxtjs/supabase', '@nuxt/ui', '@pinia/nuxt'],
```

- [ ] **Step 3: 写失败测试 `stores/workspace.test.ts`**

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useWorkspaceStore } from './workspace'

beforeEach(() => setActivePinia(createPinia()))

describe('workspace store', () => {
  it('selectFile 设置选中路径', () => {
    const s = useWorkspaceStore()
    s.selectFile('app.vue')
    expect(s.selectedPath).toBe('app.vue')
  })
  it('setFileTree 替换文件树', () => {
    const s = useWorkspaceStore()
    s.setFileTree([{ name: 'app.vue', path: 'app.vue', type: 'file' }])
    expect(s.fileTree).toHaveLength(1)
  })
})
```

- [ ] **Step 4: 跑测试确认失败**

Run: `pnpm --filter @elk/web test stores/workspace`
Expected: FAIL —— 找不到 store。

- [ ] **Step 5: 写 `stores/workspace.ts`**

```ts
import { defineStore } from 'pinia'
import type { Project } from '@elk/shared-schema'

export interface FileNode {
  name: string
  path: string
  type: 'file' | 'dir'
  children?: FileNode[]
}

interface WorkspaceState {
  project: Project | null
  fileTree: FileNode[]
  selectedPath: string | null
}

export const useWorkspaceStore = defineStore('workspace', {
  state: (): WorkspaceState => ({ project: null, fileTree: [], selectedPath: null }),
  actions: {
    setProject(p: Project) { this.project = p },
    setFileTree(nodes: FileNode[]) { this.fileTree = nodes },
    selectFile(path: string) { this.selectedPath = path },
  },
})
```

- [ ] **Step 6: 跑测试确认通过**

Run: `pnpm --filter @elk/web test stores/workspace`
Expected: PASS。

- [ ] **Step 7: commit**

```bash
git add apps/web/app/stores apps/web/nuxt.config.ts apps/web/package.json pnpm-lock.yaml
git commit -m "feat: 新增 Pinia 工作台 store 与 FileNode 类型"
```

---

### Task 6: 项目列表页

**Files:**
- Create: `apps/web/app/composables/useProjectsApi.ts`
- Create: `apps/web/app/pages/projects/index.vue`

**Interfaces:**
- Consumes: GET/POST `/api/projects`、`ProjectListItem`。
- Produces: 列表渲染每个项目 card（名称 + 描述 + "编辑中"徽标 when `is_editing`）+ "新建项目"按钮 → 创建后跳 `/projects/:id`。

- [ ] **Step 1: 写 `useProjectsApi.ts`**

```ts
import type { ProjectListResponse, CreateProjectRequest } from '@elk/shared-schema'

export function useProjectsApi() {
  async function list(): Promise<ProjectListResponse> {
    return await $fetch('/api/projects')
  }
  async function create(body: CreateProjectRequest): Promise<{ id: string }> {
    return await $fetch('/api/projects', { method: 'POST', body })
  }
  return { list, create }
}
```

- [ ] **Step 2: 写 `pages/projects/index.vue`**

```vue
<script setup lang="ts">
import type { ProjectListItem } from '@elk/shared-schema'
const { list, create } = useProjectsApi()
const { data, refresh } = await useAsyncData('projects', () => list())
const newName = ref('')
const creating = ref(false)

async function onCreate() {
  if (!newName.value.trim()) return
  creating.value = true
  const { id } = await create({ name: newName.value.trim() })
  navigateTo(`/projects/${id}`)
}
</script>
<template>
  <div class="max-w-4xl mx-auto p-6 space-y-6">
    <div class="flex gap-2">
      <UInput v-model="newName" placeholder="新项目名称" class="flex-1" />
      <UButton :loading="creating" @click="onCreate">新建项目</UButton>
    </div>
    <div class="grid grid-cols-2 gap-4">
      <UCard
        v-for="p in (data?.projects as ProjectListItem[] ?? [])" :key="p.id"
        class="cursor-pointer" @click="navigateTo(`/projects/${p.id}`)"
      >
        <div class="flex items-center justify-between">
          <h3 class="font-semibold">{{ p.name }}</h3>
          <UBadge v-if="p.is_editing" color="warning" variant="subtle">编辑中</UBadge>
        </div>
        <p class="text-sm text-gray-500">{{ p.description || '暂无描述' }}</p>
      </UCard>
    </div>
  </div>
</template>
```

- [ ] **Step 3: 手动验证**

Run: dev server 登录后访问 `/projects`。
Expected: 看到 Task 3 创建的项目 card；输入名称点"新建项目"成功跳到 `/projects/:id`（工作台页 Task 7 才建，先确认路由跳转）。

- [ ] **Step 4: commit**

```bash
git add apps/web/app/composables/useProjectsApi.ts apps/web/app/pages/projects/index.vue
git commit -m "feat: 新增项目列表页（含编辑中标识与新建）"
```

---

### Task 7: 三栏工作台容器布局

**Files:**
- Create: `apps/web/app/pages/projects/[id].vue`

**Interfaces:**
- Consumes: GET `/api/projects/:id`、`useWorkspaceStore`。
- Produces: 加载项目写入 store，渲染三栏 grid：左 `<FileTree>`、中 `<ChatPanel>`、右 `<Preview>`（三组件在 Task 8 实现，先用占位组件名引用）。

- [ ] **Step 1: 写 `pages/projects/[id].vue`**

```vue
<script setup lang="ts">
import type { Project } from '@elk/shared-schema'
const route = useRoute()
const store = useWorkspaceStore()
const { data } = await useAsyncData(`project-${route.params.id}`,
  () => $fetch<Project>(`/api/projects/${route.params.id}`))
watchEffect(() => { if (data.value) store.setProject(data.value) })
</script>
<template>
  <div class="h-screen grid grid-cols-[280px_1fr_1fr] divide-x divide-gray-200">
    <WorkspaceFileTree />
    <WorkspaceChatPanel />
    <WorkspacePreview />
  </div>
</template>
```

- [ ] **Step 2: 临时占位组件（让页面可渲染）**

为让 Step 3 验证不报错，先在 Task 8 之前创建三个最小占位（Task 8 会替换为真实实现）。此处先建空壳：

`app/components/workspace/FileTree.vue`、`ChatPanel.vue`、`Preview.vue` 各写：

```vue
<template><div class="p-4 text-sm text-gray-400">占位</div></template>
```

- [ ] **Step 3: 手动验证布局**

Run: dev server 访问 `/projects/<id>`。
Expected: 三栏可见（左 280px，中右等分），无报错。

- [ ] **Step 4: commit**

```bash
git add apps/web/app/pages/projects/[id].vue apps/web/app/components/workspace
git commit -m "feat: 新增三栏工作台容器与占位子组件"
```

---

### Task 8: 三栏子组件骨架（FileTree + ChatPanel + Preview）

**Files:**
- Modify: `apps/web/app/components/workspace/FileTree.vue`
- Modify: `apps/web/app/components/workspace/ChatPanel.vue`
- Modify: `apps/web/app/components/workspace/Preview.vue`

**Interfaces:**
- Consumes: `useWorkspaceStore`。
- Produces:
  - `FileTree`：递归渲染 `store.fileTree`，点节点 → `store.selectFile`；右侧 client-only Monaco 显示选中文件占位内容。
  - `ChatPanel`：消息列表区 + 底部输入框 + 发送按钮（emit `send`，真实流式在 05）。
  - `Preview`：iframe 占位 + 工具条（设备尺寸切换桌面/平板/手机375 + 刷新 + 新标签打开）。

- [ ] **Step 1: 装 Monaco**

Run: `pnpm --filter @elk/web add monaco-editor monaco-editor-vue3`
Expected: 写入依赖。

- [ ] **Step 2: 写 `FileTree.vue`**

```vue
<script setup lang="ts">
import type { FileNode } from '~/stores/workspace'
const store = useWorkspaceStore()
const MonacoEditor = defineAsyncComponent(() =>
  import('monaco-editor-vue3').then((m) => m.default))
const code = ref('// 选择文件查看内容')
function renderNode(node: FileNode): FileNode { return node }
</script>
<template>
  <div class="flex flex-col h-full">
    <div class="flex-1 overflow-auto p-2 text-sm">
      <ul>
        <li
          v-for="n in store.fileTree" :key="n.path"
          class="cursor-pointer hover:bg-gray-100 px-1 rounded"
          :class="{ 'bg-gray-200': store.selectedPath === n.path }"
          @click="store.selectFile(n.path)"
        >
          {{ n.type === 'dir' ? '📁' : '📄' }} {{ n.name }}
        </li>
      </ul>
    </div>
    <ClientOnly>
      <div class="h-64 border-t">
        <MonacoEditor v-model:value="code" language="typescript" theme="vs-dark"
          :options="{ automaticLayout: true, minimap: { enabled: false } }" />
      </div>
    </ClientOnly>
  </div>
</template>
```

> 注：递归子树渲染（多层目录）在 03 计划接入真实 FS 树时补一个 `FileTreeNode.vue` 递归组件；v1 骨架先渲染顶层。

- [ ] **Step 3: 写 `ChatPanel.vue`**

```vue
<script setup lang="ts">
interface ChatMessage { id: string; role: 'user' | 'assistant'; text: string }
const messages = ref<ChatMessage[]>([])
const draft = ref('')
const emit = defineEmits<{ send: [text: string] }>()
function onSend() {
  if (!draft.value.trim()) return
  messages.value.push({ id: crypto.randomUUID(), role: 'user', text: draft.value })
  emit('send', draft.value)
  draft.value = ''
}
</script>
<template>
  <div class="flex flex-col h-full">
    <div class="flex-1 overflow-auto p-4 space-y-3">
      <div v-for="m in messages" :key="m.id"
        :class="m.role === 'user' ? 'text-right' : 'text-left'">
        <span class="inline-block px-3 py-2 rounded-lg"
          :class="m.role === 'user' ? 'bg-primary-500 text-white' : 'bg-gray-100'">
          {{ m.text }}
        </span>
      </div>
    </div>
    <div class="border-t p-3 flex gap-2">
      <UTextarea v-model="draft" :rows="2" class="flex-1"
        placeholder="描述你想要的功能…" @keydown.enter.exact.prevent="onSend" />
      <UButton @click="onSend">发送</UButton>
    </div>
  </div>
</template>
```

- [ ] **Step 4: 写 `Preview.vue`**

```vue
<script setup lang="ts">
const previewSrc = ref('')
const device = ref<'desktop' | 'tablet' | 'mobile'>('desktop')
const widths = { desktop: '100%', tablet: '768px', mobile: '375px' } as const
const iframeKey = ref(0)
function refresh() { iframeKey.value++ }
function openNewTab() { if (previewSrc.value) window.open(previewSrc.value, '_blank') }
</script>
<template>
  <div class="flex flex-col h-full">
    <div class="flex items-center gap-2 p-2 border-b">
      <UButtonGroup>
        <UButton size="xs" :variant="device==='desktop'?'solid':'ghost'" @click="device='desktop'">桌面</UButton>
        <UButton size="xs" :variant="device==='tablet'?'solid':'ghost'" @click="device='tablet'">平板</UButton>
        <UButton size="xs" :variant="device==='mobile'?'solid':'ghost'" @click="device='mobile'">手机</UButton>
      </UButtonGroup>
      <div class="flex-1" />
      <UButton size="xs" icon="i-lucide-refresh-cw" @click="refresh" />
      <UButton size="xs" icon="i-lucide-external-link" @click="openNewTab" />
    </div>
    <div class="flex-1 flex justify-center bg-gray-50 overflow-auto">
      <iframe v-if="previewSrc" :key="iframeKey" :src="previewSrc"
        :style="{ width: widths[device] }" class="h-full border-0 bg-white" />
      <div v-else class="flex items-center justify-center text-gray-400">
        预览将在 dev server 启动后显示
      </div>
    </div>
  </div>
</template>
```

- [ ] **Step 5: 手动验证三栏交互**

Run: dev server 访问工作台。
Expected: 左栏空树 + Monaco 暗色编辑器；中栏可输入并回显用户气泡；右栏设备切换按钮可点、显示占位文案。无 SSR 报错（Monaco 仅 client 渲染）。

- [ ] **Step 6: commit**

```bash
git add apps/web/app/components/workspace apps/web/package.json pnpm-lock.yaml
git commit -m "feat: 实现三栏子组件骨架（文件树/对话/预览）"
```

---

## Self-Review

- **Spec 覆盖**：§1.2 三栏拓扑 ✅；§2.2 目录（pages/components/composables/stores）✅；项目列表"编辑中"标识（§3.5 末）✅；§6.3 预览工具条（设备切换/刷新/新标签，为 v1.1 H5 铺路）✅。WebContainer 真实接入、流式对话、同步分别在 03/05/04。
- **Placeholder 扫描**：Task 7 的"占位组件"是 TDD 中间态，Task 8 立即替换为真实骨架，非遗留 TODO。✅
- **类型一致性**：`FileNode`（store 定义）被 FileTree 引用、将被 03 复用；`ProjectListItem` / `Project` / API 契约均来自 `@elk/shared-schema`；`/api/projects/:id` 返回 `projectSchema` 与 [id].vue 的 `$fetch<Project>` 一致。✅
- **风险**：`monaco-editor-vue3` 与 Nuxt 4 SSR 边界用 `ClientOnly` + `defineAsyncComponent` 兜底；若仍 hydration 报错，按 CLAUDE.md §2.4 查官方文档而非猜。
