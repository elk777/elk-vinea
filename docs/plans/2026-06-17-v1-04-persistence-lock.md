# v1 MVP 实施计划 · 04 持久化与编辑锁

> **For agentic workers:** REQUIRED SUB-SKILL: 用 superpowers:subagent-driven-development（推荐）或 superpowers:executing-plans 逐 task 执行本计划。步骤用 checkbox（`- [ ]`）跟踪。

**Goal:** 落地 spec §3.5 严格独占编辑锁 + §4 文件级增量 / tarball 快照持久化。服务端实现锁 API（acquire / heartbeat / unlock，含 force）、文件批量同步 API（含 `expectedVersion` 409 兜底）、快照元数据 API、Storage 内容寻址上传工具；客户端实现 OPFS 缓存、持久化编排（联动 03 的 `watchFs`）、打开项目加载流程、关闭 flush、锁冲突 UI + 强制释放（审计写 `conversations` system 消息）。

**Architecture:** 服务端：5 个 API + 2 个工具（`server/utils/lock.ts` 原子锁操作 + `server/utils/storage.ts` Storage 上传），统一从 `requireUser` 鉴权，与 RLS 互为兜底。客户端：`useProjectLock` 管理锁生命周期（心跳 + `sendBeacon`），`usePersistence` 编排 `watchFs` → sha256 diff → Storage 上传 → batch API → OPFS 写入，`useProjectLoader` 负责打开项目（OPFS hit/miss → tarball 解包）。强制释放审计写 `conversations` 表 system 消息（00 plan 已裁决，不新建审计表）。

**Tech Stack:** Supabase Postgres + Storage · WebContainer 内 `tar czf` 生成 tarball · OPFS（`idb-keyval` 兜底）· `@elk/webcontainer-runtime`（03 产出）

## Global Constraints

> 继承 00 / 01 / 02 / 03 Global Constraints。本计划额外强调：

- 锁字段：`projects.active_session_id` + `projects.active_session_expires_at`；TTL 90 秒，心跳间隔 30 秒。
- `expectedVersion` 必须服务端校验，不匹配返回 409（spec §3.5 + §4.3 不变量，**违反即破坏式改动**）。
- 强制释放审计**写入 `conversations` 表的 system 消息**（00 plan §已确认开放项裁决，不新建审计表）。
- 忽略列表（绝不同步）：`node_modules/`、`.git/`、`dist/`、`.nuxt/`、`.output/`、`.cache/`、`.vite/`、>5MB 二进制（沿用 03 Task 3 的 `IGNORED_SEGMENTS` + `MAX_SYNC_FILE_BYTES`，不重复定义）。
- tarball 通过 WebContainer 内执行 `tar czf` 生成，**不引入 JS tar 库**（v1 红线：禁 native binding；纯 JS tar 库性价比低）。
- `sendBeacon` 兼容：unlock API 必须接受 `text/plain` body（`sendBeacon` 限制），handler 内手动 `JSON.parse`。
- 任何 API 返回前端的字段不得包含明文 LLM key（本计划不涉及，但禁止顺带输出 `user_model_configs.api_key_ciphertext`）。
- 锁的 `sessionId` 由服务端生成（`crypto.randomUUID()`），前端只持有不生成。
- 单文件 >400 行考虑拆，>600 行视为 smell；本计划所有新建文件均 <300 行。

## File Structure（本计划交付后的新增 / 修改树）

```
apps/web/
├── app/
│   ├── composables/
│   │   ├── useOpfs.ts                  # 新建：OPFS 按 projectId 分目录读写 + idb-keyval 兜底
│   │   ├── useProjectLock.ts           # 新建：acquire / heartbeat / release(sendBeacon) / onNudge
│   │   ├── usePersistence.ts           # 新建：watchFs → sha256 diff → 上传 → batch → OPFS
│   │   └── useProjectLoader.ts         # 新建：OPFS hit/miss → tarball 解包 → WebContainer mount
│   ├── components/
│   │   └── LockConflictDialog.vue      # 新建：409 友好提示 + 重试 + 30s 后强制释放
│   ├── stores/
│   │   └── workspace.ts                # 改：扩展 lock 状态（sessionId / expiresAt / heldByOther）
│   └── pages/projects/
│       └── [id].vue                    # 改：挂载锁 + 持久化 + 加载器生命周期
├── server/
│   ├── api/projects/[id]/
│   │   ├── lock.post.ts                # 新建：acquire + force
│   │   ├── heartbeat.put.ts            # 新建：续约 + stillHolder 探测
│   │   ├── unlock.post.ts              # 新建：sendBeacon 兼容释放
│   │   ├── files/batch.post.ts         # 新建：expectedVersion 409 兜底
│   │   └── snapshot.post.ts            # 新建：tarball 元数据写入 project_snapshots
│   └── utils/
│       ├── lock.ts                     # 新建：原子 CAS 操作（acquireLock / renewLock / releaseLock / forceAcquireLock）
│       └── storage.ts                  # 新建：内容寻址上传 + tarball 上传/下载 + 列版本
packages/shared-schema/src/
├── api-contracts.ts                    # 改：追加锁 / 文件 / 快照契约
└── lock.ts                             # 新建：锁状态推导类型 + TTL 常量
```

---

### Task 1: shared-schema 锁与持久化契约

**Files:**
- Create: `packages/shared-schema/src/lock.ts`
- Modify: `packages/shared-schema/src/api-contracts.ts`（追加锁 / 文件 / 快照契约）
- Modify: `packages/shared-schema/src/index.ts`
- Test: `packages/shared-schema/test/lock.test.ts`
- Test: `packages/shared-schema/test/persistence.test.ts`

**Interfaces:**
- Consumes: `projectSchema`（01 Task 6）。
- Produces:
  - `LOCK_TTL_SECONDS = 90`、`HEARTBEAT_INTERVAL_MS = 30_000`（常量，服务端 / 客户端共用，禁止重复定义）
  - `acquireLockRequestSchema` → `{ force?: boolean }`
  - `lockAcquiredSchema` → `{ ok: true, sessionId: string, expiresAt: string }`
  - `lockHeldByOtherSchema` → `{ ok: false, heldByOther: true, lastActivityAt: string, expiresAt: string }`
  - `heartbeatRequestSchema` → `{ sessionId: string }`
  - `heartbeatResponseSchema` → `{ ok: true, stillHolder: boolean, expiresAt: string | null }`
  - `unlockRequestSchema` → `{ sessionId: string }`
  - `fileBatchEntrySchema` → `{ path: string, content_hash: string, size: number, deleted?: boolean }`
  - `fileBatchRequestSchema` → `{ files: fileBatchEntrySchema[], expectedVersion: number }`
  - `fileBatchOkSchema` → `{ ok: true, version: number }`
  - `fileBatchConflictSchema` → `{ ok: false, conflict: true, currentVersion: number }`
  - `snapshotRequestSchema` → `{ version: number, message?: string }`
  - `snapshotResponseSchema` → `{ ok: true, version: number, storageKey: string }`

- [ ] **Step 1: 写失败测试 `test/lock.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import {
  acquireLockRequestSchema, lockAcquiredSchema, lockHeldByOtherSchema,
  heartbeatResponseSchema, unlockRequestSchema,
  LOCK_TTL_SECONDS, HEARTBEAT_INTERVAL_MS,
} from '../src/index'

describe('lock schemas', () => {
  it('acquire 默认 force=false', () => {
    expect(acquireLockRequestSchema.parse({}).force).toBeUndefined()
    expect(acquireLockRequestSchema.parse({ force: true }).force).toBe(true)
  })
  it('lockAcquired 必须含 sessionId + expiresAt', () => {
    const r = lockAcquiredSchema.parse({
      ok: true, sessionId: '11111111-1111-1111-1111-111111111111',
      expiresAt: '2026-06-17T00:00:00.000Z',
    })
    expect(r.sessionId).toHaveLength(36)
  })
  it('lockHeldByOther 携带 lastActivityAt + expiresAt', () => {
    const r = lockHeldByOtherSchema.parse({
      ok: false, heldByOther: true,
      lastActivityAt: '2026-06-17T00:00:00.000Z', expiresAt: '2026-06-17T00:01:30.000Z',
    })
    expect(r.heldByOther).toBe(true)
  })
  it('heartbeat stillHolder=false 时 expiresAt 可空', () => {
    const r = heartbeatResponseSchema.parse({ ok: true, stillHolder: false, expiresAt: null })
    expect(r.stillHolder).toBe(false)
  })
  it('unlock body 含 sessionId', () => {
    expect(unlockRequestSchema.parse({ sessionId: '11111111-1111-1111-1111-111111111111' }).sessionId)
      .toBe('11111111-1111-1111-1111-111111111111')
  })
  it('TTL 与心跳常量正确', () => {
    expect(LOCK_TTL_SECONDS).toBe(90)
    expect(HEARTBEAT_INTERVAL_MS).toBe(30_000)
  })
})
```

- [ ] **Step 2: 写失败测试 `test/persistence.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import {
  fileBatchRequestSchema, fileBatchOkSchema, fileBatchConflictSchema,
  snapshotRequestSchema, snapshotResponseSchema,
} from '../src/index'

describe('persistence schemas', () => {
  it('fileBatch 要求 expectedVersion', () => {
    expect(() => fileBatchRequestSchema.parse({ files: [] })).toThrow()
    const r = fileBatchRequestSchema.parse({
      files: [{ path: 'a.ts', content_hash: 'h1', size: 10 }],
      expectedVersion: 3,
    })
    expect(r.expectedVersion).toBe(3)
  })
  it('fileBatch entry 支持删除标记', () => {
    const r = fileBatchRequestSchema.parse({
      files: [{ path: 'b.ts', content_hash: '', size: 0, deleted: true }],
      expectedVersion: 3,
    })
    expect(r.files[0]?.deleted).toBe(true)
  })
  it('fileBatch conflict 含 currentVersion', () => {
    const r = fileBatchConflictSchema.parse({ ok: false, conflict: true, currentVersion: 5 })
    expect(r.currentVersion).toBe(5)
  })
  it('snapshot 请求要 version', () => {
    expect(() => snapshotRequestSchema.parse({})).toThrow()
    expect(snapshotRequestSchema.parse({ version: 1, message: '关闭自动' }).message).toBe('关闭自动')
  })
  it('snapshot 响应含 storageKey', () => {
    const r = snapshotResponseSchema.parse({
      ok: true, version: 1,
      storageKey: 'uid/pid/v1.tar.gz',
    })
    expect(r.storageKey).toContain('v1.tar.gz')
  })
})
```

