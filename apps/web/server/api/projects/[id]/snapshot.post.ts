import { serverSupabaseClient } from '#supabase/server'
import { snapshotRequestSchema, snapshotResponseSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface SnapshotInsertPayload {
  project_id: string
  version: number
  tarball_storage_key: string
  message: string
}

interface SnapshotTable {
  insert(payload: SnapshotInsertPayload): Promise<{ error: SupabaseError | null }>
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const body = await readBody(event).catch(() => ({}))
  const parsed = snapshotRequestSchema.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })

  const { version, message } = parsed.data
  const storageKey = `${user.id}/${projectId}/v${version}.tar.gz`
  const client = await serverSupabaseClient(event)
  const snapshotsTable = client.from('project_snapshots') as unknown as SnapshotTable
  const { error } = await snapshotsTable.insert({
    project_id: projectId,
    version,
    tarball_storage_key: storageKey,
    message: message ?? '切换项目自动',
  })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return snapshotResponseSchema.parse({ ok: true, version, storageKey })
})
