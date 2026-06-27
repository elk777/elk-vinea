import { serverSupabaseClient } from '#supabase/server'
import {
  acquireLockRequestSchema,
  lockAcquiredSchema,
  lockHeldByOtherSchema,
} from '@elk/shared-schema'
import { acquireLock, forceAcquireLock } from '~~/server/utils/lock'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const body = await readBody(event).catch(() => ({}))
  const parsed = acquireLockRequestSchema.safeParse(body ?? {})
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })

  const client = await serverSupabaseClient(event)
  const sessionId = crypto.randomUUID()

  if (parsed.data.force) {
    const result = await forceAcquireLock(client, projectId, user.id, sessionId)
    return lockAcquiredSchema.parse({ ok: true, sessionId, expiresAt: result.expiresAt })
  }

  const result = await acquireLock(client, projectId, user.id, sessionId)
  if (result.acquired) {
    return lockAcquiredSchema.parse({ ok: true, sessionId, expiresAt: result.expiresAt })
  }

  setResponseStatus(event, 409)
  return lockHeldByOtherSchema.parse({
    ok: false,
    heldByOther: true,
    lastActivityAt: result.lastActivityAt,
    expiresAt: result.expiresAt,
  })
})
