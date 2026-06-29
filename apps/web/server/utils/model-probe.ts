import type { ModelProbeItem, ModelProbeResponse, ModelProviderHint, Provider } from '@elk/shared-schema'

interface ProbeCandidate {
  provider: Provider
  url: string
  headers: Record<string, string>
  capabilities: string[]
}

interface ProbeOptions {
  providerHint: ModelProviderHint
  apiKey: string
  baseUrl?: string
  fetchImpl?: typeof fetch
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '')
}

function uniqueModels(models: ModelProbeItem[]): ModelProbeItem[] {
  const seen = new Set<string>()
  return models.filter((model) => {
    const id = model.id.trim()
    if (!id || seen.has(id)) return false
    seen.add(id)
    return true
  })
}

function openAiModelUrls(baseUrl: string): string[] {
  const normalized = normalizeBaseUrl(baseUrl)
  const urls = [`${normalized}/models`]
  if (!normalized.endsWith('/v1')) urls.push(`${normalized}/v1/models`)
  return Array.from(new Set(urls))
}

function anthropicModelUrls(baseUrl: string): string[] {
  const normalized = normalizeBaseUrl(baseUrl)
  const urls = [`${normalized}/models`]
  if (!normalized.endsWith('/v1')) urls.push(`${normalized}/v1/models`)
  return Array.from(new Set(urls))
}

function readOpenAiModels(payload: unknown): ModelProbeItem[] {
  if (!payload || typeof payload !== 'object') return []
  const data = (payload as { data?: unknown }).data
  if (!Array.isArray(data)) return []

  return uniqueModels(data.map((item) => {
    if (!item || typeof item !== 'object') return { id: '' }
    const id = (item as { id?: unknown }).id
    return { id: typeof id === 'string' ? id : '' }
  }))
}

function readAnthropicModels(payload: unknown): ModelProbeItem[] {
  if (!payload || typeof payload !== 'object') return []
  const data = (payload as { data?: unknown }).data
  if (!Array.isArray(data)) return []

  return uniqueModels(data.map((item) => {
    if (!item || typeof item !== 'object') return { id: '' }
    const id = (item as { id?: unknown }).id
    const displayName = (item as { display_name?: unknown }).display_name
    return {
      id: typeof id === 'string' ? id : '',
      display_name: typeof displayName === 'string' ? displayName : undefined,
    }
  }))
}

function candidateList(options: ProbeOptions): ProbeCandidate[] {
  const baseUrl = options.baseUrl ? normalizeBaseUrl(options.baseUrl) : undefined
  const candidates: ProbeCandidate[] = []

  function addOpenAi(provider: Extract<Provider, 'openai' | 'openai-compatible'>, urls: string[]): void {
    for (const url of urls) {
      candidates.push({
        provider,
        url,
        headers: {
          authorization: `Bearer ${options.apiKey}`,
        },
        capabilities: ['chat', 'stream', 'json', 'tools'],
      })
    }
  }

  function addAnthropic(provider: Extract<Provider, 'anthropic' | 'anthropic-compatible'>, urls: string[]): void {
    for (const url of urls) {
      candidates.push({
        provider,
        url,
        headers: {
          'x-api-key': options.apiKey,
          'anthropic-version': '2023-06-01',
        },
        capabilities: ['chat', 'stream', 'tools'],
      })
    }
  }

  if (options.providerHint === 'auto') {
    if (baseUrl) {
      addOpenAi('openai-compatible', openAiModelUrls(baseUrl))
      addAnthropic('anthropic-compatible', anthropicModelUrls(baseUrl))
    } else {
      addOpenAi('openai', ['https://api.openai.com/v1/models'])
      addAnthropic('anthropic', ['https://api.anthropic.com/v1/models'])
    }
    return candidates
  }

  if (options.providerHint === 'openai') addOpenAi('openai', ['https://api.openai.com/v1/models'])
  if (options.providerHint === 'anthropic') addAnthropic('anthropic', ['https://api.anthropic.com/v1/models'])
  if (options.providerHint === 'openai-compatible' && baseUrl) addOpenAi('openai-compatible', openAiModelUrls(baseUrl))
  if (options.providerHint === 'anthropic-compatible' && baseUrl) addAnthropic('anthropic-compatible', anthropicModelUrls(baseUrl))
  return candidates
}

function sanitizeProbeError(message: string, apiKey: string): string {
  return apiKey ? message.replaceAll(apiKey, '[redacted]') : message
}

async function requestModels(
  candidate: ProbeCandidate,
  fetchImpl: typeof fetch,
): Promise<ModelProbeItem[]> {
  const response = await fetchImpl(candidate.url, {
    method: 'GET',
    headers: candidate.headers,
    signal: AbortSignal.timeout(10_000),
  })

  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText || '模型列表请求失败'}`)
  }

  const payload = await response.json()
  const models = candidate.provider === 'anthropic' || candidate.provider === 'anthropic-compatible'
    ? readAnthropicModels(payload)
    : readOpenAiModels(payload)
  if (models.length === 0) throw new Error('接口没有返回可用模型')
  return models
}

export async function probeModelEndpoint(options: ProbeOptions): Promise<ModelProbeResponse> {
  const fetchImpl = options.fetchImpl ?? fetch
  const startedAt = Date.now()
  const candidates = candidateList(options)
  if (candidates.length === 0) {
    throw createError({ statusCode: 400, statusMessage: '请选择协议，或填写 Base URL 后使用自动识别' })
  }

  const errors: string[] = []
  for (const candidate of candidates) {
    try {
      const models = await requestModels(candidate, fetchImpl)
      return {
        provider: candidate.provider,
        base_url: candidate.provider === 'openai' || candidate.provider === 'anthropic'
          ? null
          : normalizeBaseUrl(options.baseUrl ?? ''),
        models,
        capabilities: candidate.capabilities,
        latency_ms: Date.now() - startedAt,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '探测失败'
      errors.push(`${candidate.provider}: ${sanitizeProbeError(message, options.apiKey)}`)
    }
  }

  throw createError({
    statusCode: 400,
    statusMessage: errors[0] ? `模型拉取失败：${errors[0]}` : '模型拉取失败',
  })
}

export const modelProbeInternals = {
  readOpenAiModels,
  readAnthropicModels,
  openAiModelUrls,
  anthropicModelUrls,
}