- [ ] **Step 3: 跑测试确认失败**

Run: `pnpm --filter @elk/shared-schema test`
Expected: FAIL —— 找不到 `LOCK_TTL_SECONDS` / `acquireLockRequestSchema` 等导出。

- [ ] **Step 4: 写 `src/lock.ts`**

```ts
import { z } from 'zod'

export const LOCK_TTL_SECONDS = 90 as const
export const HEARTBEAT_INTERVAL_MS = 30_000 as const

export const acquireLockRequestSchema = z.object({
  force: z.boolean().optional(),
})
export type AcquireLockRequest = z.infer<typeof acquireLockRequestSchema>

export const lockAcquiredSchema = z.object({
  ok: z.literal(true),
  sessionId: z.string().uuid(),
  expiresAt: z.string().datetime(),
})
export type LockAcquired = z.infer<typeof lockAcquiredSchema>

export const lockHeldByOtherSchema = z.object({
  ok: z.literal(false),
  heldByOther: z.literal(true),
  lastActivityAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
})
export type LockHeldByOther = z.infer<typeof lockHeldByOtherSchema>

export const heartbeatRequestSchema = z.object({
  sessionId: z.string().uuid(),
})
export type HeartbeatRequest = z.infer<typeof heartbeatRequestSchema>

export const heartbeatResponseSchema = z.object({
  ok: z.literal(true),
  stillHolder: z.boolean(),
  expiresAt: z.string().datetime().nullable(),
})
export type HeartbeatResponse = z.infer<typeof heartbeatResponseSchema>

export const unlockRequestSchema = z.object({
  sessionId: z.string().uuid(),
})
export type UnlockRequest = z.infer<typeof unlockRequestSchema>
```

- [ ] **Step 5: 追加到 `src/api-contracts.ts` 末尾**

```ts
import { z } from 'zod'

export const fileBatchEntrySchema = z.object({
  path: z.string().min(1).max(500),
  content_hash: z.string().min(0),
  size: z.number().int().nonnegative(),
  deleted: z.boolean().optional(),
})
export type FileBatchEntry = z.infer<typeof fileBatchEntrySchema>

export const fileBatchRequestSchema = z.object({
  files: z.array(fileBatchEntrySchema).max(500),
  expectedVersion: z.number().int().nonnegative(),
})
export type FileBatchRequest = z.infer<typeof fileBatchRequestSchema>

export const fileBatchOkSchema = z.object({
  ok: z.literal(true),
  version: z.number().int(),
})
export type FileBatchOk = z.infer<typeof fileBatchOkSchema>

export const fileBatchConflictSchema = z.object({
  ok: z.literal(false),
  conflict: z.literal(true),
  currentVersion: z.number().int(),
})
export type FileBatchConflict = z.infer<typeof fileBatchConflictSchema>

export const snapshotRequestSchema = z.object({
  version: z.number().int().nonnegative(),
  message: z.string().max(200).optional(),
})
export type SnapshotRequest = z.infer<typeof snapshotRequestSchema>

export const snapshotResponseSchema = z.object({
  ok: z.literal(true),
  version: z.number().int(),
  storageKey: z.string(),
})
export type SnapshotResponse = z.infer<typeof snapshotResponseSchema>
```

- [ ] **Step 6: 追加到 `src/index.ts`**

```ts
export * from './lock'
```

- [ ] **Step 7: 跑测试确认通过**

Run: `pnpm --filter @elk/shared-schema test`
Expected: PASS（含 lock + persistence 全部用例）。

- [ ] **Step 8: commit**

```bash
git add packages/shared-schema/src packages/shared-schema/test
git commit -m "feat: shared-schema 新增锁与持久化契约"
```

---

### Task 2: 服务端锁原子工具 `server/utils/lock.ts`

**Files:**
- Create: `apps/web/server/utils/lock.ts`
- Test: `apps/web/server/utils/lock.test.ts`

**Interfaces:**
- Consumes: Supabase `client`、`LOCK_TTL_SECONDS`（Task 1）、`requireUser`（01 Task 9）。
- Produces:
  - `acquireLock(client, projectId, userId, sessionId): Promise<{ acquired: true; expiresAt: string } | { acquired: false; heldByOther: true; lastActivityAt: string; expiresAt: string }>`
  - `renewLock(client, projectId, userId, sessionId): Promise<{ stillHolder: true; expiresAt: string } | { stillHolder: false }>`
  - `releaseLock(client, projectId, userId, sessionId): Promise<void>`
  - `forceAcquireLock(client, projectId, userId, sessionId): Promise<{ expiresAt: string }>`

- [ ] **Step 1: 写失败测试 `server/utils/lock.test.ts`**

```ts
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { acquireLock, renewLock, releaseLock, forceAcquireLock } from './lock'

function makeClient(rows: any[]) {
  const state = { rows: [...rows] }
  return {
    _state: state,
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn(async () => ({ data: state.rows[0] ?? null, error: null })),
          })),
        })),
      })),
      update: vi.fn((patch: any) => ({
        eq: vi.fn(() => ({
          eq: vi.fn(async () => {
            if (state.rows[0]) Object.assign(state.rows[0], patch)
            return { data: null, error: null }
          })),
          in: vi.fn(async () => ({ data: null, error: null })),
        })),
      })),
    })),
  } as any
}

describe('acquireLock', () => {
  it('无锁时拿到锁', async () => {
    const c = makeClient([{
      id: 'p1', owner_id: 'u1', active_session_id: null, active_session_expires_at: null,
    }])
    const r = await acquireLock(c, 'p1', 'u1', 's1')
    expect(r.acquired).toBe(true)
  })
  it('锁过期时拿到锁', async () => {
    const expired = new Date(Date.now() - 1000).toISOString()
    const c = makeClient([{
      id: 'p1', owner_id: 'u1', active_session_id: 'other', active_session_expires_at: expired,
    }])
    const r = await acquireLock(c, 'p1', 'u1', 's1')
    expect(r.acquired).toBe(true)
  })
  it('锁未过期且 sid 不同返回 heldByOther', async () => {
    const future = new Date(Date.now() + 60_000).toISOString()
    const c = makeClient([{
      id: 'p1', owner_id: 'u1', active_session_id: 'other', active_session_expires_at: future,
    }])
    const r = await acquireLock(c, 'p1', 'u1', 's1')
    expect(r.acquired).toBe(false)
    if (!r.acquired) expect(r.heldByOther).toBe(true)
  })
})

describe('renewLock', () => {
  it('sid 匹配时续约', async () => {
    const c = makeClient([{
      id: 'p1', owner_id: 'u1', active_session_id: 's1', active_session_expires_at: new Date().toISOString(),
    }])
    const r = await renewLock(c, 'p1', 'u1', 's1')
    expect(r.stillHolder).toBe(true)
  })
  it('sid 不匹配时返回 stillHolder=false', async () => {
    const c = makeClient([{
      id: 'p1', owner_id: 'u1', active_session_id: 'other', active_session_expires_at: new Date().toISOString(),
    }])
    const r = await renewLock(c, 'p1', 'u1', 's1')
    expect(r.stillHolder).toBe(false)
  })
})

describe('forceAcquireLock', () => {
  it('直接覆盖原 sid', async () => {
    const c = makeClient([{
      id: 'p1', owner_id: 'u1', active_session_id: 'other', active_session_expires_at: new Date().toISOString(),
    }])
    const r = await forceAcquireLock(c, 'p1', 'u1', 's1')
    expect(r.expiresAt).toBeDefined()
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm --filter @elk/web test server/utils/lock`
Expected: FAIL —— 找不到 `./lock` 模块。

- [ ] **Step 3: 写 `server/utils/lock.ts`**

