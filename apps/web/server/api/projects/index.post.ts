import { serverSupabaseClient } from '#supabase/server'
import { createProjectRequestSchema, techStackSchema } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

const PLATFORM_TECH_STACK = techStackSchema.parse({
  frontend: 'nuxt4',
  ui: 'nuxt-ui',
  db: 'sqlite-libsql',
  source: 'platform_default',
})

interface ProjectInsertResult {
  id: string
}

interface ProjectInsertPayload {
  owner_id: string
  name: string
  description: string | null
  template: 'nuxt4-fullstack'
  tech_stack: typeof PLATFORM_TECH_STACK
  tech_stack_source: 'platform_default'
  last_opened_at: string
}

interface ProjectInsertQuery {
  insert(payload: ProjectInsertPayload): {
    select(columns: 'id'): {
      single(): Promise<{
        data: ProjectInsertResult | null
        error: { message: string } | null
      }>
    }
  }
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readValidatedBody(event, (value) =>
    createProjectRequestSchema.parse(value))
  const client = await serverSupabaseClient(event)
  const projectsTable = client.from('projects') as unknown as ProjectInsertQuery
  const { data, error } = await projectsTable
    .insert({
      owner_id: user.id,
      name: body.name,
      description: body.description ?? null,
      template: 'nuxt4-fullstack',
      tech_stack: PLATFORM_TECH_STACK,
      tech_stack_source: 'platform_default',
      last_opened_at: new Date().toISOString(),
    })
    .select('id')
    .single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) throw createError({ statusCode: 500, statusMessage: '项目创建失败' })

  return { id: data.id }
})
