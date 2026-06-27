import { serverSupabaseClient } from '#supabase/server'
import { draftUpsertSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface ProjectSelectFilters {
  eq(column: 'id' | 'owner_id', value: string): ProjectSelectFilters
  single(): Promise<{ data: { id: string } | null; error: SupabaseError | null }>
}

interface DraftUpsertPayload {
  project_id: string
  draft_text: string
  updated_at: string
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const parsed = draftUpsertSchema.safeParse(await readBody(event).catch(() => ({})))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'bad request' })

  const client = await serverSupabaseClient(event)
  const projectsTable = client.from('projects') as unknown as {
    select(columns: 'id'): ProjectSelectFilters
  }
  const draftsTable = client.from('conversation_drafts') as unknown as {
    upsert(
      payload: DraftUpsertPayload,
      options: { onConflict: 'project_id' },
    ): Promise<{ error: SupabaseError | null }>
  }

  const { data: project } = await projectsTable
    .select('id')
    .eq('id', projectId)
    .eq('owner_id', user.id)
    .single()
  if (!project) throw createError({ statusCode: 404, statusMessage: '项目不存在' })

  const { error } = await draftsTable.upsert({
    project_id: projectId,
    draft_text: parsed.data.draftText,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'project_id' })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  return { ok: true }
})
