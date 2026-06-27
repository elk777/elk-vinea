import { serverSupabaseClient } from '#supabase/server'
import { uploadFileContent } from '~~/server/utils/storage'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBody<{ hash?: string; bytes?: number[] }>(event)
  if (!body?.hash || !Array.isArray(body.bytes)) {
    throw createError({ statusCode: 400, statusMessage: 'bad request' })
  }

  const client = await serverSupabaseClient(event)
  const result = await uploadFileContent(
    client,
    user.id,
    body.hash,
    new Uint8Array(body.bytes),
  )
  return { ok: true, storageKey: result.storageKey, uploaded: result.uploaded }
})
