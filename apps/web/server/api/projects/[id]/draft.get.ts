import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface ProjectSelectFilters {
  eq(column: 'id' | 'owner_id', value: string): ProjectSelectFilters
  single(): Promise<{ data: { id: string } | null; error: SupabaseError | null }>
}

interface DraftSelectFilters {
  eq(column: 'project_id', value: string): {
    maybeSingle(): Promise<{ data: { draft_text: string | null } | null; error: SupabaseError | null }>
  }
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const projectId = getRouterParam(event, 'id')
  if (!projectId) throw createError({ statusCode: 400, statusMessage: 'project id required' })

  const client = await serverSupabaseClient(event)
  const projectsTable = client.from('projects') as unknown as {
    select(columns: 'id'): ProjectSelectFilters
  }
  const draftsTable = client.from('conversation_drafts') as unknown as {
    select(columns: 'draft_text'): DraftSelectFilters
  }

  const { data: project } = await projectsTable
    .select('id')
    .eq('id', projectId)
    .eq('owner_id', user.id)
    .single()
  if (!project) throw createError({ statusCode: 404, statusMessage: '项目不存在' })

  const { data } = await draftsTable
    .select('draft_text')
    .eq('project_id', projectId)
    .maybeSingle()

  return { draftText: data?.draft_text ?? null }
})