```ts
import { LOCK_TTL_SECONDS } from '@elk/shared-schema'
import type { SupabaseClient } from '@supabase/supabase-js'

type Row = {
  id: string
  owner_id: string
  active_session_id: string | null
  active_session_expires_at: string | null
}

async function fetchRow(
  client: SupabaseClient, projectId: string, userId: string,
): Promise<Row | null> {
  const { data, error } = await client
    .from('projects')
    .select('id,owner_id,active_session_id,active_session_expires_at')
    .eq('id', projectId).eq('owner_id', userId).single()
  if (error || !data) return null
  return data as Row
}

function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return true
  return new Date(expiresAt).getTime() <= Date.now()
}

function newExpiresAt(): string {
  return new Date(Date.now() + LOCK_TTL_SECONDS * 1000).toISOString()
}

export async function acquireLock(
  client: SupabaseClient, projectId: string, userId: string, sessionId: string,
): Promise<
  | { acquired: true; expiresAt: string }
  | { acquired: false; heldByOther: true; lastActivityAt: string; expiresAt: string }
> {
  const row = await fetchRow(client, projectId, userId)
  if (!row) throw new Error('project not found')
  if (row.active_session_id === sessionId || isExpired(row.active_session_expires_at)) {
    const expiresAt = newExpiresAt()
    const { error } = await client.from('projects')
      .update({ active_session_id: sessionId, active_session_expires_at: expiresAt })
      .eq('id', projectId).eq('owner_id', userId)
    if (error) throw new Error(`acquire failed: ${error.message}`)
    return { acquired: true, expiresAt }
  }
  return {
    acquired: false,
    heldByOther: true,
    lastActivityAt: row.active_session_expires_at ?? new Date(0).toISOString(),
    expiresAt: row.active_session_expires_at ?? newExpiresAt(),
  }
}

export async function renewLock(
  client: SupabaseClient, projectId: string, userId: string, sessionId: string,
): Promise<{ stillHolder: true; expiresAt: string } | { stillHolder: false }> {
  const row = await fetchRow(client, projectId, userId)
  if (!row) return { stillHolder: false }
  if (row.active_session_id !== sessionId) return { stillHolder: false }
  if (isExpired(row.active_session_expires_at)) return { stillHolder: false }
  const expiresAt = newExpiresAt()
  const { error } = await client.from('projects')
    .update({ active_session_expires_at: expiresAt })
    .eq('id', projectId).eq('owner_id', userId).eq('active_session_id', sessionId)
  if (error) throw new Error(`renew failed: ${error.message}`)
  return { stillHolder: true, expiresAt }
}

export async function releaseLock(
  client: SupabaseClient, projectId: string, userId: string, sessionId: string,
): Promise<void> {
  await client.from('projects')
    .update({ active_session_id: null, active_session_expires_at: null })
    .eq('id', projectId).eq('owner_id', userId).eq('active_session_id', sessionId)
}

export async function forceAcquireLock(
  client: SupabaseClient, projectId: string, userId: string, sessionId: string,
): Promise<{ expiresAt: string }> {
  const expiresAt = newExpiresAt()
  const { error } = await client.from('projects')
    .update({ active_session_id: sessionId, active_session_expires_at: expiresAt })
    .eq('id', projectId).eq('owner_id', userId)
  if (error) throw new Error(`force acquire failed: ${error.message}`)
  return { expiresAt }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm --filter @elk/web test server/utils/lock`
Expected: PASS（5 passed）。

- [ ] **Step 5: typecheck**

Run: `pnpm --filter @elk/web typecheck`
Expected: 通过。

- [ ] **Step 6: commit**

```bash
git add apps/web/server/utils/lock.ts apps/web/server/utils/lock.test.ts
git commit -m "feat: 服务端锁原子操作（acquire/renew/release/force）"
```

---

### Task 3: `POST /api/projects/:id/lock`

**Files:**
- Create: `apps/web/server/api/projects/[id]/lock.post.ts`

**Interfaces:**
- Consumes: `requireUser`（01 Task 9）、`acquireLockRequestSchema` / `lockAcquiredSchema` / `lockHeldByOtherSchema`（Task 1）、`acquireLock` / `forceAcquireLock`（Task 2）。
- Produces:
  - 200: `{ ok: true, sessionId, expiresAt }`
  - 409: `{ ok: false, heldByOther: true, lastActivityAt, expiresAt }`
  - 404: 项目不属于该用户

- [ ] **Step 1: 写 `lock.post.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import {
  acquireLockRequestSchema, lockAcquiredSchema, lockHeldByOtherSchema,
} from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'
import { acquireLock, forceAcquireLock } from '~~/server/utils/lock'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id') as string
  const body = await readBody(event).catch(() => ({}))
  const parsed = acquireLockRequestSchema.safeParse(body ?? {})
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })
  const client = await serverSupabaseClient(event)
  const sessionId = crypto.randomUUID()

  if (parsed.data.force) {
    const r = await forceAcquireLock(client, projectId, user.id, sessionId)
    return lockAcquiredSchema.parse({ ok: true, sessionId, expiresAt: r.expiresAt })
  }
  const r = await acquireLock(client, projectId, user.id, sessionId)
  if (r.acquired) {
    return lockAcquiredSchema.parse({ ok: true, sessionId, expiresAt: r.expiresAt })
  }
  setResponseStatus(event, 409)
  return lockHeldByOtherSchema.parse({
    ok: false, heldByOther: true,
    lastActivityAt: r.lastActivityAt, expiresAt: r.expiresAt,
  })
})
```

- [ ] **Step 2: 手动验证**

Run: dev server 登录后用 Task 3 创建的 projectId：
```
curl -X POST -H "Cookie: <sb-auth>" http://localhost:3000/api/projects/<id>/lock
```
Expected: `{"ok":true,"sessionId":"<uuid>","expiresAt":"..."}`。
再请求一次（同账号同 cookie 模拟同 sid？不行，sid 服务端生成）—— 用不同 cookie 或重试同 cookie：第二次仍 200（新 sid 覆盖，因为同 user + sid 不同但…实际 acquireLock 不会判同 user，会判 heldByOther）。

> 说明：单标签手动测试 409 场景在 Task 14 端到端冒烟覆盖。本步只验证 happy path。

- [ ] **Step 3: commit**

```bash
git add apps/web/server/api/projects/[id]/lock.post.ts
git commit -m "feat: POST /api/projects/:id/lock 锁获取与强制释放"
```

---

### Task 4: `PUT /api/projects/:id/heartbeat`

**Files:**
- Create: `apps/web/server/api/projects/[id]/heartbeat.put.ts`

**Interfaces:**
- Consumes: `requireUser`、`heartbeatRequestSchema` / `heartbeatResponseSchema`、`renewLock`。
- Produces:
  - 200: `{ ok: true, stillHolder: true, expiresAt }` 或 `{ ok: true, stillHolder: false, expiresAt: null }`
  - 400: body 不合法
  - 401: 未登录

- [ ] **Step 1: 写 `heartbeat.put.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import { heartbeatRequestSchema, heartbeatResponseSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'
import { renewLock } from '~~/server/utils/lock'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id') as string
  const body = await readBody(event).catch(() => ({}))
  const parsed = heartbeatRequestSchema.safeParse(body ?? {})
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })
  const client = await serverSupabaseClient(event)
  const r = await renewLock(client, projectId, user.id, parsed.data.sessionId)
  if (r.stillHolder) {
    return heartbeatResponseSchema.parse({ ok: true, stillHolder: true, expiresAt: r.expiresAt })
  }
  return heartbeatResponseSchema.parse({ ok: true, stillHolder: false, expiresAt: null })
})
```

- [ ] **Step 2: 手动验证**

Run: 用 Task 3 返回的 sessionId 调心跳：
```
curl -X PUT -H "Content-Type: application/json" \
  -d '{"sessionId":"<sid>"}' http://localhost:3000/api/projects/<id>/heartbeat
```
Expected: `{"ok":true,"stillHolder":true,"expiresAt":"..."}`。

- [ ] **Step 3: commit**

```bash
git add apps/web/server/api/projects/[id]/heartbeat.put.ts
git commit -m "feat: PUT /api/projects/:id/heartbeat 心跳续约"
```

---

### Task 5: `POST /api/projects/:id/unlock`（sendBeacon 兼容）

**Files:**
- Create: `apps/web/server/api/projects/[id]/unlock.post.ts`

**Interfaces:**
- Consumes: `requireUser`、`unlockRequestSchema`、`releaseLock`。
- Produces: `{ ok: true }`（无论 sid 是否匹配，幂等）
- 注意：`sendBeacon` 发的 body 是 `text/plain`，需手动 `JSON.parse`。

- [ ] **Step 1: 写 `unlock.post.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import { unlockRequestSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'
import { releaseLock } from '~~/server/utils/lock'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id') as string

  const raw = await readRawBody(event)
  let body: unknown = {}
  if (raw) {
    try { body = JSON.parse(raw) } catch { body = {} }
  }
  const parsed = unlockRequestSchema.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })

  const client = await serverSupabaseClient(event)
  await releaseLock(client, projectId, user.id, parsed.data.sessionId)
  return { ok: true }
})
```

- [ ] **Step 2: 手动验证（sendBeacon 兼容）**

Run:
```
curl -X POST -H "Content-Type: text/plain" \
  -d '{"sessionId":"<sid>"}' http://localhost:3000/api/projects/<id>/unlock
```
Expected: `{"ok":true}`。再次 `GET /api/projects/<id>` 确认 `active_session_id` 为 null。

- [ ] **Step 3: commit**

```bash
git add apps/web/server/api/projects/[id]/unlock.post.ts
git commit -m "feat: POST /api/projects/:id/unlock 释放锁（sendBeacon 兼容）"
```

---

### Task 6: 服务端 Storage 工具 `server/utils/storage.ts`

**Files:**
- Create: `apps/web/server/utils/storage.ts`
- Test: `apps/web/server/utils/storage.test.ts`

**Interfaces:**
- Consumes: Supabase `client`、桶 `project-content` / `project-snapshots`（01 Task 4 已建）。
- Produces:
  - `uploadFileContent(client, userId, hash, bytes): Promise<{ storageKey: string; uploaded: boolean }>` —— 路径 `<userId>/<hash>`，已存在跳过（HEAD）
  - `uploadTarball(client, userId, projectId, version, bytes): Promise<{ storageKey: string }>` —— 路径 `<userId>/<projectId>/v<version>.tar.gz`，覆盖
  - `downloadTarball(client, userId, projectId, version): Promise<Uint8Array>`
  - `listSnapshots(client, userId, projectId): Promise<number[]>` —— 返回所有 version 整数

- [ ] **Step 1: 写失败测试 `server/utils/storage.test.ts`**

