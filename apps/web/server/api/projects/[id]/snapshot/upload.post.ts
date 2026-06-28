import { serverSupabaseClient } from '#supabase/server'
import { snapshotResponseSchema } from '@elk/shared-schema'
import { uploadTarball } from '~~/server/utils/storage'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface ProjectRow {
  id: string
}

interface ProjectSelectBuilder {
  eq(column: 'id' | 'owner_id', value: string): ProjectSelectBuilder
  single(): Promise<{ data: ProjectRow | null; error: SupabaseError | null }>
}

interface ProjectTable {
  select(columns: 'id'): ProjectSelectBuilder
}

interface SnapshotUploadBody {
  version?: number
  bytes?: unknown
}

function isValidByteArray(value: unknown): value is number[] {
  return Array.isArray(value)
    && value.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const body = await readBody<SnapshotUploadBody>(event).catch((): SnapshotUploadBody => ({}))
  const version = body.version
  if (
    typeof version !== 'number'
    || !Number.isInteger(version)
    || version < 0
    || !isValidByteArray(body.bytes)
  ) {
    throw createError({ statusCode: 400, statusMessage: 'bad request' })
  }

  const client = await serverSupabaseClient(event)
  const projectsTable = client.from('projects') as unknown as ProjectTable
  const { data: project, error: projectError } = await projectsTable
    .select('id')
    .eq('id', projectId)
    .eq('owner_id', user.id)
    .single()

  if (projectError || !project) throw createError({ statusCode: 404, statusMessage: '项目不存在' })

  const result = await uploadTarball(
    client,
    user.id,
    projectId,
    version,
    new Uint8Array(body.bytes),
  )
  return snapshotResponseSchema.parse({ ok: true, version, storageKey: result.storageKey })
})
