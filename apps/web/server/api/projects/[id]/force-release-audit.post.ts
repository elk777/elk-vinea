import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface ConversationInsertPayload {
  project_id: string
  role: 'system'
  content_json: {
    type: 'force_release'
    fromSessionId: string | null
    toSessionId: string
    at: string
    by: string
  }
}

interface ConversationsTable {
  insert(payload: ConversationInsertPayload): Promise<{ error: SupabaseError | null }>
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const body = await readBody<{ fromSessionId?: string | null; toSessionId?: string }>(event)
  if (!body?.toSessionId) throw createError({ statusCode: 400, statusMessage: 'bad request' })

  const client = await serverSupabaseClient(event)
  const conversationsTable = client.from('conversations') as unknown as ConversationsTable
  const { error } = await conversationsTable.insert({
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