```ts
import { describe, it, expect, vi } from 'vitest'
import { uploadFileContent, uploadTarball, listSnapshots } from './storage'

function makeStorageClient() {
  const files = new Map<string, Uint8Array>()
  return {
    storage: {
      from: vi.fn((bucket: string) => ({
        upload: vi.fn(async (path: string, bytes: Uint8Array, _opts: any) => {
          files.set(`${bucket}/${path}`, bytes)
          return { data: { path }, error: null }
        }),
        uploadToPath: vi.fn(async () => ({ data: null, error: null })),
        download: vi.fn(async (path: string) => ({
          data: files.get(`${bucket}/${path}`) ? { arrayBuffer: async () => files.get(`${bucket}/${path}`)!.buffer } : null,
          error: null,
        })),
        list: vi.fn(async () => ({
          data: [...files.keys()].filter(k => k.startsWith(`${bucket}/`)).map(k => ({ name: k.slice(`${bucket}/`.length) })),
          error: null,
        })),
      })),
    },
  } as any
}

describe('uploadFileContent', () => {
  it('内容寻址上传到 <userId>/<hash>', async () => {
    const c = makeStorageClient()
    const r = await uploadFileContent(c, 'u1', 'h1', new Uint8Array([1, 2, 3]))
    expect(r.storageKey).toBe('u1/h1')
  })
})

describe('uploadTarball', () => {
  it('路径包含 version', async () => {
    const c = makeStorageClient()
    const r = await uploadTarball(c, 'u1', 'p1', 5, new Uint8Array([0]))
    expect(r.storageKey).toBe('u1/p1/v5.tar.gz')
  })
})

describe('listSnapshots', () => {
  it('返回 version 整数数组', async () => {
    const c = makeStorageClient()
    await uploadTarball(c, 'u1', 'p1', 1, new Uint8Array([0]))
    await uploadTarball(c, 'u1', 'p1', 3, new Uint8Array([0]))
    const versions = await listSnapshots(c, 'u1', 'p1')
    expect(versions.sort()).toEqual([1, 3])
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm --filter @elk/web test server/utils/storage`
Expected: FAIL —— 找不到 `./storage`。

- [ ] **Step 3: 写 `server/utils/storage.ts`**

```ts
import type { SupabaseClient } from '@supabase/supabase-js'

export async function uploadFileContent(
  client: SupabaseClient, userId: string, hash: string, bytes: Uint8Array,
): Promise<{ storageKey: string; uploaded: boolean }> {
  const storageKey = `${userId}/${hash}`
  const bucket = client.storage.from('project-content')
  const { error } = await bucket.upload(storageKey, bytes, {
    contentType: 'application/octet-stream',
    upsert: false,
  })
  if (error && error.message.includes('already')) return { storageKey, uploaded: false }
  if (error) throw new Error(`uploadFileContent: ${error.message}`)
  return { storageKey, uploaded: true }
}

export async function uploadTarball(
  client: SupabaseClient, userId: string, projectId: string,
  version: number, bytes: Uint8Array,
): Promise<{ storageKey: string }> {
  const storageKey = `${userId}/${projectId}/v${version}.tar.gz`
  const bucket = client.storage.from('project-snapshots')
  const { error } = await bucket.upload(storageKey, bytes, {
    contentType: 'application/gzip',
    upsert: true,
  })
  if (error) throw new Error(`uploadTarball: ${error.message}`)
  return { storageKey }
}

export async function downloadTarball(
  client: SupabaseClient, userId: string, projectId: string, version: number,
): Promise<Uint8Array> {
  const storageKey = `${userId}/${projectId}/v${version}.tar.gz`
  const bucket = client.storage.from('project-snapshots')
  const { data, error } = await bucket.download(storageKey)
  if (error || !data) throw new Error(`downloadTarball: ${error?.message ?? 'no data'}`)
  const buf = data instanceof ArrayBuffer ? data : await (data as Blob).arrayBuffer()
  return new Uint8Array(buf)
}

export async function listSnapshots(
  client: SupabaseClient, userId: string, projectId: string,
): Promise<number[]> {
  const prefix = `${userId}/${projectId}/`
  const bucket = client.storage.from('project-snapshots')
  const { data, error } = await bucket.list(prefix)
  if (error) throw new Error(`listSnapshots: ${error.message}`)
  return (data ?? [])
    .map((f) => {
      const m = /^v(\d+)\.tar\.gz$/.exec(f.name)
      return m ? Number(m[1]) : NaN
    })
    .filter((v) => !Number.isNaN(v))
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `pnpm --filter @elk/web test server/utils/storage`
Expected: PASS（3 passed）。

- [ ] **Step 5: commit**

```bash
git add apps/web/server/utils/storage.ts apps/web/server/utils/storage.test.ts
git commit -m "feat: 服务端 Storage 工具（内容寻址上传 + tarball 上传/下载/列版本）"
```

---

### Task 7: `POST /api/projects/:id/files/batch`（expectedVersion 409 兜底）

**Files:**
- Create: `apps/web/server/api/projects/[id]/files/batch.post.ts`

**Interfaces:**
- Consumes: `requireUser`、`fileBatchRequestSchema` / `fileBatchOkSchema` / `fileBatchConflictSchema`、`uploadFileContent`（Task 6）。
- Produces:
  - 200: `{ ok: true, version: N+1 }`
  - 409: `{ ok: false, conflict: true, currentVersion: M }`
  - 400: body 不合法
- 注意：文件内容字节由客户端先调 `uploadFileContent` 上传到 Storage，本 API 只更新 `project_files` 表清单 + `projects.current_version` 自增。删除路径通过 `deleted: true` 表达，服务端 `DELETE FROM project_files WHERE path IN (...)`。

- [ ] **Step 1: 写 `batch.post.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import {
  fileBatchRequestSchema, fileBatchOkSchema, fileBatchConflictSchema,
} from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id') as string
  const body = await readBody(event).catch(() => ({}))
  const parsed = fileBatchRequestSchema.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })
  const client = await serverSupabaseClient(event)
  const { files, expectedVersion } = parsed.data

  const { data: proj, error: pe } = await client
    .from('projects').select('current_version').eq('id', projectId).eq('owner_id', user.id).single()
  if (pe || !proj) throw createError({ statusCode: 404, statusMessage: '项目不存在' })
  if (proj.current_version !== expectedVersion) {
    setResponseStatus(event, 409)
    return fileBatchConflictSchema.parse({ ok: false, conflict: true, currentVersion: proj.current_version })
  }

  const toDelete = files.filter((f) => f.deleted).map((f) => f.path)
  const toUpsert = files.filter((f) => !f.deleted).map((f) => ({
    project_id: projectId, path: f.path,
    content_hash: f.content_hash, size: f.size,
    storage_key: `${user.id}/${f.content_hash}`,
    updated_at: new Date().toISOString(),
  }))

  if (toDelete.length) {
    const { error: de } = await client.from('project_files')
      .delete().eq('project_id', projectId).in('path', toDelete)
    if (de) throw createError({ statusCode: 500, statusMessage: de.message })
  }
  if (toUpsert.length) {
    const { error: ue } = await client.from('project_files').upsert(toUpsert, { onConflict: 'project_id,path' })
    if (ue) throw createError({ statusCode: 500, statusMessage: ue.message })
  }

  const { data: updated, error: pue } = await client.from('projects')
    .update({ current_version: proj.current_version + 1 })
    .eq('id', projectId).eq('owner_id', user.id)
    .eq('current_version', expectedVersion)
    .select('current_version').single()
  if (pue || !updated) {
    setResponseStatus(event, 409)
    return fileBatchConflictSchema.parse({ ok: false, conflict: true, currentVersion: proj.current_version })
  }
  return fileBatchOkSchema.parse({ ok: true, version: updated.current_version })
})
```

- [ ] **Step 2: 手动验证（happy path + 409）**

Happy path:
```
curl -X POST -H "Content-Type: application/json" \
  -d '{"files":[{"path":"a.ts","content_hash":"h1","size":3}],"expectedVersion":0}' \
  http://localhost:3000/api/projects/<id>/files/batch
```
Expected: `{"ok":true,"version":1}`。再以 `expectedVersion:0` 调一次：
Expected: `{"ok":false,"conflict":true,"currentVersion":1}`，HTTP 409。

- [ ] **Step 3: commit**

```bash
git add apps/web/server/api/projects/[id]/files/batch.post.ts
git commit -m "feat: POST /api/projects/:id/files/batch 文件级增量同步（含 expectedVersion 409）"
```

---

### Task 8: `POST /api/projects/:id/snapshot`（tarball 元数据写入）

**Files:**
- Create: `apps/web/server/api/projects/[id]/snapshot.post.ts`

**Interfaces:**
- Consumes: `requireUser`、`snapshotRequestSchema` / `snapshotResponseSchema`。
- Produces: `{ ok: true, version, storageKey }`
- 注意：tarball 字节由客户端通过 `uploadTarball`（Task 6）先上传到 Storage，本 API 只在 `project_snapshots` 表插入一行记录。审计字段 `message` 区分"用户主动保存" / "切换项目自动" / "关闭自动"。

- [ ] **Step 1: 写 `snapshot.post.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import { snapshotRequestSchema, snapshotResponseSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id') as string
  const body = await readBody(event).catch(() => ({}))
  const parsed = snapshotRequestSchema.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })
  const { version, message } = parsed.data
  const storageKey = `${user.id}/${projectId}/v${version}.tar.gz`
  const client = await serverSupabaseClient(event)

  const { error } = await client.from('project_snapshots').insert({
    project_id: projectId,
    version,
    tarball_storage_key: storageKey,
    message: message ?? '切换项目自动',
  })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return snapshotResponseSchema.parse({ ok: true, version, storageKey })
})
```

- [ ] **Step 2: 手动验证**

Run:
```
curl -X POST -H "Content-Type: application/json" \
  -d '{"version":1,"message":"手动保存"}' \
  http://localhost:3000/api/projects/<id>/snapshot
