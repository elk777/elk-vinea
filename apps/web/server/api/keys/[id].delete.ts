import { serverSupabaseClient } from '#supabase/server'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface ModelConfigDeleteFilters {
  eq(column: 'id' | 'user_id', value: string): ModelConfigDeleteFilters
  then<TResult1 = { error: SupabaseError | null }, TResult2 = never>(
    onfulfilled?: ((value: { error: SupabaseError | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2>
}

interface ModelConfigDeleteTable {
  delete(): ModelConfigDeleteFilters
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const id = getRouterParam(event, 'id')
  if (!id) throw createError({ statusCode: 400, statusMessage: 'id required' })

  const client = await serverSupabaseClient(event)
  const table = client.from('user_model_configs') as unknown as ModelConfigDeleteTable
  const { error } = await table.delete().eq('id', id).eq('user_id', user.id)
  if (error) throw createError({ statusCode: 500, statusMessage: error.message })

  return { ok: true }
})
