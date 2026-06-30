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

type FetchInput = Parameters<typeof fetch>[0]
type FetchInit = Parameters<typeof fetch>[1]

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '')
}

function readFetchUrl(input: FetchInput): string | null {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.toString()
  return null
}

function rewriteFetchUrl(input: FetchInput, url: string): FetchInput {
  if (typeof input === 'string') return url
  if (input instanceof URL) return new URL(url)
  return input
}

function versionedUrlForBaseUrl(requestUrl: string, baseUrl: string): string | null {
  const normalized = normalizeBaseUrl(baseUrl)
  if (!normalized || normalized.endsWith('/v1')) return null
  if (requestUrl.startsWith(`${normalized}/v1/`)) return null

  const prefix = `${normalized}/`
  if (!requestUrl.startsWith(prefix)) return null
  return `${normalized}/v1/${requestUrl.slice(prefix.length)}`
}

function removeHeaders(init: FetchInit, headerNames: string[]): FetchInit {
  if (headerNames.length === 0) return init
  const headers = new Headers(init?.headers)
  for (const headerName of headerNames) headers.delete(headerName)
  return { ...init, headers }
}

function shouldRetryWithVersionedBaseUrl(response: Response): boolean {
  return response.status === 404 || response.status === 405
}

function createBaseUrlFallbackFetch(options: {
  baseUrl: string
  fetchImpl?: typeof fetch
  omitHeaders?: string[]
}): typeof fetch {
  const fetchImpl = options.fetchImpl ?? fetch
  const initHeadersToOmit = options.omitHeaders ?? []

  return async (input, init) => {
    const requestInit = removeHeaders(init, initHeadersToOmit)
    const response = await fetchImpl(input, requestInit)
    if (!shouldRetryWithVersionedBaseUrl(response)) return response

    const requestUrl = readFetchUrl(input)
    const versionedUrl = requestUrl ? versionedUrlForBaseUrl(requestUrl, options.baseUrl) : null
    if (!versionedUrl) return response

    return fetchImpl(rewriteFetchUrl(input, versionedUrl), requestInit)
  }
}

export function pickProvider(config: ProviderConfig): LanguageModel {
  switch (config.kind) {
    case 'openai':
      return createOpenAI({ apiKey: config.apiKey })(config.model)
    case 'anthropic':
      return createAnthropic({ apiKey: config.apiKey })(config.model)
    case 'openai-compatible': {
      const baseURL = normalizeBaseUrl(config.baseUrl)
      return createOpenAI({
        apiKey: config.apiKey,
        baseURL,
        fetch: createBaseUrlFallbackFetch({ baseUrl: baseURL }),
      })(config.model)
    }
    case 'anthropic-compatible': {
      const baseURL = normalizeBaseUrl(config.baseUrl)
      return createAnthropic({
        apiKey: config.apiKey,
        baseURL,
        headers: config.authMethod === 'bearer'
          ? { Authorization: `Bearer ${config.apiKey}` }
          : undefined,
        fetch: createBaseUrlFallbackFetch({
          baseUrl: baseURL,
          omitHeaders: config.authMethod === 'bearer' ? ['x-api-key'] : [],
        }),
      })(config.model)
    }
  }
}

export const RECOMMENDED_MODELS: Record<ProviderConfig['kind'], string[]> = {
  openai: ['gpt-5', 'gpt-5-mini'],
  anthropic: ['claude-opus-4-7', 'claude-sonnet-4-6', 'claude-haiku-4-5'],
  'openai-compatible': ['deepseek-chat', 'qwen-max'],
  'anthropic-compatible': ['claude-sonnet-4', 'claude-opus-4'],
}

export const providerInternals = {
  createBaseUrlFallbackFetch,
  versionedUrlForBaseUrl,
}
