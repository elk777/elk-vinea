import { serverSupabaseClient } from '#supabase/server'
import { unlockRequestSchema } from '@elk/shared-schema'
import { releaseLock } from '~~/server/utils/lock'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const raw = await readRawBody(event)
  let body: unknown = {}
  if (raw) {
    try {
      body = JSON.parse(raw)
    } catch {
      body = {}
    }
  }

  const parsed = unlockRequestSchema.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })

  const client = await serverSupabaseClient(event)
  await releaseLock(client, projectId, user.id, parsed.data.sessionId)
  return { ok: true }
})
