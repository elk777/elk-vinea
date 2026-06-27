import { serverSupabaseClient } from '#supabase/server'
import { downloadTarball } from '~~/server/utils/storage'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const version = Number(getQuery(event).version)
  if (!Number.isFinite(version)) {
    throw createError({ statusCode: 400, statusMessage: 'version required' })
  }

  const client = await serverSupabaseClient(event)
  const bytes = await downloadTarball(client, user.id, projectId, version)
  setHeader(event, 'content-type', 'application/gzip')
  return bytes
})
