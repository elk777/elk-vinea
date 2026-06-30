import type {
  ModelAuthMethod,
  ModelProbeItem,
  ModelProbeResponse,
  ModelProviderHint,
  Provider,
} from '@elk/shared-schema'

type ProbeSource = ModelProbeResponse['probe_source']

interface ProbeCandidate {
  provider: Provider
  baseUrl: string | null
  url: string
  authMethod: ModelAuthMethod
  capabilities: string[]
  source: ProbeSource
  probeModel?: string
}

interface ProbeOptions {
  providerHint: ModelProviderHint
  apiKey: string
  baseUrl?: string
  authMethod?: ModelAuthMethod
  probeModel?: string
  fetchImpl?: typeof fetch
}

interface EndpointCandidate {
  baseUrl: string
  url: string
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

function endpointCandidates(baseUrl: string, path: 'models' | 'chat/completions' | 'messages'): EndpointCandidate[] {
  const normalized = normalizeBaseUrl(baseUrl)
  const candidates: EndpointCandidate[] = [
    { baseUrl: normalized, url: `${normalized}/${path}` },
  ]
  if (!normalized.endsWith('/v1')) {
    const versionedBaseUrl = `${normalized}/v1`
    candidates.push({ baseUrl: normalized, url: `${versionedBaseUrl}/${path}` })
  }
  return candidates
}

function preferredCompatibleProviders(baseUrl: string): Array<Extract<Provider, 'openai-compatible' | 'anthropic-compatible'>> {
  const normalized = normalizeBaseUrl(baseUrl).toLowerCase()
  if (/(anthropic|claude)/.test(normalized)) return ['anthropic-compatible', 'openai-compatible']
  if (/(openai|gpt|chatgpt)/.test(normalized)) return ['openai-compatible', 'anthropic-compatible']
  return ['openai-compatible', 'anthropic-compatible']
}

function openAiModelUrls(baseUrl: string): string[] {
  return endpointCandidates(baseUrl, 'models').map((candidate) => candidate.url)
}

function anthropicModelUrls(baseUrl: string): string[] {
  return endpointCandidates(baseUrl, 'models').map((candidate) => candidate.url)
}

function openAiChatUrls(baseUrl: string): string[] {
  return endpointCandidates(baseUrl, 'chat/completions').map((candidate) => candidate.url)
}

function anthropicMessageUrls(baseUrl: string): string[] {
  return endpointCandidates(baseUrl, 'messages').map((candidate) => candidate.url)
}

function defaultAuthMethod(provider: Provider, requested?: ModelAuthMethod): ModelAuthMethod {
  if (provider === 'openai' || provider === 'openai-compatible') return 'bearer'
  if (provider === 'anthropic-compatible') return requested ?? 'bearer'
  return requested ?? 'api-key'
}

function buildAuthHeaders(provider: Provider, apiKey: string, authMethod: ModelAuthMethod): Record<string, string> {
  if (provider === 'openai' || provider === 'openai-compatible') {
    return { Authorization: `Bearer ${apiKey}` }
  }

  const anthropicHeaders = { 'anthropic-version': '2023-06-01' }
  if (authMethod === 'bearer') {
    return {
      ...anthropicHeaders,
      Authorization: `Bearer ${apiKey}`,
    }
  }

  return {
    ...anthropicHeaders,
    'x-api-key': apiKey,
  }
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

function addModelListCandidates(
  candidates: ProbeCandidate[],
  input: {
    provider: Provider
    endpoints: EndpointCandidate[]
    apiKey: string
    authMethod?: ModelAuthMethod
    capabilities: string[]
  },
): void {
  const authMethod = defaultAuthMethod(input.provider, input.authMethod)
  for (const endpoint of input.endpoints) {
    candidates.push({
      provider: input.provider,
      baseUrl: input.provider === 'openai' || input.provider === 'anthropic' ? null : endpoint.baseUrl,
      url: endpoint.url,
      authMethod,
      capabilities: input.capabilities,
      source: 'model-list',
    })
  }
}

function addChatTestCandidates(
  candidates: ProbeCandidate[],
  input: {
    provider: Provider
    endpoints: EndpointCandidate[]
    apiKey: string
    authMethod?: ModelAuthMethod
    probeModel?: string
    capabilities: string[]
  },
): void {
  if (!input.probeModel?.trim()) return

  const authMethod = defaultAuthMethod(input.provider, input.authMethod)
  for (const endpoint of input.endpoints) {
    candidates.push({
      provider: input.provider,
      baseUrl: input.provider === 'openai' || input.provider === 'anthropic' ? null : endpoint.baseUrl,
      url: endpoint.url,
      authMethod,
      capabilities: input.capabilities,
      source: 'chat-test',
      probeModel: input.probeModel.trim(),
    })
  }
}

function candidateList(options: ProbeOptions): ProbeCandidate[] {
  const baseUrl = options.baseUrl ? normalizeBaseUrl(options.baseUrl) : undefined
  const candidates: ProbeCandidate[] = []

  const openAiCapabilities = ['chat', 'stream', 'json', 'tools']
  const anthropicCapabilities = ['messages', 'stream', 'tools']

  function addOpenAiModels(provider: Extract<Provider, 'openai' | 'openai-compatible'>, endpoints: EndpointCandidate[]): void {
    addModelListCandidates(candidates, {
      provider,
      endpoints,
      apiKey: options.apiKey,
      authMethod: options.authMethod,
      capabilities: openAiCapabilities,
    })
  }

  function addOpenAiChat(provider: Extract<Provider, 'openai' | 'openai-compatible'>, endpoints: EndpointCandidate[]): void {
    addChatTestCandidates(candidates, {
      provider,
      endpoints: endpoints.map((endpoint) => ({
        baseUrl: endpoint.baseUrl,
        url: endpoint.url.replace(/\/models$/, '/chat/completions'),
      })),
      apiKey: options.apiKey,
      authMethod: options.authMethod,
      probeModel: options.probeModel,
      capabilities: openAiCapabilities,
    })
  }

  function addAnthropicModels(provider: Extract<Provider, 'anthropic' | 'anthropic-compatible'>, endpoints: EndpointCandidate[]): void {
    addModelListCandidates(candidates, {
      provider,
      endpoints,
      apiKey: options.apiKey,
      authMethod: options.authMethod,
      capabilities: anthropicCapabilities,
    })
  }

  function addAnthropicChat(provider: Extract<Provider, 'anthropic' | 'anthropic-compatible'>, endpoints: EndpointCandidate[]): void {
    addChatTestCandidates(candidates, {
      provider,
      endpoints: endpoints.map((endpoint) => ({
        baseUrl: endpoint.baseUrl,
        url: endpoint.url.replace(/\/models$/, '/messages'),
      })),
      apiKey: options.apiKey,
      authMethod: options.authMethod,
      probeModel: options.probeModel,
      capabilities: anthropicCapabilities,
    })
  }

  const shouldVerifyModel = !!options.probeModel?.trim()

  if (options.providerHint === 'auto') {
    if (baseUrl) {
      const endpoints = endpointCandidates(baseUrl, 'models')
      const providerOrder = preferredCompatibleProviders(baseUrl)
      if (shouldVerifyModel) {
        for (const provider of providerOrder) {
          if (provider === 'anthropic-compatible') addAnthropicChat(provider, endpoints)
          else addOpenAiChat(provider, endpoints)
        }
      }
      for (const provider of providerOrder) {
        if (provider === 'anthropic-compatible') addAnthropicModels(provider, endpoints)
        else addOpenAiModels(provider, endpoints)
      }
    } else {
      const openAiEndpoints = [{ baseUrl: 'https://api.openai.com/v1', url: 'https://api.openai.com/v1/models' }]
      const anthropicEndpoints = [{ baseUrl: 'https://api.anthropic.com/v1', url: 'https://api.anthropic.com/v1/models' }]
      if (shouldVerifyModel) {
        addOpenAiChat('openai', openAiEndpoints)
        addAnthropicChat('anthropic', anthropicEndpoints)
      }
      addOpenAiModels('openai', openAiEndpoints)
      addAnthropicModels('anthropic', anthropicEndpoints)
    }
    return candidates
  }

  if (options.providerHint === 'openai') {
    const endpoints = [{ baseUrl: 'https://api.openai.com/v1', url: 'https://api.openai.com/v1/models' }]
    if (shouldVerifyModel) addOpenAiChat('openai', endpoints)
    addOpenAiModels('openai', endpoints)
  }
  if (options.providerHint === 'anthropic') {
    const endpoints = [{ baseUrl: 'https://api.anthropic.com/v1', url: 'https://api.anthropic.com/v1/models' }]
    if (shouldVerifyModel) addAnthropicChat('anthropic', endpoints)
    addAnthropicModels('anthropic', endpoints)
  }
  if (options.providerHint === 'openai-compatible' && baseUrl) {
    const endpoints = endpointCandidates(baseUrl, 'models')
    if (shouldVerifyModel) addOpenAiChat('openai-compatible', endpoints)
    addOpenAiModels('openai-compatible', endpoints)
  }
  if (options.providerHint === 'anthropic-compatible' && baseUrl) {
    const endpoints = endpointCandidates(baseUrl, 'models')
    if (shouldVerifyModel) addAnthropicChat('anthropic-compatible', endpoints)
    addAnthropicModels('anthropic-compatible', endpoints)
  }
  return candidates
}

function sanitizeProbeError(message: string, apiKey: string): string {
  return apiKey ? message.replaceAll(apiKey, '[redacted]') : message
}

async function requestModels(
  candidate: ProbeCandidate,
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<ModelProbeItem[]> {
  const response = await fetchImpl(candidate.url, {
    method: 'GET',
    headers: buildAuthHeaders(candidate.provider, apiKey, candidate.authMethod),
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

async function requestChatTest(
  candidate: ProbeCandidate,
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<ModelProbeItem[]> {
  const model = candidate.probeModel?.trim()
  if (!model) throw new Error('缺少用于测试的模型 ID')

  const isAnthropic = candidate.provider === 'anthropic' || candidate.provider === 'anthropic-compatible'
  const response = await fetchImpl(candidate.url, {
    method: 'POST',
    headers: {
      ...buildAuthHeaders(candidate.provider, apiKey, candidate.authMethod),
      'content-type': 'application/json',
    },
    body: JSON.stringify(isAnthropic
      ? {
          model,
          max_tokens: 1,
          messages: [{ role: 'user', content: 'ping' }],
        }
      : {
          model,
          max_tokens: 1,
          messages: [{ role: 'user', content: 'ping' }],
        }),
    signal: AbortSignal.timeout(15_000),
  })

  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText || '模型测试请求失败'}`)
  }

  return [{ id: model, display_name: `${model}（测试通过）` }]
}

async function requestCandidate(
  candidate: ProbeCandidate,
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<ModelProbeItem[]> {
  if (candidate.source === 'chat-test') return requestChatTest(candidate, apiKey, fetchImpl)
  return requestModels(candidate, apiKey, fetchImpl)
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
      const models = await requestCandidate(candidate, options.apiKey, fetchImpl)
      return {
        provider: candidate.provider,
        base_url: candidate.baseUrl,
        auth_method: candidate.authMethod,
        models,
        capabilities: candidate.capabilities,
        probe_source: candidate.source,
        latency_ms: Date.now() - startedAt,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '探测失败'
      errors.push(`${candidate.provider}/${candidate.source}: ${sanitizeProbeError(message, options.apiKey)}`)
    }
  }

  throw createError({
    statusCode: 400,
    statusMessage: errors[0] ? `模型探测失败：${errors[0]}` : '模型探测失败',
  })
}

export const modelProbeInternals = {
  readOpenAiModels,
  readAnthropicModels,
  openAiModelUrls,
  anthropicModelUrls,
  openAiChatUrls,
  anthropicMessageUrls,
  buildAuthHeaders,
}
