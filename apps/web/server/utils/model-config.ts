import type { ProviderConfig } from '@elk/agent-core'
import type { ModelAuthMethod, Provider } from '@elk/shared-schema'
import { decryptSecret } from './crypto'
import { defaultModelAuthMethod } from './model-provider'

interface SupabaseError {
  message: string
}

interface ModelConfigRow {
  provider: Provider
  base_url: string | null
  auth_method: ModelAuthMethod | null
  default_model: string
  api_key_ciphertext: string
  user_id: string
}

interface ModelConfigSelectFilters {
  eq(column: 'id' | 'user_id', value: string): ModelConfigSelectFilters
  single(): Promise<{ data: unknown; error: SupabaseError | null }>
}

interface ModelConfigTable {
  select(columns: string): ModelConfigSelectFilters
}

interface ModelConfigClient {
  from(table: 'user_model_configs'): ModelConfigTable
}

function isModelConfigRow(value: unknown): value is ModelConfigRow {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<ModelConfigRow>
  return (
    (row.provider === 'openai'
      || row.provider === 'anthropic'
      || row.provider === 'openai-compatible'
      || row.provider === 'anthropic-compatible')
    && typeof row.default_model === 'string'
    && typeof row.api_key_ciphertext === 'string'
    && typeof row.user_id === 'string'
    && (row.base_url == null || typeof row.base_url === 'string')
    && (row.auth_method == null || row.auth_method === 'api-key' || row.auth_method === 'bearer')
  )
}

export async function loadAndDecryptModelConfig(
  client: unknown,
  userId: string,
  modelConfigId: string,
): Promise<ProviderConfig> {
  const configsTable = (client as ModelConfigClient)
    .from('user_model_configs')
  const { data, error } = await configsTable
    .select('provider,base_url,auth_method,default_model,api_key_ciphertext,user_id')
    .eq('id', modelConfigId)
    .eq('user_id', userId)
    .single()

  if (error || !isModelConfigRow(data)) {
    throw createError({ statusCode: 404, statusMessage: '模型配置不存在' })
  }

  const masterKey = useRuntimeConfig().masterEncryptionKey
  if (!masterKey) {
    throw createError({ statusCode: 500, statusMessage: 'MASTER_ENCRYPTION_KEY 未配置' })
  }

  const apiKey = decryptSecret(data.api_key_ciphertext, masterKey)
  switch (data.provider) {
    case 'openai':
      return { kind: 'openai', apiKey, model: data.default_model }
    case 'anthropic':
      return { kind: 'anthropic', apiKey, model: data.default_model }
    case 'openai-compatible':
      if (!data.base_url) {
        throw createError({ statusCode: 500, statusMessage: 'openai-compatible 缺少 base_url' })
      }
      return {
        kind: 'openai-compatible',
        apiKey,
        baseUrl: data.base_url,
        model: data.default_model,
      }
    case 'anthropic-compatible':
      if (!data.base_url) {
        throw createError({ statusCode: 500, statusMessage: 'anthropic-compatible 缺少 base_url' })
      }
      return {
        kind: 'anthropic-compatible',
        apiKey,
        baseUrl: data.base_url,
        model: data.default_model,
        authMethod: data.auth_method ?? defaultModelAuthMethod(data.provider),
      }
  }
}