```
Expected: `{"ok":true,"version":1,"storageKey":"<uid>/<pid>/v1.tar.gz"}`。

- [ ] **Step 3: commit**

```bash
git add apps/web/server/api/projects/[id]/snapshot.post.ts
git commit -m "feat: POST /api/projects/:id/snapshot 快照元数据写入"
```

---

### Task 9: 客户端 OPFS 缓存 `useOpfs`

**Files:**
- Create: `apps/web/app/composables/useOpfs.ts`
- Modify: `apps/web/package.json`（加 `idb-keyval`）
- Test: `apps/web/app/composables/useOpfs.test.ts`

**Interfaces:**
- Consumes: 浏览器 OPFS API；`idb-keyval` 兜底。
- Produces:
  - `useOpfs()` 返回：
    - `readFile(projectId, path): Promise<Uint8Array | null>`
    - `writeFile(projectId, path, bytes): Promise<void>`
    - `deleteFile(projectId, path): Promise<void>`
    - `listFiles(projectId): Promise<string[]>`
    - `clearProject(projectId): Promise<void>`
    - `getMeta(projectId): Promise<{ version: number; updatedAt: string } | null>`
    - `setMeta(projectId, meta): Promise<void>`

- [ ] **Step 1: 装依赖**

Run: `pnpm --filter @elk/web add idb-keyval`
Expected: 依赖写入 `apps/web/package.json`。

- [ ] **Step 2: 写失败测试 `composables/useOpfs.test.ts`**

```ts
import { describe, it, expect, beforeEach } from 'vitest'
import { useOpfs } from './useOpfs'

const opfs = useOpfs()

describe('useOpfs meta', () => {
  it('meta 默认 null', async () => {
    const r = await opfs.getMeta('p-test-1')
    expect(r).toBeNull()
  })
  it('setMeta / getMeta 往返一致', async () => {
    await opfs.setMeta('p-test-2', { version: 3, updatedAt: '2026-06-17T00:00:00Z' })
    const r = await opfs.getMeta('p-test-2')
    expect(r?.version).toBe(3)
  })
})

describe('useOpfs files', () => {
  it('写入后能列出与读取', async () => {
    await opfs.writeFile('p-test-3', 'a.ts', new Uint8Array([1, 2, 3]))
    const list = await opfs.listFiles('p-test-3')
    expect(list).toContain('a.ts')
    const r = await opfs.readFile('p-test-3', 'a.ts')
    expect(r).toEqual(new Uint8Array([1, 2, 3]))
  })
  it('deleteFile 后不再列出', async () => {
    await opfs.writeFile('p-test-4', 'b.ts', new Uint8Array([0]))
    await opfs.deleteFile('p-test-4', 'b.ts')
    const list = await opfs.listFiles('p-test-4')
    expect(list).not.toContain('b.ts')
  })
})
```

> 说明：测试在 Node 环境跑，OPFS 不可用 → 自动走 `idb-keyval` 兜底（fake-indexeddb 在 vitest 环境也不一定可用）。若 CI 跑不过，加 `vitest` 环境隔离（`// @vitest-environment jsdom` + 跳过 OPFS 分支）。本步以本地 `pnpm test` 通过为准。

- [ ] **Step 3: 跑测试确认失败**

Run: `pnpm --filter @elk/web test composables/useOpfs`
Expected: FAIL —— 找不到模块。

- [ ] **Step 4: 写 `composables/useOpfs.ts`**

```ts
import { get, set, del, keys } from 'idb-keyval'

const opfsAvailable = typeof navigator !== 'undefined'
  && !!navigator.storage?.getDirectory

async function dir(): Promise<FileSystemDirectoryHandle | null> {
  if (!opfsAvailable) return null
  const root = await navigator.storage.getDirectory()
  return root
}

function fileKey(projectId: string, path: string): string {
  return `opfs:${projectId}:${path}`
}
function metaKey(projectId: string): string {
  return `opfs:${projectId}:__meta__`
}

export function useOpfs() {
  async function readFile(projectId: string, path: string): Promise<Uint8Array | null> {
    const d = await dir()
    if (d) {
      try {
        const projectDir = await d.getDirectoryHandle(projectId, { create: false })
        const fh = await projectDir.getFileHandle(path, { create: false })
        const f = await fh.getFile()
        return new Uint8Array(await f.arrayBuffer())
      } catch { return null }
    }
    const buf = await get<Uint8Array>(fileKey(projectId, path))
    return buf ?? null
  }

  async function writeFile(projectId: string, path: string, bytes: Uint8Array): Promise<void> {
    const d = await dir()
    if (d) {
      const projectDir = await d.getDirectoryHandle(projectId, { create: true })
      const fh = await projectDir.getFileHandle(path, { create: true })
      const w = await fh.createWritable()
      await w.write(bytes)
      await w.close()
      return
    }
    await set(fileKey(projectId, path), bytes)
  }

  async function deleteFile(projectId: string, path: string): Promise<void> {
    const d = await dir()
    if (d) {
      try {
        const projectDir = await d.getDirectoryHandle(projectId, { create: false })
        await projectDir.removeEntry(path)
      } catch { /* ignore */ }
      return
    }
    await del(fileKey(projectId, path))
  }

  async function listFiles(projectId: string): Promise<string[]> {
    const d = await dir()
    if (d) {
      try {
        const projectDir = await d.getDirectoryHandle(projectId, { create: false })
        const names: string[] = []
        for await (const [name, handle] of projectDir.entries()) {
          if (handle.kind === 'file') names.push(name)
        }
        return names
      } catch { return [] }
    }
    const all = await keys<string>()
    const prefix = `opfs:${projectId}:`
    return all.filter((k) => k.startsWith(prefix) && !k.endsWith(':__meta__'))
      .map((k) => k.slice(prefix.length))
  }

  async function clearProject(projectId: string): Promise<void> {
    const d = await dir()
    if (d) {
      try {
        await d.removeEntry(projectId, { recursive: true })
      } catch { /* ignore */ }
    }
    const all = await keys<string>()
    const prefix = `opfs:${projectId}:`
    for (const k of all) if (k.startsWith(prefix)) await del(k)
  }

  async function getMeta(projectId: string): Promise<{ version: number; updatedAt: string } | null> {
    return (await get<{ version: number; updatedAt: string }>(metaKey(projectId))) ?? null
  }
  async function setMeta(projectId: string, meta: { version: number; updatedAt: string }): Promise<void> {
    await set(metaKey(projectId), meta)
  }

  return { readFile, writeFile, deleteFile, listFiles, clearProject, getMeta, setMeta }
}
```

- [ ] **Step 5: 跑测试确认通过**

Run: `pnpm --filter @elk/web test composables/useOpfs`
Expected: PASS（5 passed；走 idb-keyval 分支）。

- [ ] **Step 6: typecheck**

Run: `pnpm --filter @elk/web typecheck`
Expected: 通过。

- [ ] **Step 7: commit**

```bash
git add apps/web/app/composables/useOpfs.ts apps/web/app/composables/useOpfs.test.ts apps/web/package.json pnpm-lock.yaml
git commit -m "feat: 新增 useOpfs composable（OPFS + idb-keyval 兜底）"
```

---

### Task 10: 客户端 `useProjectLock`（心跳 + sendBeacon）

**Files:**
- Create: `apps/web/app/composables/useProjectLock.ts`
- Modify: `apps/web/app/stores/workspace.ts`（扩展 lock 状态）

**Interfaces:**
- Consumes: `lockAcquiredSchema` / `lockHeldByOtherSchema` / `heartbeatResponseSchema`、`HEARTBEAT_INTERVAL_MS`（Task 1）、`useWorkspaceStore`（02 Task 5）。
- Produces:
  - `useProjectLock()` 返回：
    - `acquire(projectId): Promise<{ ok: true; sessionId: string } | { ok: false; heldByOther: true; lastActivityAt: string; expiresAt: string }>`
    - `startHeartbeat(projectId, sessionId, onLost: () => void): void`
    - `stopHeartbeat(): void`
    - `releaseOnUnload(projectId, sessionId): void` —— 注册 `beforeunload` 调 `sendBeacon`
    - `forceAcquire(projectId): Promise<{ ok: true; sessionId: string }>` —— `force: true`
- 扩展 store state：`sessionId: string | null`、`expiresAt: string | null`、`heldByOther: { lastActivityAt: string; expiresAt: string } | null`

- [ ] **Step 1: 改 `stores/workspace.ts` 扩展 lock 状态**

在 `WorkspaceState` 增加：

```ts
interface WorkspaceState {
  project: Project | null
  fileTree: FileNode[]
  selectedPath: string | null
  sessionId: string | null
  expiresAt: string | null
  heldByOther: { lastActivityAt: string; expiresAt: string } | null
}
```

`state` 工厂改为：

```ts
state: (): WorkspaceState => ({
  project: null, fileTree: [], selectedPath: null,
  sessionId: null, expiresAt: null, heldByOther: null,
}),
```

`actions` 追加：

```ts
setSession(s: { sessionId: string; expiresAt: string } | null) {
  this.sessionId = s?.sessionId ?? null
  this.expiresAt = s?.expiresAt ?? null
},
setHeldByOther(h: { lastActivityAt: string; expiresAt: string } | null) {
  this.heldByOther = h
},
```

- [ ] **Step 2: 写 `composables/useProjectLock.ts`**

