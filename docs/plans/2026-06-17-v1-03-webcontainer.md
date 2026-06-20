# v1 MVP 实施计划 · 03 WebContainer 内核

> **For agentic workers:** REQUIRED SUB-SKILL: 用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐 task 执行。步骤用 checkbox（`- [ ]`）跟踪。

**Goal:** 在 `packages/webcontainer-runtime` 实现浏览器内 WebContainer 的单例 boot、FS 挂载/读写、jsh 命令执行、文件变更监听（节流）、长跑 dev server 管理；在 `apps/web` 把它接到三栏：文件树读真实 FS、终端卡片（xterm）显示命令输出、右栏 iframe 接 `server-ready` URL。这是"WebContainer FS = SSOT"不变量的落地。

**Architecture:** `webcontainer-runtime` 是纯 TS 包（不依赖 Nuxt），导出 `getWebContainer` / `loadProject` / `runCommand` / `watchFs` / `startDevServer`。`apps/web` 用 `useWebContainer` composable 桥接到 Pinia store 与组件。所有 WebContainer API 仅 client 端调用（SSR 不触碰）。本计划不做云端同步（04）和 Agent 写文件（05）。

**Tech Stack:** `@webcontainer/api` · xterm.js · `@elk/webcontainer-runtime` · Pinia

## Global Constraints

> 继承 00 / 01 / 02 Global Constraints。本计划额外强调：

- **WebContainer FS 是 SSOT**：所有项目活跃文件状态以浏览器内 FS 为准。
- WebContainer 仅 client 调用（`import.meta.client` 守卫 / composable 内）。
- COOP/COEP 必须已配（00 计划），否则 boot 抛 SharedArrayBuffer 错。
- 单例：全应用同一时刻只有一个 `WebContainer` 实例。
- 忽略列表（不监听/不同步）：`node_modules/`、`.git/`、`dist/`、`.nuxt/`、`.output/`、`.cache/`、`.vite/`、>5MB 二进制。
- native binding 依赖禁用（模板层 06/05 处理），dev server 卡死有超时兜底。

## File Structure

```
packages/webcontainer-runtime/src/
├── index.ts                       # 改：聚合导出
├── boot.ts                        # 单例 boot + loadProject
├── fs.ts                          # 读文件 / 写文件 / 列树（FileNode）
├── fs-watcher.ts                  # 变更监听 + 5s debounce + 忽略列表
├── shell.ts                       # runCommand（一次性）+ startDevServer（长跑）
└── types.ts                       # FileSystemTree 适配 / 事件类型
apps/web/app/
├── composables/
│   └── useWebContainer.ts         # 桥接：boot/load/run/watch → store
└── components/workspace/
    ├── FileTree.vue               # 改：渲染真实 FS 树 + 读文件内容
    ├── TerminalCard.vue           # 新建：xterm 折叠卡片
    ├── ChatPanel.vue              # 改：插入 TerminalCard
    └── Preview.vue                # 改：接 server-ready URL
```

---

### Task 1: 安装依赖与运行时类型

**Files:**
- Modify: `packages/webcontainer-runtime/package.json`
- Create: `packages/webcontainer-runtime/src/types.ts`
- Modify: `apps/web/package.json`

**Interfaces:**
- Produces: `FileNode`（与 02 store 同形）、`CommandResult`（`{ stdout: string; stderr: string; exitCode: number }`）、`FsChange`（`{ path: string; type: 'add'|'change'|'unlink' }`）类型，供后续 task 与 05/06 计划复用。

- [ ] **Step 1: 给包加 @webcontainer/api**

Run: `pnpm --filter @elk/webcontainer-runtime add @webcontainer/api && pnpm --filter @elk/webcontainer-runtime add -D vitest`
Expected: 写入依赖。

- [ ] **Step 2: web 应用加 xterm**

Run: `pnpm --filter @elk/web add @xterm/xterm @xterm/addon-fit`
Expected: 写入依赖。

- [ ] **Step 3: 写 `src/types.ts`**

