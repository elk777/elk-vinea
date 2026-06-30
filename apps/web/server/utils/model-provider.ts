import type { ProviderConfig } from '@elk/agent-core'
import type { ModelAuthMethod, Provider } from '@elk/shared-schema'

export function isCompatibleProvider(provider: Provider): boolean {
  return provider === 'openai-compatible' || provider === 'anthropic-compatible'
}

export function defaultModelAuthMethod(provider: Provider): ModelAuthMethod {
  if (provider === 'anthropic') return 'api-key'
  return 'bearer'
}

export function buildProviderConfig(input: {
  provider: Provider
  apiKey: string
  model: string
  baseUrl?: string
  authMethod?: ModelAuthMethod
}): ProviderConfig {
  if (input.provider === 'openai-compatible') {
    if (!input.baseUrl) throw createError({ statusCode: 400, statusMessage: 'OpenAI 兼容端点缺少 Base URL' })
    return {
      kind: 'openai-compatible',
      apiKey: input.apiKey,
      baseUrl: input.baseUrl,
      model: input.model,
    }
  }

  if (input.provider === 'anthropic-compatible') {
    if (!input.baseUrl) throw createError({ statusCode: 400, statusMessage: 'Anthropic 兼容端点缺少 Base URL' })
    return {
      kind: 'anthropic-compatible',
      apiKey: input.apiKey,
      baseUrl: input.baseUrl,
      model: input.model,
      authMethod: input.authMethod ?? defaultModelAuthMethod(input.provider),
    }
  }

  return { kind: input.provider, apiKey: input.apiKey, model: input.model }
}
