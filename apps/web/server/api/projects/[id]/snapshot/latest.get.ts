import { serverSupabaseClient } from '#supabase/server'
import { listSnapshots } from '~~/server/utils/storage'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const client = await serverSupabaseClient(event)
  const versions = await listSnapshots(client, user.id, projectId)
  return { version: versions.length > 0 ? Math.max(...versions) : null }
})