```ts
export interface FileNode {
  name: string
  path: string
  type: 'file' | 'dir'
  children?: FileNode[]
}

export interface CommandResult {
  stdout: string
  stderr: string
  exitCode: number
}

export interface FsChange {
  path: string
  type: 'add' | 'change' | 'unlink'
}

export const IGNORED_SEGMENTS = [
  'node_modules', '.git', 'dist', '.nuxt', '.output', '.cache', '.vite',
] as const

export const MAX_SYNC_FILE_BYTES = 5 * 1024 * 1024
```

- [ ] **Step 4: typecheck**

Run: `pnpm --filter @elk/webcontainer-runtime typecheck`
Expected: 通过。

- [ ] **Step 5: commit**

```bash
git add packages/webcontainer-runtime apps/web/package.json pnpm-lock.yaml
git commit -m "feat: webcontainer-runtime 新增运行时类型与依赖"
```

---

### Task 2: 单例 boot 与 loadProject

**Files:**
- Create: `packages/webcontainer-runtime/src/boot.ts`
- Modify: `packages/webcontainer-runtime/src/index.ts`

**Interfaces:**
- Produces:
  - `getWebContainer(): Promise<WebContainer>` —— 幂等单例。
  - `loadProject(files: FileSystemTree, cmds: string[]): Promise<void>` —— 清空 FS、mount、顺序跑脚手架命令，失败抛 `BootError`。
  - `class BootError extends Error`（含 `cmd`、`exitCode`）。

- [ ] **Step 1: 写 `src/boot.ts`**

```ts
import { WebContainer, type FileSystemTree } from '@webcontainer/api'

let instance: WebContainer | null = null
let bootPromise: Promise<WebContainer> | null = null

export class BootError extends Error {
  constructor(public cmd: string, public exitCode: number) {
    super(`命令失败: ${cmd} (exit ${exitCode})`)
    this.name = 'BootError'
  }
}

export async function getWebContainer(): Promise<WebContainer> {
  if (instance) return instance
  if (bootPromise) return bootPromise
  bootPromise = WebContainer.boot({ coep: 'credentialless', workdirName: 'project' })
  instance = await bootPromise
  return instance
}

export async function loadProject(
  files: FileSystemTree, cmds: string[],
): Promise<void> {
  const wc = await getWebContainer()
  await wc.fs.rm('/', { recursive: true, force: true }).catch(() => {})
  await wc.mount(files)
  for (const cmd of cmds) {
    const p = await wc.spawn('jsh', ['-c', cmd])
    const code = await p.exit
    if (code !== 0) throw new BootError(cmd, code)
  }
}
```

- [ ] **Step 2: 导出**

`src/index.ts`：

```ts
export * from './types'
export * from './boot'
```

- [ ] **Step 3: typecheck**

Run: `pnpm --filter @elk/webcontainer-runtime typecheck`
Expected: 通过。

> 说明：WebContainer 只能在浏览器跑，无法在 node vitest 真实 boot；本 task 用 typecheck 守类型，运行验证在 Task 8 浏览器端做。

- [ ] **Step 4: commit**

```bash
git add packages/webcontainer-runtime/src
git commit -m "feat: webcontainer-runtime 实现单例 boot 与 loadProject"
```

---

### Task 3: FS 读写与文件树

**Files:**
- Create: `packages/webcontainer-runtime/src/fs.ts`
- Modify: `packages/webcontainer-runtime/src/index.ts`
- Test: `packages/webcontainer-runtime/test/fs-tree.test.ts`

**Interfaces:**
- Consumes: `getWebContainer`、`FileNode`、`IGNORED_SEGMENTS`。
- Produces:
  - `readFile(path): Promise<string>`
  - `writeFile(path, content): Promise<void>`（自动建父目录）
  - `listTree(): Promise<FileNode[]>` —— 递归遍历 FS，过滤忽略段，返回排序后的 `FileNode[]`。
  - 纯函数 `buildTree(entries: {path:string;type:'file'|'dir'}[]): FileNode[]` —— 可单测。

