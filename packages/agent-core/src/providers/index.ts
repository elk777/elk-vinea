import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'

export type ProviderConfig =
  | { kind: 'openai'; apiKey: string; model: string }
  | { kind: 'anthropic'; apiKey: string; model: string }
  | { kind: 'openai-compatible'; apiKey: string; baseUrl: string; model: string }
  | {
    kind: 'anthropic-compatible'
    apiKey: string
    baseUrl: string
    model: string
    authMethod?: 'api-key' | 'bearer'
  }

export function pickProvider(config: ProviderConfig): LanguageModel {
  switch (config.kind) {
    case 'openai':
      return createOpenAI({ apiKey: config.apiKey })(config.model)
    case 'anthropic':
      return createAnthropic({ apiKey: config.apiKey })(config.model)
    case 'openai-compatible':
      return createOpenAI({
        apiKey: config.apiKey,
        baseURL: config.baseUrl,
      })(config.model)
    case 'anthropic-compatible':
      return createAnthropic({
        apiKey: config.apiKey,
        baseURL: config.baseUrl,
        headers: config.authMethod === 'bearer'
          ? { Authorization: `Bearer ${config.apiKey}` }
          : undefined,
      })(config.model)
  }
}

export const RECOMMENDED_MODELS: Record<ProviderConfig['kind'], string[]> = {
  openai: ['gpt-5', 'gpt-5-mini'],
  anthropic: ['claude-opus-4-7', 'claude-sonnet-4-6', 'claude-haiku-4-5'],
  'openai-compatible': ['deepseek-chat', 'qwen-max'],
  'anthropic-compatible': ['claude-sonnet-4', 'claude-opus-4'],
}
