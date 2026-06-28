import {
  fileBatchConflictSchema,
  fileBatchOkSchema,
} from '@elk/shared-schema'
import {
  IGNORED_SEGMENTS,
  MAX_SYNC_FILE_BYTES,
  type FsChange,
  type FsWatchHandle,
} from '@elk/webcontainer-runtime/types'
import { useOpfs } from './useOpfs'

export interface HashedChange {
  path: string
  bytes: Uint8Array
  hash: string
  size: number
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const input = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer
  const buffer = await crypto.subtle.digest('SHA-256', input)
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function computeHashes(
  changes: FsChange[],
  readFile: (path: string) => Promise<string>,
): Promise<HashedChange[]> {
  const output: HashedChange[] = []
  const seen = new Set<string>()

  for (const change of changes) {
    if (change.type === 'unlink' || seen.has(change.path)) continue
    seen.add(change.path)

    const content = await readFile(change.path)
    const bytes = new TextEncoder().encode(content)
    if (bytes.length > MAX_SYNC_FILE_BYTES) continue
    output.push({
      path: change.path,
      bytes,
      hash: await sha256(bytes),
      size: bytes.length,
    })
  }

  return output
}

export async function diffAgainstOpfs(
  hashes: HashedChange[],
  opfs: ReturnType<typeof useOpfs>,
  projectId: string,
  deletedPaths: string[] = [],
): Promise<{ toUpload: HashedChange[]; toSkip: HashedChange[]; toDelete: string[] }> {
  const toUpload: HashedChange[] = []
  const toSkip: HashedChange[] = []

  for (const hash of hashes) {
    const cached = await opfs.readFile(projectId, hash.path)
    if (cached && await sha256(cached) === hash.hash) {
      toSkip.push(hash)
    } else {
      toUpload.push(hash)
    }
  }

  return {
    toUpload,
    toSkip,
    toDelete: [...new Set(deletedPaths)],
  }
}

export function usePersistence(): {
  start: (projectId: string, sessionId: string) => void
  stop: () => void
  flush: (projectId?: string, sessionId?: string) => Promise<void>
  snapshot: (projectId?: string, sessionId?: string, message?: string) => Promise<void>
  onConflict: (callback: (currentVersion: number) => void) => void
} {
  const opfs = useOpfs()
  const pendingChanges: FsChange[] = []
  let stopWatch: FsWatchHandle | null = null
  let conflictCallback: ((currentVersion: number) => void) | null = null
  let syncing = false
  let activeProjectId: string | null = null
  let activeSessionId: string | null = null
  let flushingWatchBuffer = false

  async function sync(projectId: string, sessionId: string, changes: FsChange[]): Promise<void> {
    if (syncing) {
      pendingChanges.push(...changes)
      return
    }

    syncing = true
    try {
      const webcontainer = useWebContainer()
      const hashes = await computeHashes(changes, webcontainer.readFile)
      const deletedPaths = changes
        .filter((change) => change.type === 'unlink')
        .map((change) => change.path)
      const { toUpload, toDelete } = await diffAgainstOpfs(hashes, opfs, projectId, deletedPaths)

      for (const file of toUpload) {
        await $fetch('/api/storage/upload', {
          method: 'POST',
          body: { hash: file.hash, bytes: [...file.bytes] },
        })
        await opfs.writeFile(projectId, file.path, file.bytes)
      }

      for (const path of toDelete) {
        await opfs.deleteFile(projectId, path)
      }

      const files = [
        ...hashes.map((file) => ({
          path: file.path,
          content_hash: file.hash,
          size: file.size,
        })),
        ...toDelete.map((path) => ({
          path,
          content_hash: '',
          size: 0,
          deleted: true as const,
        })),
      ]
      if (files.length === 0) return

      const store = useWorkspaceStore()
      const expectedVersion = store.project?.current_version ?? 0
      const raw = await $fetch(`/api/projects/${projectId}/files/batch`, {
        method: 'POST',
        body: { files, expectedVersion },
        ignoreResponseError: true,
        headers: { 'x-elk-session-id': sessionId },
      })

      const ok = fileBatchOkSchema.safeParse(raw)
      if (ok.success) {
        store.setProjectVersion(ok.data.version)
        await opfs.setMeta(projectId, {
          version: ok.data.version,
          updatedAt: new Date().toISOString(),
        })
        return
      }

      const conflict = fileBatchConflictSchema.safeParse(raw)
      if (conflict.success) conflictCallback?.(conflict.data.currentVersion)
    } finally {
      syncing = false
      if (pendingChanges.length > 0 && activeProjectId && activeSessionId) {
        const next = pendingChanges.splice(0)
        await sync(activeProjectId, activeSessionId, next)
      }
    }
  }

  async function drainPending(projectId: string, sessionId: string): Promise<void> {
    if (pendingChanges.length === 0) return
    const changes = pendingChanges.splice(0)
    await sync(projectId, sessionId, changes)
  }

  function start(projectId: string, sessionId: string): void {
    stop()
    activeProjectId = projectId
    activeSessionId = sessionId

    void import('@elk/webcontainer-runtime').then(({ watchFs }) => {
      if (activeProjectId !== projectId || activeSessionId !== sessionId) return
      stopWatch = watchFs((changes) => {
        pendingChanges.push(...changes)
        if (!flushingWatchBuffer) void drainPending(projectId, sessionId)
      })
    })
  }

  function stop(): void {
    stopWatch?.()
    stopWatch = null
  }

  async function flush(projectId = activeProjectId ?? '', sessionId = activeSessionId ?? ''): Promise<void> {
    if (!projectId || !sessionId) return
    flushingWatchBuffer = true
    try {
      stopWatch?.flush()
    } finally {
      flushingWatchBuffer = false
    }
    await drainPending(projectId, sessionId)
  }

  async function snapshot(
    projectId = activeProjectId ?? '',
    sessionId = activeSessionId ?? '',
    message = '切换项目自动',
  ): Promise<void> {
    if (!projectId || !sessionId) return
    const store = useWorkspaceStore()
    const version = store.project?.current_version ?? 0
    if (version <= 0) return

    const runtime = await import('@elk/webcontainer-runtime')
    const wc = await runtime.getWebContainer()
    const tmpPath = `/tmp/elk-snapshot-v${version}.tar.gz`
    await wc.fs.mkdir('/tmp', { recursive: true }).catch(() => {})
    await wc.fs.rm(tmpPath, { force: true }).catch(() => {})

    const excludes = [...IGNORED_SEGMENTS, 'tmp']
      .map((segment) => `--exclude=${segment}`)
      .join(' ')
    const result = await runtime.runCommand(`tar czf ${tmpPath} ${excludes} -C / .`)
    if (result.exitCode !== 0) {
      throw new Error(`snapshot tar failed: ${result.stdout || result.stderr}`)
    }

    const bytes = await wc.fs.readFile(tmpPath)
    await wc.fs.rm(tmpPath, { force: true }).catch(() => {})

    await $fetch(`/api/projects/${projectId}/snapshot/upload`, {
      method: 'POST',
      headers: { 'x-elk-session-id': sessionId },
      body: { version, bytes: Array.from(bytes) },
    })
    await $fetch(`/api/projects/${projectId}/snapshot`, {
      method: 'POST',
      headers: { 'x-elk-session-id': sessionId },
      body: { version, message },
    })
  }

  function onConflict(callback: (currentVersion: number) => void): void {
    conflictCallback = callback
  }

  return { start, stop, flush, snapshot, onConflict }
}