- [ ] **Step 1: 写失败测试 `test/fs-tree.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import { buildTree, isIgnored } from '../src/fs'

describe('buildTree', () => {
  it('扁平路径构造嵌套树并排序（目录在前）', () => {
    const tree = buildTree([
      { path: 'app/app.vue', type: 'file' },
      { path: 'package.json', type: 'file' },
      { path: 'app', type: 'dir' },
    ])
    expect(tree[0]!.name).toBe('app')
    expect(tree[0]!.type).toBe('dir')
    expect(tree[0]!.children?.[0]!.name).toBe('app.vue')
    expect(tree[1]!.name).toBe('package.json')
  })
})

describe('isIgnored', () => {
  it('过滤 node_modules 与 .nuxt', () => {
    expect(isIgnored('node_modules/foo/index.js')).toBe(true)
    expect(isIgnored('.nuxt/dev/index.mjs')).toBe(true)
    expect(isIgnored('app/app.vue')).toBe(false)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm --filter @elk/webcontainer-runtime test fs-tree`
Expected: FAIL —— 找不到 `buildTree`。

- [ ] **Step 3: 写 `src/fs.ts`**

```ts
import { getWebContainer } from './boot'
import { type FileNode, IGNORED_SEGMENTS } from './types'

export function isIgnored(path: string): boolean {
  const segs = path.split('/')
  return segs.some((s) => (IGNORED_SEGMENTS as readonly string[]).includes(s))
}

export function buildTree(
  entries: { path: string; type: 'file' | 'dir' }[],
): FileNode[] {
  const root: FileNode[] = []
  const dirMap = new Map<string, FileNode>()
  const ensureDir = (path: string): FileNode => {
    const existing = dirMap.get(path)
    if (existing) return existing
    const name = path.split('/').pop()!
    const node: FileNode = { name, path, type: 'dir', children: [] }
    dirMap.set(path, node)
    const parent = path.includes('/') ? ensureDir(path.slice(0, path.lastIndexOf('/'))) : null
    ;(parent ? parent.children! : root).push(node)
    return node
  }
  for (const e of entries) {
    if (e.type === 'dir') { ensureDir(e.path); continue }
    const name = e.path.split('/').pop()!
    const node: FileNode = { name, path: e.path, type: 'file' }
    const parent = e.path.includes('/')
      ? ensureDir(e.path.slice(0, e.path.lastIndexOf('/'))) : null
    ;(parent ? parent.children! : root).push(node)
  }
  const sort = (nodes: FileNode[]): FileNode[] => {
    nodes.sort((a, b) =>
      a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1)
    for (const n of nodes) if (n.children) sort(n.children)
    return nodes
  }
  return sort(root)
}

export async function readFile(path: string): Promise<string> {
  const wc = await getWebContainer()
  return await wc.fs.readFile(path, 'utf-8')
}

export async function writeFile(path: string, content: string): Promise<void> {
  const wc = await getWebContainer()
  const dir = path.slice(0, path.lastIndexOf('/'))
  if (dir) await wc.fs.mkdir(dir, { recursive: true })
  await wc.fs.writeFile(path, content)
}

export async function listTree(): Promise<FileNode[]> {
  const wc = await getWebContainer()
  const entries: { path: string; type: 'file' | 'dir' }[] = []
  const walk = async (dir: string): Promise<void> => {
    const items = await wc.fs.readdir(dir, { withFileTypes: true })
    for (const item of items) {
      const full = dir === '/' ? item.name : `${dir}/${item.name}`
      if (isIgnored(full)) continue
      if (item.isDirectory()) {
        entries.push({ path: full, type: 'dir' })
        await walk(full)
      } else {
        entries.push({ path: full, type: 'file' })
      }
    }
  }
  await walk('/')
  return buildTree(entries)
}
```

- [ ] **Step 4: 追加导出**

`src/index.ts` 追加：

```ts
export * from './fs'
```

- [ ] **Step 5: 跑测试确认通过**

Run: `pnpm --filter @elk/webcontainer-runtime test fs-tree`
Expected: PASS。

- [ ] **Step 6: commit**

```bash
git add packages/webcontainer-runtime/src packages/webcontainer-runtime/test
git commit -m "feat: webcontainer-runtime 实现 FS 读写与文件树构建"
```

---

### Task 4: 命令执行与 dev server

**Files:**
- Create: `packages/webcontainer-runtime/src/shell.ts`
- Modify: `packages/webcontainer-runtime/src/index.ts`

