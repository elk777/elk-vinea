import type { ProviderConfig } from '@elk/agent-core'

// DEV STUB: 07 BYOK 计划会用 DB 解密实现替换函数 body，调用签名保持不变。
export async function loadAndDecryptModelConfig(
  _client: unknown,
  _userId: string,
  _modelConfigId: string,
): Promise<ProviderConfig> {
  const config = useRuntimeConfig()
  const apiKey = String(config.modelStubApiKey || process.env.MODEL_STUB_API_KEY || '')
  const model = String(config.modelStubModel || process.env.MODEL_STUB_MODEL || 'gpt-5-mini')
  const baseUrl = String(config.modelStubBaseUrl || process.env.MODEL_STUB_BASE_URL || '')

  if (!apiKey) {
    throw createError({
      statusCode: 500,
      statusMessage: 'MODEL_STUB_API_KEY 未配置（dev stub）',
    })
  }

  if (baseUrl) return { kind: 'openai-compatible', apiKey, baseUrl, model }
  return { kind: 'openai', apiKey, model }
}
