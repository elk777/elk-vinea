import { serverSupabaseClient } from '#supabase/server'
import { modelConfigPublicSchema, type ModelConfigPublic } from '@elk/shared-schema'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface ModelConfigListRow {
  id: string
  provider: ModelConfigPublic['provider']
  display_name: string | null
  base_url: string | null
  default_model: string | null
  is_default: boolean
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const client = await serverSupabaseClient(event)
  const { data, error } = await client
    .from('user_model_configs')
    .select('id,provider,display_name,base_url,default_model,is_default')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true }) as {
      data: ModelConfigListRow[] | null
      error: SupabaseError | null
    }

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  const configs = (data ?? []).map((config) => modelConfigPublicSchema.parse({
    ...config,
    api_key_masked: 'sk-***...****',
  }))
  return { configs }
})
