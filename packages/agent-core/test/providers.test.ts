import { describe, expect, it } from 'vitest'
import { pickProvider, providerInternals, RECOMMENDED_MODELS } from '../src/index'

describe('pickProvider', () => {
  it('openai 返回带 modelId 的 LanguageModel', () => {
    const model = pickProvider({ kind: 'openai', apiKey: 'sk-test', model: 'gpt-5-mini' })
    expect(model.modelId).toBe('gpt-5-mini')
  })

  it('anthropic 返回带 modelId 的 LanguageModel', () => {
    const model = pickProvider({
      kind: 'anthropic',
      apiKey: 'sk-test',
      model: 'claude-haiku-4-5',
    })
    expect(model.modelId).toBe('claude-haiku-4-5')
  })

  it('openai-compatible 使用自定义 baseUrl', () => {
    const model = pickProvider({
      kind: 'openai-compatible',
      apiKey: 'sk-x',
      baseUrl: 'https://api.deepseek.com',
      model: 'deepseek-chat',
    })
    expect(model.modelId).toBe('deepseek-chat')
  })

  it('anthropic-compatible 使用自定义 baseUrl', () => {
    const model = pickProvider({
      kind: 'anthropic-compatible',
      apiKey: 'sk-ant-x',
      baseUrl: 'https://anthropic-proxy.example.com',
      model: 'claude-sonnet-4',
    })
    expect(model.modelId).toBe('claude-sonnet-4')
  })

  it('anthropic-compatible 支持 Bearer 认证字段', () => {
    const model = pickProvider({
      kind: 'anthropic-compatible',
      apiKey: 'sk-ant-token',
      baseUrl: 'https://anthropic-proxy.example.com/v1',
      model: 'mimo-v2.5-pro',
      authMethod: 'bearer',
    })
    expect(model.modelId).toBe('mimo-v2.5-pro')
  })

  it('兼容端点 raw 路径不可用时会重试 /v1 路径', async () => {
    const fetchImpl = async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString()
      return new Response(url.endsWith('/v1/messages') ? 'ok' : 'nope', {
        status: url.endsWith('/v1/messages') ? 200 : 404,
      })
    }
    const fallbackFetch = providerInternals.createBaseUrlFallbackFetch({
      baseUrl: 'https://anthropic-proxy.example.com/anthropic',
      fetchImpl,
    })

    const response = await fallbackFetch('https://anthropic-proxy.example.com/anthropic/messages')

    expect(response.status).toBe(200)
  })

  it('Anthropic Bearer 兼容端点不会发送多余的 x-api-key 认证头', async () => {
    let capturedHeaders: Headers | null = null
    const fetchImpl = async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedHeaders = new Headers(init?.headers)
      return new Response('ok')
    }
    const fallbackFetch = providerInternals.createBaseUrlFallbackFetch({
      baseUrl: 'https://anthropic-proxy.example.com/anthropic',
      fetchImpl,
      omitHeaders: ['x-api-key'],
    })

    await fallbackFetch('https://anthropic-proxy.example.com/anthropic/messages', {
      headers: {
        Authorization: 'Bearer sk-ant-token',
        'x-api-key': 'sk-ant-token',
      },
    })

    expect(capturedHeaders?.get('Authorization')).toBe('Bearer sk-ant-token')
    expect(capturedHeaders?.has('x-api-key')).toBe(false)
  })

  it('推荐型号清单覆盖四类 provider', () => {
    expect(RECOMMENDED_MODELS.openai).toContain('gpt-5')
    expect(RECOMMENDED_MODELS.anthropic).toContain('claude-opus-4-7')
    expect(RECOMMENDED_MODELS['openai-compatible']).toContain('deepseek-chat')
    expect(RECOMMENDED_MODELS['anthropic-compatible']).toContain('claude-sonnet-4')
  })
})