**Interfaces:**
- Consumes: `getWebContainer`、`CommandResult`。
- Produces:
  - `runCommand(cmd, onData?): Promise<CommandResult>` —— 一次性命令，流式回调输出，返回收集的 stdout/exitCode。
  - `startDevServer(cmd, onData?): Promise<{ url: string; port: number }>` —— spawn 但不等 exit，监听 `server-ready`；60s 无 ready 抛超时。

- [ ] **Step 1: 写 `src/shell.ts`**

```ts
import { getWebContainer } from './boot'
import type { CommandResult } from './types'

export async function runCommand(
  cmd: string, onData?: (chunk: string) => void,
): Promise<CommandResult> {
  const wc = await getWebContainer()
  const proc = await wc.spawn('jsh', ['-c', cmd])
  let stdout = ''
  proc.output.pipeTo(new WritableStream({
    write(chunk) { stdout += chunk; onData?.(chunk) },
  }))
  const exitCode = await proc.exit
  return { stdout, stderr: '', exitCode }
}

export async function startDevServer(
  cmd: string, onData?: (chunk: string) => void,
): Promise<{ url: string; port: number }> {
  const wc = await getWebContainer()
  const proc = await wc.spawn('jsh', ['-c', cmd])
  proc.output.pipeTo(new WritableStream({ write(chunk) { onData?.(chunk) } }))
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('dev server 60s 未就绪')), 60_000)
    wc.on('server-ready', (port, url) => {
      clearTimeout(timer)
      resolve({ url, port })
    })
  })
}
```

- [ ] **Step 2: 追加导出**

`src/index.ts` 追加：

```ts
export * from './shell'
```

- [ ] **Step 3: typecheck**

Run: `pnpm --filter @elk/webcontainer-runtime typecheck`
Expected: 通过。

- [ ] **Step 4: commit**

```bash
git add packages/webcontainer-runtime/src
git commit -m "feat: webcontainer-runtime 实现命令执行与 dev server 管理"
```

---

### Task 5: FS 变更监听（5s debounce + 忽略列表）

**Files:**
- Create: `packages/webcontainer-runtime/src/fs-watcher.ts`
- Modify: `packages/webcontainer-runtime/src/index.ts`
- Test: `packages/webcontainer-runtime/test/debounce.test.ts`

**Interfaces:**
- Consumes: `getWebContainer`、`isIgnored`、`FsChange`、`MAX_SYNC_FILE_BYTES`。
- Produces:
  - `watchFs(onBatch: (changes: FsChange[]) => void): () => void` —— 注册 WebContainer FS watch，过滤忽略段，5s debounce 批量回调，返回取消函数。
  - 纯函数 `createDebouncer<T>(ms, flush): { push(item:T): void; cancel(): void }` —— 可单测。

- [ ] **Step 1: 写失败测试 `test/debounce.test.ts`**

```ts
import { describe, it, expect, vi } from 'vitest'
import { createDebouncer } from '../src/fs-watcher'

describe('createDebouncer', () => {
  it('窗口内多次 push 合并为一次 flush', async () => {
    vi.useFakeTimers()
    const flush = vi.fn()
    const d = createDebouncer<number>(5000, flush)
    d.push(1); d.push(2); d.push(3)
    expect(flush).not.toHaveBeenCalled()
    vi.advanceTimersByTime(5000)
    expect(flush).toHaveBeenCalledOnce()
    expect(flush).toHaveBeenCalledWith([1, 2, 3])
    vi.useRealTimers()
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm --filter @elk/webcontainer-runtime test debounce`
Expected: FAIL —— 找不到 `createDebouncer`。

- [ ] **Step 3: 写 `src/fs-watcher.ts`**