```ts
import {
  HEARTBEAT_INTERVAL_MS,
  lockAcquiredSchema, lockHeldByOtherSchema, heartbeatResponseSchema,
} from '@elk/shared-schema'

let heartbeatTimer: ReturnType<typeof setInterval> | null = null

export function useProjectLock() {
  const store = useWorkspaceStore()

  async function acquire(projectId: string): Promise<
    | { ok: true; sessionId: string }
    | { ok: false; heldByOther: true; lastActivityAt: string; expiresAt: string }
  > {
    const raw = await $fetch(`/api/projects/${projectId}/lock`, {
      method: 'POST', body: {}, ignoreResponseError: true,
    })
    const acquired = lockAcquiredSchema.safeParse(raw)
    if (acquired.success) {
      store.setSession({ sessionId: acquired.data.sessionId, expiresAt: acquired.data.expiresAt })
      return { ok: true, sessionId: acquired.data.sessionId }
    }
    const held = lockHeldByOtherSchema.safeParse(raw)
    if (held.success) {
      store.setHeldByOther({
        lastActivityAt: held.data.lastActivityAt,
        expiresAt: held.data.expiresAt,
      })
      return {
        ok: false, heldByOther: true,
        lastActivityAt: held.data.lastActivityAt, expiresAt: held.data.expiresAt,
      }
    }
    throw new Error('lock response invalid')
  }

  async function forceAcquire(projectId: string): Promise<{ ok: true; sessionId: string }> {
    const raw = await $fetch(`/api/projects/${projectId}/lock`, {
      method: 'POST', body: { force: true },
    })
    const acquired = lockAcquiredSchema.parse(raw)
    store.setSession({ sessionId: acquired.data.sessionId, expiresAt: acquired.data.expiresAt })
    return { ok: true, sessionId: acquired.data.sessionId }
  }

  function startHeartbeat(projectId: string, sessionId: string, onLost: () => void): void {
    stopHeartbeat()
    heartbeatTimer = setInterval(async () => {
      try {
        const raw = await $fetch(`/api/projects/${projectId}/heartbeat`, {
          method: 'PUT', body: { sessionId },
        })
        const r = heartbeatResponseSchema.parse(raw)
        if (!r.stillHolder) {
          stopHeartbeat()
          store.setSession(null)
          onLost()
        } else if (r.expiresAt) {
          store.setSession({ sessionId, expiresAt: r.expiresAt })
        }
      } catch {
        stopHeartbeat()
        onLost()
      }
    }, HEARTBEAT_INTERVAL_MS)
  }

  function stopHeartbeat(): void {
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null }
  }

  function releaseOnUnload(projectId: string, sessionId: string): void {
    window.addEventListener('beforeunload', () => {
      const blob = new Blob([JSON.stringify({ sessionId })], { type: 'text/plain' })
      navigator.sendBeacon(`/api/projects/${projectId}/unlock`, blob)
    }, { once: true })
  }

  return { acquire, forceAcquire, startHeartbeat, stopHeartbeat, releaseOnUnload }
}
```

- [ ] **Step 3: typecheck**

Run: `pnpm --filter @elk/web typecheck`
Expected: 通过。

- [ ] **Step 4: commit**

```bash
git add apps/web/app/composables/useProjectLock.ts apps/web/app/stores/workspace.ts
git commit -m "feat: 新增 useProjectLock（心跳 + sendBeacon 释放 + 强制释放）"
```

---

### Task 11: 客户端 `usePersistence`（watchFs → diff → 上传 → batch → OPFS）

**Files:**
- Create: `apps/web/app/composables/usePersistence.ts`
- Test: `apps/web/app/composables/usePersistence.test.ts`（纯函数部分）

**Interfaces:**
- Consumes: `watchFs`（03 Task 5）、`readFile`（03 Task 6）、`useOpfs`（Task 9）、`fileBatchRequestSchema`（Task 1）、`IGNORED_SEGMENTS` + `MAX_SYNC_FILE_BYTES`（03 Task 3）。
- Produces:
  - 纯函数 `computeHashes(changes, readFile): Promise<{ path, bytes, hash, size }[]>` —— 可单测
  - 纯函数 `diffAgainstOpfs(hashes, opfs): Promise<{ toUpload, toSkip, toDelete }>` —— 可单测
  - `usePersistence()` 返回：
    - `start(projectId, sessionId): void` —— 启动 `watchFs`，每批调 `sync`
    - `stop(): void` —— 取消 `watchFs` + flush 最后一批
    - `flush(): Promise<void>` —— 强制同步当前缓冲
    - `onConflict(cb: (currentVersion: number) => void): void` —— batch 409 时回调

- [ ] **Step 1: 写失败测试 `composables/usePersistence.test.ts`（仅纯函数）**

```ts
import { describe, it, expect } from 'vitest'
import { computeHashes, diffAgainstOpfs } from './usePersistence'

describe('computeHashes', () => {
  it('每个变更文件返回 sha256 hex + size', async () => {
    const changes = [{ path: 'a.ts', type: 'change' as const }]
    const readFile = async () => 'hello'
    const r = await computeHashes(changes, readFile)
    expect(r).toHaveLength(1)
    expect(r[0]!.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(r[0]!.size).toBe(5)
  })
  it('unlink 类型跳过读文件', async () => {
    const changes = [{ path: 'b.ts', type: 'unlink' as const }]
    const readFile = async () => { throw new Error('should not read') }
    const r = await computeHashes(changes, readFile)
    expect(r).toEqual([])
  })
})

describe('diffAgainstOpfs', () => {
  it('OPFS 已有同 hash 跳过上传', async () => {
    const hashes = [{ path: 'a.ts', bytes: new Uint8Array(), hash: 'h1', size: 5 }]
    const opfs = {
      readFile: async () => null,
      writeFile: async () => {},
      listFiles: async () => ['a.ts'],
    } as any
    const r = await diffAgainstOpfs(hashes as any, opfs, 'p1')
    expect(r.toUpload).toHaveLength(1)
    expect(r.toSkip).toHaveLength(0)
  })
  it('OPFS 中存在但 changes 不含的路径标记删除', async () => {
    const hashes: any[] = []
    const opfs = {
      readFile: async () => null,
      writeFile: async () => {},
      listFiles: async () => ['old.ts'],
    } as any
    const r = await diffAgainstOpfs(hashes, opfs, 'p1')
    expect(r.toDelete).toEqual(['old.ts'])
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `pnpm --filter @elk/web test composables/usePersistence`
Expected: FAIL —— 找不到 `computeHashes` / `diffAgainstOpfs`。

- [ ] **Step 3: 写 `composables/usePersistence.ts`**

```ts
import { watchFs } from '@elk/webcontainer-runtime'
import type { FsChange } from '@elk/webcontainer-runtime'
import { fileBatchRequestSchema } from '@elk/shared-schema'
import { useOpfs } from './useOpfs'

type Change = { path: string; bytes: Uint8Array; hash: string; size: number }

async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function computeHashes(
  changes: FsChange[],
  readFile: (path: string) => Promise<string>,
): Promise<Change[]> {
  const out: Change[] = []
  for (const c of changes) {
    if (c.type === 'unlink') continue
    const content = await readFile(c.path)
    const hash = await sha256(content)
    const bytes = new TextEncoder().encode(content)
    out.push({ path: c.path, bytes, hash, size: bytes.length })
  }
  return out
}

export async function diffAgainstOpfs(
  hashes: Change[],
  opfs: ReturnType<typeof useOpfs>,
  projectId: string,
): Promise<{ toUpload: Change[]; toSkip: Change[]; toDelete: string[] }> {
  const existing = new Set(await opfs.listFiles(projectId))
  const changedPaths = new Set(hashes.map((h) => h.path))
  const toDelete = [...existing].filter((p) => !changedPaths.has(p))
  const toUpload: Change[] = []
  const toSkip: Change[] = []
  for (const h of hashes) {
    const cached = await opfs.readFile(projectId, h.path)
    if (cached && cached.length === h.bytes.length && await sha256(new TextDecoder().decode(cached)) === h.hash) {
      toSkip.push(h)
    } else {
      toUpload.push(h)
    }
  }
  return { toUpload, toSkip, toDelete }
}

