import { serverSupabaseClient } from '#supabase/server'
import {
  fileBatchConflictSchema,
  fileBatchOkSchema,
  fileBatchRequestSchema,
} from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface ProjectVersionRow {
  current_version: number
}

interface ProjectSelectFilters {
  eq(column: 'id' | 'owner_id', value: string): ProjectSelectFilters
  single(): Promise<{ data: ProjectVersionRow | null; error: SupabaseError | null }>
}

interface ProjectUpdateFilters {
  eq(column: 'id' | 'owner_id', value: string): ProjectUpdateFilters
  eq(column: 'current_version', value: number): ProjectUpdateFilters
  select(columns: 'current_version'): {
    single(): Promise<{ data: ProjectVersionRow | null; error: SupabaseError | null }>
  }
}

interface ProjectTable {
  select(columns: 'current_version'): ProjectSelectFilters
  update(payload: { current_version: number }): ProjectUpdateFilters
}

interface ProjectFileUpsertPayload {
  project_id: string
  path: string
  content_hash: string
  size: number
  storage_key: string
  updated_at: string
}

interface ProjectFileDeleteFilters {
  eq(column: 'project_id', value: string): {
    in(column: 'path', values: string[]): Promise<{ error: SupabaseError | null }>
  }
}

interface ProjectFilesTable {
  delete(): ProjectFileDeleteFilters
  upsert(
    payload: ProjectFileUpsertPayload[],
    options: { onConflict: 'project_id,path' },
  ): Promise<{ error: SupabaseError | null }>
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const body = await readBody(event).catch(() => ({}))
  const parsed = fileBatchRequestSchema.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })

  const client = await serverSupabaseClient(event)
  const projectsTable = client.from('projects') as unknown as ProjectTable
  const filesTable = client.from('project_files') as unknown as ProjectFilesTable
  const { files, expectedVersion } = parsed.data
  const { data: project, error: projectError } = await projectsTable
    .select('current_version')
    .eq('id', projectId)
    .eq('owner_id', user.id)
    .single()

  if (projectError || !project) throw createError({ statusCode: 404, statusMessage: '项目不存在' })

  if (project.current_version !== expectedVersion) {
    setResponseStatus(event, 409)
    return fileBatchConflictSchema.parse({
      ok: false,
      conflict: true,
      currentVersion: project.current_version,
    })
  }

  const toDelete = files.filter((file) => file.deleted).map((file) => file.path)
  const toUpsert = files
    .filter((file) => !file.deleted)
    .map((file) => ({
      project_id: projectId,
      path: file.path,
      content_hash: file.content_hash,
      size: file.size,
      storage_key: `${user.id}/${file.content_hash}`,
      updated_at: new Date().toISOString(),
    }))

  if (toDelete.length > 0) {
    const { error } = await filesTable
      .delete()
      .eq('project_id', projectId)
      .in('path', toDelete)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  }

  if (toUpsert.length > 0) {
    const { error } = await filesTable.upsert(toUpsert, { onConflict: 'project_id,path' })
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  }

  const nextVersion = project.current_version + 1
  const { data: updated, error: updateError } = await projectsTable
    .update({ current_version: nextVersion })
    .eq('id', projectId)
    .eq('owner_id', user.id)
    .eq('current_version', expectedVersion)
    .select('current_version')
    .single()

  if (updateError || !updated) {
    setResponseStatus(event, 409)
    return fileBatchConflictSchema.parse({
      ok: false,
      conflict: true,
      currentVersion: project.current_version,
    })
  }

  return fileBatchOkSchema.parse({ ok: true, version: updated.current_version })
})
