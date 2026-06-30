import type { ProviderConfig } from '@elk/agent-core'
import type { ModelAuthMethod, Provider } from '@elk/shared-schema'
import { buildProviderConfig, defaultModelAuthMethod, isCompatibleProvider } from './model-provider'
import { testModelConfig } from './model-test'

interface ValidateModelConfigInput {
  provider: Provider
  apiKey: string
  model: string
  baseUrl?: string
  authMethod?: ModelAuthMethod
}

interface ModelConfigValidationCandidate {
  provider: Provider
  authMethod: ModelAuthMethod
  config: ProviderConfig
}

type ModelConfigValidationResult =
  | { ok: true; provider: Provider; authMethod: ModelAuthMethod; config: ProviderConfig }
  | { ok: false; error: string }

function authMethodForProvider(provider: Provider, requested?: ModelAuthMethod): ModelAuthMethod {
  if (provider === 'anthropic-compatible') return requested ?? defaultModelAuthMethod(provider)
  return defaultModelAuthMethod(provider)
}

function alternateCompatibleProvider(provider: Provider): Provider | null {
  if (provider === 'openai-compatible') return 'anthropic-compatible'
  if (provider === 'anthropic-compatible') return 'openai-compatible'
  return null
}

export function modelValidationCandidates(input: ValidateModelConfigInput): ModelConfigValidationCandidate[] {
  const providers = [input.provider]
  const alternate = isCompatibleProvider(input.provider) && input.baseUrl
    ? alternateCompatibleProvider(input.provider)
    : null
  if (alternate) providers.push(alternate)

  return providers.map((provider) => {
    const authMethod = authMethodForProvider(provider, input.authMethod)
    return {
      provider,
      authMethod,
      config: buildProviderConfig({
        provider,
        apiKey: input.apiKey,
        model: input.model,
        baseUrl: input.baseUrl,
        authMethod,
      }),
    }
  })
}

export async function validateModelConfig(
  input: ValidateModelConfigInput,
): Promise<ModelConfigValidationResult> {
  const errors: string[] = []
  for (const candidate of modelValidationCandidates(input)) {
    const result = await testModelConfig(candidate.config)
    if (result.ok) return { ok: true, ...candidate }
    errors.push(`${candidate.provider}: ${result.error}`)
  }

  return { ok: false, error: errors[0] ?? '模型测试失败' }
}