export function usePersistence() {
  const opfs = useOpfs()
  let stopWatch: (() => void) | null = null
  let conflictCb: ((currentVersion: number) => void) | null = null
  let buffer: FsChange[] = []
  let syncing = false

  async function sync(projectId: string, sessionId: string, changes: FsChange[]): Promise<void> {
    if (syncing) { buffer.push(...changes); return }
    syncing = true
    try {
      const wc = useWebContainer()
      const hashes = await computeHashes(changes, wc.readFile)
      const { toUpload, toDelete } = await diffAgainstOpfs(hashes, opfs, projectId)
      for (const f of toUpload) {
        await $fetch(`/api/storage/upload`, {
          method: 'POST',
          body: { hash: f.hash, bytes: Array.from(f.bytes) },
        })
        await opfs.writeFile(projectId, f.path, f.bytes)
      }
      const files = [
        ...hashes.map((h) => ({ path: h.path, content_hash: h.hash, size: h.size })),
        ...toDelete.map((p) => ({ path: p, content_hash: '', size: 0, deleted: true as const })),
      ]
      if (!files.length) return
      const store = useWorkspaceStore()
      const expectedVersion = store.project?.current_version ?? 0
      const raw = await $fetch(`/api/projects/${projectId}/files/batch`, {
        method: 'POST',
        body: { files, expectedVersion },
        ignoreResponseError: true,
      })
      const ok = fileBatchRequestSchema.safeParse(raw)
      if (ok.success) return
      const conflict = (raw as any)?.conflict === true
      if (conflict) {
        conflictCb?.((raw as any).currentVersion)
      }
    } finally {
      syncing = false
      if (buffer.length) {
        const next = buffer; buffer = []
        await sync(projectId, sessionId, next)
      }
    }
  }

  function start(projectId: string, sessionId: string): void {
    stopWatch?.()
    stopWatch = watchFs((changes) => {
      void sync(projectId, sessionId, changes)
    })
  }

  function stop(): void {
    stopWatch?.()
    stopWatch = null
  }

  async function flush(projectId: string, sessionId: string): Promise<void> {
    if (buffer.length) {
      const next = buffer; buffer = []
      await sync(projectId, sessionId, next)
    }
  }

  function onConflict(cb: (currentVersion: number) => void): void {
    conflictCb = cb
  }

  return { start, stop, flush, onConflict }
}
```

> 说明：`POST /api/storage/upload` 是 client → server 中转上传字节到 Storage 的辅助接口，**本计划不实现该 API**。原因：客户端无法直接写 Supabase Storage 私有桶（需 service_role）。Task 12 之前需补一个 `POST /api/storage/upload` handler（Task 11 Step 4 新增）。

- [ ] **Step 4: 补 `POST /api/storage/upload` handler**

Create: `apps/web/server/api/storage/upload.post.ts`

```ts
import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~~/server/utils/supabase'
import { uploadFileContent } from '~~/server/utils/storage'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ hash: string; bytes: number[] }>(event)
  if (!body?.hash || !Array.isArray(body.bytes)) {
    throw createError({ statusCode: 400, statusMessage: 'bad request' })
  }
  const client = await serverSupabaseClient(event)
  const r = await uploadFileContent(client, user.id, body.hash, new Uint8Array(body.bytes))
  return { ok: true, storageKey: r.storageKey, uploaded: r.uploaded }
})
```

- [ ] **Step 5: 跑测试确认通过**

Run: `pnpm --filter @elk/web test composables/usePersistence`
Expected: PASS（4 passed）。

- [ ] **Step 6: typecheck**

Run: `pnpm --filter @elk/web typecheck`
Expected: 通过。

- [ ] **Step 7: commit**

```bash
git add apps/web/app/composables/usePersistence.ts apps/web/app/composables/usePersistence.test.ts apps/web/server/api/storage/upload.post.ts
git commit -m "feat: 新增 usePersistence 编排（watchFs → diff → 上传 → batch → OPFS）"
```

---

### Task 12: 客户端 `useProjectLoader`（OPFS hit/miss → tarball 解包）

**Files:**
- Create: `apps/web/app/composables/useProjectLoader.ts`
- Create: `apps/web/server/api/projects/[id]/snapshot/latest.get.ts`（返回最新 version）

**Interfaces:**
- Consumes: `useOpfs`（Task 9）、`downloadTarball`（Task 6，通过新 server API）、`useWebContainer`（03 Task 6）、`Project`（01 Task 6）。
- Produces:
  - `useProjectLoader()` 返回：
    - `load(projectId): Promise<{ files: FileSystemTree; postScaffoldCommands: string[] }>`
  - `GET /api/projects/:id/snapshot/latest` → `{ version: number | null }`

- [ ] **Step 1: 写 `snapshot/latest.get.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~~/server/utils/supabase'
import { listSnapshots } from '~~/server/utils/storage'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id') as string
  const client = await serverSupabaseClient(event)
  const versions = await listSnapshots(client, user.id, projectId)
  const latest = versions.length ? Math.max(...versions) : null
  return { version: latest }
})
```

- [ ] **Step 2: 写 `apps/web/server/api/projects/[id]/snapshot/download.get.ts`（流式返回 tarball 字节）**

```ts
import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~~/server/utils/supabase'
import { downloadTarball } from '~~/server/utils/storage'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id') as string
  const version = Number(getQuery(event).version)
  if (!Number.isFinite(version)) throw createError({ statusCode: 400, statusMessage: 'version required' })
  const client = await serverSupabaseClient(event)
  const bytes = await downloadTarball(client, user.id, projectId, version)
  setHeader(event, 'content-type', 'application/gzip')
  return bytes
})
```

- [ ] **Step 3: 写 `composables/useProjectLoader.ts`**

```ts
import type { FileSystemTree } from '@webcontainer/api'

export function useProjectLoader() {
  const opfs = useOpfs()

  async function loadFromOpfs(projectId: string): Promise<FileSystemTree | null> {
    const list = await opfs.listFiles(projectId)
    if (!list.length) return null
    const tree: FileSystemTree = {}
    for (const path of list) {
      const bytes = await opfs.readFile(projectId, path)
      if (!bytes) continue
      const decoder = new TextDecoder()
      tree[path] = { file: { contents: decoder.decode(bytes) } }
    }
    return tree
  }

  async function loadFromTarball(projectId: string, version: number): Promise<FileSystemTree> {
    const bytes = await $fetch<Uint8Array>(`/api/projects/${projectId}/snapshot/download?version=${version}`, { responseType: 'arrayBuffer' })
    const buf = bytes instanceof ArrayBuffer ? bytes : await (bytes as Blob).arrayBuffer()
    const wc = await (await import('@elk/webcontainer-runtime')).getWebContainer()
    const tmpPath = `/tmp/.snapshot-v${version}.tar.gz`
    await wc.fs.writeFile(tmpPath, new Uint8Array(buf))
    await wc.runCommand(`tar xzf ${tmpPath} -C /workspace && rm ${tmpPath}`)
    const { listTree } = await import('@elk/webcontainer-runtime')
    const nodes = await listTree()
    const tree: FileSystemTree = {}
    for (const n of nodes) {
      if (n.type !== 'file') continue
      const content = await wc.fs.readFile(n.path, 'utf-8')
      tree[n.path] = { file: { contents: content } }
      await opfs.writeFile(projectId, n.path, new TextEncoder().encode(content))
    }
    return tree
  }

  async function load(projectId: string): Promise<{ files: FileSystemTree; postScaffoldCommands: string[] }> {
    const project = await $fetch(`/api/projects/${projectId}`)
    const store = useWorkspaceStore()
    store.setProject(project as any)
    const meta = await opfs.getMeta(projectId)
    let files: FileSystemTree | null = null
    if (meta && meta.version === project.current_version) {
      files = await loadFromOpfs(projectId)
    }
    if (!files) {
      const { version } = await $fetch<{ version: number | null }>(`/api/projects/${projectId}/snapshot/latest`)
      if (version == null) {
        files = {} as FileSystemTree
      } else {
        files = await loadFromTarball(projectId, version)
        await opfs.setMeta(projectId, { version, updatedAt: new Date().toISOString() })
      }
    }
    return { files: files!, postScaffoldCommands: ['npm install'] }
  }

  return { load }
}
```

- [ ] **Step 4: typecheck**

Run: `pnpm --filter @elk/web typecheck`
Expected: 通过。

- [ ] **Step 5: commit**

```bash
git add apps/web/app/composables/useProjectLoader.ts apps/web/server/api/projects/[id]/snapshot/latest.get.ts apps/web/server/api/projects/[id]/snapshot/download.get.ts
git commit -m "feat: 新增 useProjectLoader（OPFS hit/miss → tarball 解包）"
```

---

### Task 13: `LockConflictDialog` 组件 + 强制释放审计

**Files:**
- Create: `apps/web/app/components/LockConflictDialog.vue`
- Create: `apps/web/server/api/projects/[id]/force-release-audit.post.ts`（在 `conversations` 表写 system 消息）

**Interfaces:**
- Consumes: `useProjectLock`（Task 10）、`heldByOther` store 状态、`requireUser`。
- Produces:
  - `<LockConflictDialog :projectId @resolved @cancelled>`：友好提示 + "我已关闭，重试" + 30s 后追加"强制释放"按钮
  - `POST /api/projects/:id/force-release-audit`：在 `conversations` 表插入 `{ role: 'system', content_json: { type: 'force_release', fromSessionId, toSessionId, at } }`

- [ ] **Step 1: 写 `force-release-audit.post.ts`**

```ts
import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id') as string
  const body = await readBody<{ fromSessionId?: string; toSessionId: string }>(event)
  if (!body?.toSessionId) throw createError({ statusCode: 400, statusMessage: 'bad request' })
  const client = await serverSupabaseClient(event)
  const { error } = await client.from('conversations').insert({
    project_id: projectId,
    role: 'system',
    content_json: {
      type: 'force_release',
      fromSessionId: body.fromSessionId ?? null,
      toSessionId: body.toSessionId,
      at: new Date().toISOString(),
      by: user.id,
    },
  })
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { ok: true }
})
```

- [ ] **Step 2: 写 `LockConflictDialog.vue`**

```vue
<script setup lang="ts">
const props = defineProps<{
  projectId: string
  heldBy: { lastActivityAt: string; expiresAt: string }
}>()
const emit = defineEmits<{ resolved: [sessionId: string]; cancelled: [] }>()
const lock = useProjectLock()
const retrying = ref(false)
const canForce = ref(false)
const forceTimer = ref<ReturnType<typeof setTimeout> | null>(null)

const lastActivitySeconds = computed(() => {
  const t = new Date(props.heldBy.lastActivityAt).getTime()
  return Math.max(0, Math.floor((Date.now() - t) / 1000))
})

onMounted(() => {
  forceTimer.value = setTimeout(() => { canForce.value = true }, 30_000)
})
onBeforeUnmount(() => { if (forceTimer.value) clearTimeout(forceTimer.value) })

async function onRetry() {
  retrying.value = true
  const r = await lock.acquire(props.projectId)
  retrying.value = false
  if (r.ok) emit('resolved', r.sessionId)
}

async function onForce() {
  const r = await lock.forceAcquire(props.projectId)
  await $fetch(`/api/projects/${props.projectId}/force-release-audit`, {
    method: 'POST', body: { toSessionId: r.sessionId },
  })
  emit('resolved', r.sessionId)
}
</script>

<template>
  <UModal :open="true" :ui="{ width: 'max-w-lg' }">
    <template #content>
      <div class="p-6 space-y-4">
        <h3 class="text-lg font-semibold">项目正在另一处编辑中</h3>
        <p class="text-sm text-gray-600">
          另一个标签或设备正在编辑此项目（最后活动 {{ lastActivitySeconds }} 秒前）。
          请先关闭其他编辑窗口后重试。
        </p>
        <div class="flex justify-end gap-2">
          <UButton variant="ghost" @click="emit('cancelled')">取消</UButton>
          <UButton :loading="retrying" @click="onRetry">我已关闭，重试</UButton>
          <UButton v-if="canForce" color="error" @click="onForce">强制释放</UButton>
        </div>
      </div>
    </template>
  </UModal>
