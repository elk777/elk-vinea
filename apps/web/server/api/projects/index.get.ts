import { serverSupabaseClient } from '#supabase/server'
import { projectListResponseSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

interface ProjectListRow {
  id: string
  name: string
  description: string | null
  current_version: number
  last_opened_at: string | null
  active_session_expires_at: string | null
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('projects')
    .select('id,name,description,current_version,last_opened_at,active_session_expires_at')
    .eq('owner_id', user.id)
    .order('last_opened_at', { ascending: false, nullsFirst: false })

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  const now = Date.now()
  const rows = (data ?? []) as ProjectListRow[]
  const projects = rows.map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description,
    current_version: project.current_version,
    last_opened_at: project.last_opened_at,
    is_editing:
      !!project.active_session_expires_at
      && new Date(project.active_session_expires_at).getTime() > now,
  }))

  return projectListResponseSchema.parse({ projects })
})
