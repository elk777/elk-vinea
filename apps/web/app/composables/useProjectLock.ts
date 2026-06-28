import {
  heartbeatResponseSchema,
  HEARTBEAT_INTERVAL_MS,
  lockAcquiredSchema,
  lockHeldByOtherSchema,
} from '@elk/shared-schema'

let heartbeatTimer: ReturnType<typeof setInterval> | null = null
let unloadHandler: (() => void) | null = null

type AcquireResult =
  | { ok: true; sessionId: string }
  | { ok: false; heldByOther: true; lastActivityAt: string; expiresAt: string }

export function useProjectLock(): {
  acquire: (projectId: string) => Promise<AcquireResult>
  forceAcquire: (projectId: string) => Promise<{ ok: true; sessionId: string }>
  startHeartbeat: (projectId: string, sessionId: string, onLost: () => void) => void
  stopHeartbeat: () => void
  releaseOnUnload: (projectId: string, sessionId: string) => void
} {
  const store = useWorkspaceStore()

  async function acquire(projectId: string): Promise<AcquireResult> {
    const raw = await $fetch(`/api/projects/${projectId}/lock`, {
      method: 'POST',
      body: {},
      ignoreResponseError: true,
    })

    const acquired = lockAcquiredSchema.safeParse(raw)
    if (acquired.success) {
      store.setHeldByOther(null)
      store.setSession({
        sessionId: acquired.data.sessionId,
        expiresAt: acquired.data.expiresAt,
      })
      return { ok: true, sessionId: acquired.data.sessionId }
    }

    const held = lockHeldByOtherSchema.safeParse(raw)
    if (held.success) {
      store.setHeldByOther({
        lastActivityAt: held.data.lastActivityAt,
        expiresAt: held.data.expiresAt,
      })
      return {
        ok: false,
        heldByOther: true,
        lastActivityAt: held.data.lastActivityAt,
        expiresAt: held.data.expiresAt,
      }
    }

    throw new Error('lock response invalid')
  }

  async function forceAcquire(projectId: string): Promise<{ ok: true; sessionId: string }> {
    const raw = await $fetch(`/api/projects/${projectId}/lock`, {
      method: 'POST',
      body: { force: true },
    })
    const acquired = lockAcquiredSchema.parse(raw)
    store.setHeldByOther(null)
    store.setSession({ sessionId: acquired.sessionId, expiresAt: acquired.expiresAt })
    return { ok: true, sessionId: acquired.sessionId }
  }

  function stopHeartbeat(): void {
    if (!heartbeatTimer) return
    clearInterval(heartbeatTimer)
    heartbeatTimer = null
  }

  function startHeartbeat(projectId: string, sessionId: string, onLost: () => void): void {
    stopHeartbeat()
    heartbeatTimer = setInterval(() => {
      void (async () => {
        try {
          const raw = await $fetch(`/api/projects/${projectId}/heartbeat`, {
            method: 'PUT',
            body: { sessionId },
          })
          const result = heartbeatResponseSchema.parse(raw)
          if (!result.stillHolder) {
            stopHeartbeat()
            store.setSession(null)
            onLost()
            return
          }
          if (result.expiresAt) store.setSession({ sessionId, expiresAt: result.expiresAt })
        } catch {
          stopHeartbeat()
          store.setSession(null)
          onLost()
        }
      })()
    }, HEARTBEAT_INTERVAL_MS)
  }

  function releaseOnUnload(projectId: string, sessionId: string): void {
    if (unloadHandler) {
      window.removeEventListener('beforeunload', unloadHandler)
    }
    unloadHandler = () => {
      const blob = new Blob([JSON.stringify({ sessionId })], { type: 'text/plain' })
      navigator.sendBeacon(`/api/projects/${projectId}/unlock`, blob)
    }
    window.addEventListener('beforeunload', unloadHandler, { once: true })
  }

  return {
    acquire,
    forceAcquire,
    startHeartbeat,
    stopHeartbeat,
    releaseOnUnload,
  }
}
