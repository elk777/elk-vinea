import { serverSupabaseClient } from '#supabase/server'
import { createModelConfigRequestSchema, modelConfigPublicSchema } from '@elk/shared-schema'
import type { ModelConfigPublic } from '@elk/shared-schema'
import type { ProviderConfig } from '@elk/agent-core'
import { encryptSecret, maskKey } from '~~/server/utils/crypto'
import { testModelConfig } from '~~/server/utils/model-test'
import { requireUser } from '~~/server/utils/supabase'
import { assertSafeBaseUrl } from '~~/server/utils/ssrf'

interface SupabaseError {
  message: string
}

interface ModelConfigInsertPayload {
  user_id: string
  provider: ModelConfigPublic['provider']
  display_name: string | null
  base_url: string | null
  default_model: string
  api_key_ciphertext: string
  is_default: boolean
}

interface ModelConfigInsertRow {
  id: string
  provider: ModelConfigPublic['provider']
  display_name: string | null
  base_url: string | null
  default_model: string | null
  is_default: boolean
}

interface ModelConfigInsertBuilder {
  select(columns: 'id,provider,display_name,base_url,default_model,is_default'): {
    single(): Promise<{ data: ModelConfigInsertRow | null; error: SupabaseError | null }>
  }
}

interface ModelConfigTable {
  update(payload: { is_default: false }): {
    eq(column: 'user_id', value: string): Promise<{ error: SupabaseError | null }>
  }
  insert(payload: ModelConfigInsertPayload): ModelConfigInsertBuilder
}

function buildProbeConfig(input: {
  provider: ModelConfigPublic['provider']
  apiKey: string
  model: string
  baseUrl?: string
}): ProviderConfig {
  if (input.provider === 'openai-compatible') {
    return {
      kind: 'openai-compatible',
      apiKey: input.apiKey,
      baseUrl: input.baseUrl!,
      model: input.model,
    }
  }
  return { kind: input.provider, apiKey: input.apiKey, model: input.model }
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readValidatedBody(event, (value) =>
    createModelConfigRequestSchema.parse(value))

  const baseUrl = body.provider === 'openai-compatible' ? body.base_url : undefined
  if (baseUrl) assertSafeBaseUrl(baseUrl)

  const probe = buildProbeConfig({
    provider: body.provider,
    apiKey: body.api_key,
    model: body.default_model,
    baseUrl,
  })
  const probeResult = await testModelConfig(probe)
  if (!probeResult.ok) {
    throw createError({
      statusCode: 400,
      statusMessage: `key 验证失败：${probeResult.error}`,
    })
  }

  const masterKey = useRuntimeConfig().masterEncryptionKey
  if (!masterKey) {
    throw createError({ statusCode: 500, statusMessage: 'MASTER_ENCRYPTION_KEY 未配置' })
  }

  const client = await serverSupabaseClient(event)
  const configsTable = client.from('user_model_configs') as unknown as ModelConfigTable
  if (body.is_default) {
    const { error } = await configsTable.update({ is_default: false }).eq('user_id', user.id)
    if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  }

  const { data, error } = await configsTable.insert({
    user_id: user.id,
    provider: body.provider,
    display_name: body.display_name ?? null,
    base_url: baseUrl ?? null,
    default_model: body.default_model,
    api_key_ciphertext: encryptSecret(body.api_key, masterKey),
    is_default: body.is_default ?? false,
  }).select('id,provider,display_name,base_url,default_model,is_default').single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) throw createError({ statusCode: 500, statusMessage: '模型配置创建失败' })

  return modelConfigPublicSchema.parse({
    ...data,
    api_key_masked: maskKey(body.api_key),
  })
})