```ts
import { getWebContainer } from './boot'
import { isIgnored } from './fs'
import type { FsChange } from './types'

export function createDebouncer<T>(
  ms: number, flush: (items: T[]) => void,
): { push: (item: T) => void; cancel: () => void } {
  let buf: T[] = []
  let timer: ReturnType<typeof setTimeout> | null = null
  return {
    push(item) {
      buf.push(item)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => { flush(buf); buf = []; timer = null }, ms)
    },
    cancel() { if (timer) clearTimeout(timer); buf = []; timer = null },
  }
}

export function watchFs(onBatch: (changes: FsChange[]) => void): () => void {
  const deb = createDebouncer<FsChange>(5000, onBatch)
  let disposed = false
  let stop: (() => void) | undefined
  getWebContainer().then((wc) => {
    if (disposed) return
    const watcher = wc.fs.watch('/', { recursive: true }, (event, filename) => {
      const path = String(filename)
      if (isIgnored(path)) return
      deb.push({ path, type: event === 'rename' ? 'unlink' : 'change' })
    })
    stop = () => watcher.close()
  })
  return () => { disposed = true; deb.cancel(); stop?.() }
}
```

- [ ] **Step 4: 追加导出**

`src/index.ts` 追加：

```ts
export * from './fs-watcher'
```

- [ ] **Step 5: 跑测试确认通过**

Run: `pnpm --filter @elk/webcontainer-runtime test debounce`
Expected: PASS。

- [ ] **Step 6: commit**

```bash
git add packages/webcontainer-runtime/src packages/webcontainer-runtime/test
git commit -m "feat: webcontainer-runtime 实现 FS 变更监听与 debounce"
```

---

### Task 6: useWebContainer composable

**Files:**
- Create: `apps/web/app/composables/useWebContainer.ts`

**Interfaces:**
- Consumes: `@elk/webcontainer-runtime` 全部导出、`useWorkspaceStore`。
- Produces: `useWebContainer()` 返回 `{ boot, loadProject, refreshTree, readFile, writeFile, runCommand, startDevServer, previewUrl }`；`refreshTree` 调 `listTree` 写入 store；`previewUrl` 是 `Ref<string>`。

- [ ] **Step 1: 写 `composables/useWebContainer.ts`**

```ts
import {
  getWebContainer, loadProject as rtLoadProject, listTree,
  readFile as rtReadFile, writeFile as rtWriteFile,
  runCommand, startDevServer,
} from '@elk/webcontainer-runtime'
import type { FileSystemTree } from '@webcontainer/api'

const previewUrl = ref('')

export function useWebContainer() {
  const store = useWorkspaceStore()

  async function refreshTree(): Promise<void> {
    store.setFileTree(await listTree())
  }
  async function loadProject(files: FileSystemTree, cmds: string[]): Promise<void> {
    await rtLoadProject(files, cmds)
    await refreshTree()
  }
  async function readFile(path: string): Promise<string> { return rtReadFile(path) }
  async function writeFile(path: string, content: string): Promise<void> {
    await rtWriteFile(path, content)
    await refreshTree()
  }
  async function startPreview(cmd: string, onData?: (c: string) => void): Promise<void> {
    const { url } = await startDevServer(cmd, onData)
    previewUrl.value = url
  }
  return {
    boot: getWebContainer, loadProject, refreshTree,
    readFile, writeFile, runCommand, startPreview, previewUrl,
  }
}
```

- [ ] **Step 2: typecheck**

Run: `pnpm --filter @elk/web typecheck`
Expected: 通过（`@webcontainer/api` 类型可解析；若 web 未直接依赖，加 `pnpm --filter @elk/web add @webcontainer/api`）。

- [ ] **Step 3: commit**

```bash
git add apps/web/app/composables/useWebContainer.ts apps/web/package.json pnpm-lock.yaml
git commit -m "feat: 新增 useWebContainer composable 桥接运行时与 store"
```

---

### Task 7: 终端卡片（xterm 折叠）

**Files:**
- Create: `apps/web/app/components/workspace/TerminalCard.vue`
- Modify: `apps/web/app/components/workspace/ChatPanel.vue`

**Interfaces:**
- Consumes: xterm。
- Produces: `<WorkspaceTerminalCard :title :status>` —— 折叠态只显示最后一行 + 状态点；展开用 xterm 全量输出；暴露 `write(chunk)` 方法（`defineExpose`）；失败态红色 ✗ + 保持展开。

- [ ] **Step 1: 写 `TerminalCard.vue`**