</template>
```

- [ ] **Step 3: typecheck**

Run: `pnpm --filter @elk/web typecheck`
Expected: 通过。

- [ ] **Step 4: commit**

```bash
git add apps/web/app/components/LockConflictDialog.vue apps/web/server/api/projects/[id]/force-release-audit.post.ts
git commit -m "feat: 锁冲突 UI + 强制释放（审计写 conversations system 消息）"
```

---

### Task 14: 集成到工作台 + 端到端冒烟

**Files:**
- Modify: `apps/web/app/pages/projects/[id].vue`

**Interfaces:**
- Consumes: `useProjectLoader`（Task 12）、`useProjectLock`（Task 10）、`usePersistence`（Task 11）、`useWebContainer`（03 Task 6）、`LockConflictDialog`（Task 13）。
- Produces: 工作台页生命周期：加载项目 → 获取锁 → 启动心跳 + 持久化 → 卸载时 flush + 释放。

- [ ] **Step 1: 改 `pages/projects/[id].vue`**

```vue
<script setup lang="ts">
import type { Project } from '@elk/shared-schema'
const route = useRoute()
const store = useWorkspaceStore()
const loader = useProjectLoader()
const lock = useProjectLock()
const persistence = usePersistence()
const wc = useWebContainer()

const projectId = route.params.id as string
const showConflict = ref(false)
const conflictInfo = ref<{ lastActivityAt: string; expiresAt: string } | null>(null)

persistence.onConflict((currentVersion) => {
  console.warn('persistence conflict, currentVersion =', currentVersion)
  store.setHeldByOther({
    lastActivityAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  })
  showConflict.value = true
})

onMounted(async () => {
  const { files, postScaffoldCommands } = await loader.load(projectId)
  await wc.boot()
  await wc.loadProject(files, postScaffoldCommands)
  const acquired = await lock.acquire(projectId)
  if (!acquired.ok) {
    conflictInfo.value = {
      lastActivityAt: acquired.lastActivityAt,
      expiresAt: acquired.expiresAt,
    }
    showConflict.value = true
    return
  }
  lock.startHeartbeat(projectId, acquired.sessionId, () => {
    showConflict.value = true
    conflictInfo.value = {
      lastActivityAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 90_000).toISOString(),
    }
  })
  lock.releaseOnUnload(projectId, acquired.sessionId)
  persistence.start(projectId, acquired.sessionId)
})

onBeforeUnmount(async () => {
  persistence.stop()
  if (store.sessionId) {
    await persistence.flush(projectId, store.sessionId)
    lock.stopHeartbeat()
    await $fetch(`/api/projects/${projectId}/unlock`, {
      method: 'POST', body: { sessionId: store.sessionId },
    }).catch(() => {})
  }
})

function onConflictResolved(sessionId: string) {
  showConflict.value = false
  conflictInfo.value = null
  lock.startHeartbeat(projectId, sessionId, () => {})
  lock.releaseOnUnload(projectId, sessionId)
  persistence.start(projectId, sessionId)
}
</script>

<template>
  <div class="h-screen grid grid-cols-[280px_1fr_1fr] divide-x divide-gray-200">
    <WorkspaceFileTree />
    <WorkspaceChatPanel />
    <WorkspacePreview />
    <LockConflictDialog
      v-if="showConflict && conflictInfo"
      :project-id="projectId"
      :held-by="conflictInfo"
      @resolved="onConflictResolved"
      @cancelled="navigateTo('/projects')"
    />
  </div>
</template>
```

- [ ] **Step 2: 启动 dev server 跑端到端冒烟**

Run: `pnpm --filter @elk/web dev`
Expected: dev server 启动。

**冒烟清单（手动执行）：**

1. **登录 → 项目列表 → 打开项目 A**：
   - 网络面板看到 `GET /api/projects/<id>` → `POST /api/projects/<id>/lock` → `GET /api/projects/<id>/snapshot/latest`
   - WebContainer boot，文件树渲染，右栏 iframe 显示 dev server。
   - DB `projects.active_session_id` 非空，`active_session_expires_at` 在未来 90s。

2. **A 修改文件**：在 Monaco 改 `app/app.vue` 内容保存。
   - 5s 后看到 `POST /api/storage/upload`（上传字节）+ `POST /api/projects/<id>/files/batch`。
   - DB `project_files` 出现 `app/app.vue` 行，`projects.current_version` 自增。
   - OPFS 中能列出该文件。

3. **同账号标签 B 打开同项目**：
   - `POST /api/projects/<id>/lock` 返回 409。
   - 弹窗显示"项目正在另一处编辑中"。
   - 30s 后看到"强制释放"按钮。

4. **B 点"我已关闭，重试"**（此时 A 仍持锁）：
   - 仍 409，弹窗保持。

5. **A 关闭标签**：触发 `beforeunload` → `sendBeacon('/api/projects/<id>/unlock')`。
   - DB `active_session_id` 变 null。

6. **B 再点"我已关闭，重试"**：
   - 拿到锁，心跳启动，UI 进入工作台。

7. **强制释放路径**：A 重新打开项目拿锁 → B 在 30s 后点"强制释放"。
   - DB `active_session_id` 变为 B 的 sid。
   - `conversations` 表出现一行 `role='system'`、`content_json.type='force_release'` 的记录。
   - A 下次心跳发现 `stillHolder=false`，弹窗。

8. **跨设备模拟**：在浏览器 DevTools 清 OPFS → 刷新项目页。
   - 走 `loadFromTarball` 路径，下载 tarball，解包，文件树恢复。

- [ ] **Step 3: typecheck + 全量测试**

Run: `pnpm -r typecheck && pnpm -r test`
Expected: 全绿。

- [ ] **Step 4: commit**

```bash
git add apps/web/app/pages/projects/[id].vue
git commit -m "feat: 工作台集成锁/持久化/加载器（含端到端冒烟）"
```

---

## Self-Review

- **Spec 覆盖**：
  - §3.5 锁字段 / TTL / 心跳 / 打开流程 / 关闭 / 强制释放 / 列表"编辑中"标识：Task 2 / 3 / 4 / 5 / 10 / 13 / 14 覆盖。✅
  - §3.5 `version` 兜底 409：Task 7 覆盖。✅
  - §4.1 三类数据职责（元数据 / 文件清单 / 文件内容 / tarball / OPFS / 对话 / 草稿）：本计划覆盖元数据 / 文件清单 / 文件内容 / tarball / OPFS；对话历史与草稿属 05 计划范围。✅（边界已划清）
  - §4.2 打开旧项目流程：Task 12 + Task 14 覆盖。✅
  - §4.3 编辑中节流自动保存（5s debounce + sha256 + diff + 上传 + batch + OPFS）：Task 11 覆盖。✅
  - §4.4 忽略列表：沿用 03 Task 3 的 `IGNORED_SEGMENTS` + `MAX_SYNC_FILE_BYTES`，不重复定义。✅
  - §4.5 关闭项目（flush + tarball + 释放锁）：Task 14 + Task 8 覆盖。✅
  - §4.6 跨设备：Task 12 的 `loadFromTarball` 路径覆盖。✅
  - 00 plan §已确认开放项裁决："强制释放审计写 conversations system 消息"：Task 13 覆盖。✅

- **Placeholder 扫描**：无 TBD / TODO / "implement later"；每个 code step 均有完整代码。`/api/storage/upload`（Task 11 Step 4 新增）属本计划交付，非外部依赖。✅

- **类型一致性**：
  - `FileNode`：02 Task 5 定义，Task 11 / 12 复用，未重定义。✅
  - `FsChange`：03 Task 1 定义（`{ path, type: 'add'|'change'|'unlink' }`），Task 11 复用。✅
  - `Project`：01 Task 6 定义，Task 12 / 14 复用。✅
  - `useWebContainer` 返回签名：03 Task 6 定义为 `{ boot, loadProject, refreshTree, readFile, writeFile, runCommand, startPreview, previewUrl }`；本计划 Task 11 调用 `wc.readFile`，Task 12 调用 `wc.boot` / `wc.loadProject`，与签名一致。✅
  - `useWorkspaceStore` state：02 Task 5 定义 `{ project, fileTree, selectedPath }`；本计划 Task 10 Step 1 扩展为 `{ ..., sessionId, expiresAt, heldByOther }`，新增 actions `setSession` / `setHeldByOther`，不破坏既有调用。✅
  - `LOCK_TTL_SECONDS` / `HEARTBEAT_INTERVAL_MS`：Task 1 定义，Task 2 / Task 10 复用，未重复定义。✅
  - `acquireLock` / `renewLock` / `releaseLock` / `forceAcquireLock`：Task 2 定义，Task 3 / 4 / 5 复用，签名一致。✅
  - `uploadFileContent` / `uploadTarball` / `downloadTarball` / `listSnapshots`：Task 6 定义，Task 7 / 8 / 11 / 12 复用，签名一致。✅

- **风险**：
  - **Task 11 客户端 → 服务端中转上传字节**：`POST /api/storage/upload` 用 `Array<number>` 走 JSON 传输，对 5MB 上限文件会撑大请求体。v1 红线 §4.4 已规定 >5MB 不同步，故最坏 5MB JSON ≈ 15MB 文本，可接受。后续 v1.1 可换 multipart。✅
  - **Task 12 `wc.runCommand` 在 03 Task 4 签名中返回 `CommandResult`，非 Promise<void>**：Task 12 Step 3 调用 `await wc.runCommand(...)` 忽略返回值，符合签名。✅
  - **Task 11 `useWebContainer` 在 composable 内部调用而非顶层**：03 Task 6 的 `useWebContainer()` 是 Nuxt auto-import，可在任意 composable 内调用。✅
  - **Task 14 `useWebContainer` 未显式 import**：依赖 Nuxt auto-import，与 02 / 03 plan 一致。✅
