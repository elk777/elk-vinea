import type { ProviderConfig } from '@elk/agent-core'
import type { Provider } from '@elk/shared-schema'

export function isCompatibleProvider(provider: Provider): boolean {
  return provider === 'openai-compatible' || provider === 'anthropic-compatible'
}

export function buildProviderConfig(input: {
  provider: Provider
  apiKey: string
  model: string
  baseUrl?: string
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
    }
  }

  return { kind: input.provider, apiKey: input.apiKey, model: input.model }
}