```vue
<script setup lang="ts">
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'

const props = defineProps<{
  title: string
  status: 'running' | 'success' | 'error'
}>()
const expanded = ref(false)
const lastLine = ref('')
const termEl = ref<HTMLDivElement | null>(null)
let term: Terminal | null = null
let fit: FitAddon | null = null

watch(() => props.status, (s) => { if (s === 'error') expanded.value = true })

function ensureTerm() {
  if (term || !termEl.value) return
  term = new Terminal({ convertEol: true, fontSize: 12, theme: { background: '#1e1e1e' } })
  fit = new FitAddon()
  term.loadAddon(fit)
  term.open(termEl.value)
  fit.fit()
}
watch(expanded, async (v) => { if (v) { await nextTick(); ensureTerm() } })

function write(chunk: string) {
  term?.write(chunk)
  const lines = chunk.split('\n').filter(Boolean)
  if (lines.length) lastLine.value = lines.at(-1)!
}
defineExpose({ write })

const dotColor = computed(() => ({
  running: 'bg-yellow-400', success: 'bg-green-500', error: 'bg-red-500',
}[props.status]))
</script>
<template>
  <UCard class="my-2">
    <div class="flex items-center gap-2 cursor-pointer" @click="expanded = !expanded">
      <span class="w-2 h-2 rounded-full" :class="dotColor" />
      <span class="font-mono text-xs flex-1 truncate">{{ title }}</span>
      <span v-if="!expanded" class="font-mono text-xs text-gray-400 truncate max-w-40">
        {{ lastLine }}
      </span>
      <UIcon :name="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'" />
    </div>
    <div v-show="expanded" ref="termEl" class="h-48 mt-2" />
    <div v-if="status === 'error'" class="mt-2">
      <slot name="error-action" />
    </div>
  </UCard>
</template>
```

- [ ] **Step 2: ChatPanel 预留终端卡片插槽位置**

`ChatPanel.vue` 消息循环里，当消息类型为终端时渲染 `<WorkspaceTerminalCard>`。先加一个最小演示：在 `messages` 渲染区下方放一个静态示例卡片以验证渲染（05 计划接真实 shell action 时替换）。

```vue
<!-- 在消息列表区追加（验证用，05 替换为真实接线） -->
<WorkspaceTerminalCard
  v-if="false" title="npm install" status="running" />
```

- [ ] **Step 3: 手动验证 xterm 渲染**

临时把 Step 2 的 `v-if="false"` 改 `true` 并在 onMounted 里拿 ref 调 `write('hello\n')`，dev server 查看：展开卡片显示 `hello`，折叠显示最后一行 + 黄点。验证后改回 `v-if="false"`。
Expected: xterm 正常渲染，无 CSS 缺失。

- [ ] **Step 4: commit**

```bash
git add apps/web/app/components/workspace/TerminalCard.vue apps/web/app/components/workspace/ChatPanel.vue
git commit -m "feat: 新增 xterm 终端卡片（折叠/展开/失败展开）"
```

---

### Task 8: 接通预览 + 文件树（端到端冒烟）

**Files:**
- Modify: `apps/web/app/components/workspace/Preview.vue`
- Modify: `apps/web/app/components/workspace/FileTree.vue`
- Modify: `apps/web/app/pages/projects/[id].vue`

**Interfaces:**
- Consumes: `useWebContainer`。
- Produces: 工作台打开时（v1 用一个最小内联 FileSystemTree 冒烟）boot WebContainer → mount → `npm install && npm run dev` → 右栏 iframe 显示真实运行页面；左栏文件树显示真实 FS；点文件在 Monaco 显示真实内容。

- [ ] **Step 1: Preview 接 previewUrl**

`Preview.vue` 用 composable 的 `previewUrl` 替换本地 ref：

```vue
<script setup lang="ts">
const { previewUrl } = useWebContainer()
const previewSrc = previewUrl
const device = ref<'desktop' | 'tablet' | 'mobile'>('desktop')
const widths = { desktop: '100%', tablet: '768px', mobile: '375px' } as const
const iframeKey = ref(0)
function refresh() { iframeKey.value++ }
function openNewTab() { if (previewSrc.value) window.open(previewSrc.value, '_blank') }
</script>
```
（template 同 02 计划 Task 8 Step 4，不变。）

