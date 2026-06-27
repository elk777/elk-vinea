import { serverSupabaseClient } from '#supabase/server'
import { heartbeatRequestSchema, heartbeatResponseSchema } from '@elk/shared-schema'
import { renewLock } from '~~/server/utils/lock'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const body = await readBody(event).catch(() => ({}))
  const parsed = heartbeatRequestSchema.safeParse(body ?? {})
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })

  const client = await serverSupabaseClient(event)
  const result = await renewLock(client, projectId, user.id, parsed.data.sessionId)
  if (result.stillHolder) {
    return heartbeatResponseSchema.parse({
      ok: true,
      stillHolder: true,
      expiresAt: result.expiresAt,
    })
  }

  return heartbeatResponseSchema.parse({ ok: true, stillHolder: false, expiresAt: null })
})
