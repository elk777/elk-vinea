import { serverSupabaseClient } from '#supabase/server'
import { projectSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface ProjectSelectFilters {
  eq(column: 'id' | 'owner_id', value: string): ProjectSelectFilters
  single(): Promise<{
    data: unknown
    error: SupabaseError | null
  }>
}

interface ProjectTableQuery {
  select(columns: '*'): ProjectSelectFilters
  update(payload: { last_opened_at: string }): {
    eq(column: 'id', value: string): Promise<{
      error: SupabaseError | null
    }>
  }
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 404, statusMessage: '项目不存在' })

  const client = await serverSupabaseClient(event)
  const projectsTable = client.from('projects') as unknown as ProjectTableQuery
  const { data, error } = await projectsTable
    .select('*')
    .eq('id', id)
    .eq('owner_id', user.id)
    .single()

  if (error || !data) {
    throw createError({ statusCode: 404, statusMessage: '项目不存在' })
  }

  const { error: updateError } = await projectsTable
    .update({ last_opened_at: new Date().toISOString() })
    .eq('id', id)

  if (updateError) {
    throw createError({ statusCode: 500, statusMessage: updateError.message })
  }

  return projectSchema.parse(data)
})
