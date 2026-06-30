import { serverSupabaseClient } from '#supabase/server'
import { createModelConfigRequestSchema, modelConfigPublicSchema } from '@elk/shared-schema'
import type { ModelConfigPublic } from '@elk/shared-schema'
import { encryptSecret, maskKey } from '~~/server/utils/crypto'
import { buildProviderConfig, defaultModelAuthMethod, isCompatibleProvider } from '~~/server/utils/model-provider'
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
  auth_method: ModelConfigPublic['auth_method']
  default_model: string
  api_key_ciphertext: string
  is_default: boolean
}

interface ModelConfigInsertRow {
  id: string
  provider: ModelConfigPublic['provider']
  display_name: string | null
  base_url: string | null
  auth_method: ModelConfigPublic['auth_method']
  default_model: string | null
  is_default: boolean
}

interface ModelConfigInsertBuilder {
  select(columns: 'id,provider,display_name,base_url,auth_method,default_model,is_default'): {
    single(): Promise<{ data: ModelConfigInsertRow | null; error: SupabaseError | null }>
  }
}

interface ModelConfigTable {
  update(payload: { is_default: false }): {
    eq(column: 'user_id', value: string): Promise<{ error: SupabaseError | null }>
  }
  insert(payload: ModelConfigInsertPayload): ModelConfigInsertBuilder
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readValidatedBody(event, (value) =>
    createModelConfigRequestSchema.parse(value))

  const baseUrl = isCompatibleProvider(body.provider) ? body.base_url : undefined
  const authMethod = body.auth_method ?? defaultModelAuthMethod(body.provider)
  if (baseUrl) assertSafeBaseUrl(baseUrl)

  const probe = buildProviderConfig({
    provider: body.provider,
    apiKey: body.api_key,
    model: body.default_model,
    baseUrl,
    authMethod,
  })
  const probeResult = await testModelConfig(probe)
  if (!probeResult.ok) {
    const message = `key 验证失败：${probeResult.error}`
    throw createError({
      statusCode: 400,
      statusMessage: 'Model key validation failed',
      data: { message },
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
    auth_method: authMethod,
    default_model: body.default_model,
    api_key_ciphertext: encryptSecret(body.api_key, masterKey),
    is_default: body.is_default ?? false,
  }).select('id,provider,display_name,base_url,auth_method,default_model,is_default').single()

  if (error) throw createError({ statusCode: 500, statusMessage: error.message })
  if (!data) throw createError({ statusCode: 500, statusMessage: '模型配置创建失败' })

  return modelConfigPublicSchema.parse({
    ...data,
    api_key_masked: maskKey(body.api_key),
  })
})