- [ ] **Step 2: FileTree 读真实内容**

`FileTree.vue` 的 Monaco 在选中文件时读 FS：

```vue
<script setup lang="ts">
const store = useWorkspaceStore()
const { readFile } = useWebContainer()
const MonacoEditor = defineAsyncComponent(() =>
  import('monaco-editor-vue3').then((m) => m.default))
const code = ref('// 选择文件查看内容')
watch(() => store.selectedPath, async (p) => {
  if (p) code.value = await readFile(p)
})
async function onSelect(path: string) { store.selectFile(path) }
</script>
```
（li 的 `@click` 改为 `onSelect(n.path)`；其余 template 不变。）

- [ ] **Step 3: 工作台冒烟 boot（临时内联树）**

`[id].vue` `onMounted`（client-only）里用最小内联树验证整条链路。**此为冒烟代码，05 计划用 Agent 生成真实文件后移除。**

```vue
<script setup lang="ts">
import type { Project } from '@elk/shared-schema'
import type { FileSystemTree } from '@webcontainer/api'
const route = useRoute()
const store = useWorkspaceStore()
const { loadProject, startPreview } = useWebContainer()
const { data } = await useAsyncData(`project-${route.params.id}`,
  () => $fetch<Project>(`/api/projects/${route.params.id}`))
watchEffect(() => { if (data.value) store.setProject(data.value) })

const SMOKE_TREE: FileSystemTree = {
  'package.json': { file: { contents: JSON.stringify({
    name: 'smoke', type: 'module',
    scripts: { dev: 'node server.mjs' },
  }, null, 2) } },
  'server.mjs': { file: { contents:
    `import http from 'node:http';` +
    `http.createServer((_,res)=>res.end('<h1>WebContainer OK</h1>'))` +
    `.listen(3000)` } },
}
onMounted(async () => {
  if (!import.meta.client) return
  await loadProject(SMOKE_TREE, [])
  await startPreview('npm run dev')
})
</script>
```

- [ ] **Step 4: 端到端冒烟验证**

Run: `pnpm --filter @elk/web dev`，登录后打开工作台。
Expected：
- 左栏文件树显示 `package.json` / `server.mjs`，点击在 Monaco 看到真实内容。
- 右栏 iframe 显示 `WebContainer OK`。
- 浏览器控制台无 SharedArrayBuffer 报错（证明 COOP/COEP 生效）。

- [ ] **Step 5: commit**

```bash
git add apps/web/app/components/workspace/Preview.vue apps/web/app/components/workspace/FileTree.vue apps/web/app/pages/projects/[id].vue
git commit -m "feat: 接通 WebContainer 预览与真实文件树（冒烟）"
```

---

## Self-Review

- **Spec 覆盖**：§6.1 单例 boot ✅；§6.2 FS 监听 debounce + 忽略列表 ✅；§6.3 iframe server-ready + 预览工具条 ✅；§6.4 终端卡片折叠/失败展开 ✅；§6.5 dev server 60s 超时 ✅。§6.6 踩坑（iframe key 强刷、镜像 .npmrc）部分在此（iframe key），.npmrc 镜像在 05/06 模板规约处理。
- **Placeholder 扫描**：Task 7 Step 2 / Task 8 Step 3 的"冒烟代码"明确标注将在 05 替换，非遗留 TODO；无 TBD。✅
- **类型一致性**：`FileNode` 在 runtime `types.ts` 定义，与 02 store 的 `FileNode` 同形（字段一致）——注意两处定义需保持同步；`CommandResult` 将被 06 工具 `run_shell` 复用；`previewUrl` 是模块级单例 ref，跨组件共享。✅
- **风险**：runtime 的 `FileNode` 与 store 的 `FileNode` 目前是两份同形定义。若后续偏离，应让 store 从 `@elk/webcontainer-runtime` 导入 `FileNode`（02 计划 store 已自定义，可在本计划 Task 6 顺带统一）。WebContainer 无法 node 端单测，逻辑纯函数（buildTree/debounce）已覆盖，集成靠浏览器冒烟。
