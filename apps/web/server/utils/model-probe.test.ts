import { describe, expect, it, vi } from 'vitest'
import { modelProbeInternals, probeModelEndpoint } from './model-probe'

describe('modelProbeInternals', () => {
  it('解析 OpenAI compatible 模型列表并去重', () => {
    expect(modelProbeInternals.readOpenAiModels({
      data: [
        { id: 'gpt-4.1' },
        { id: 'gpt-4.1' },
        { id: 'deepseek-v3' },
        { name: 'missing-id' },
      ],
    })).toEqual([
      { id: 'gpt-4.1' },
      { id: 'deepseek-v3' },
    ])
  })

  it('解析 Anthropic 模型列表 display_name', () => {
    expect(modelProbeInternals.readAnthropicModels({
      data: [
        { id: 'claude-sonnet-4', display_name: 'Claude Sonnet 4' },
      ],
    })).toEqual([
      { id: 'claude-sonnet-4', display_name: 'Claude Sonnet 4' },
    ])
  })

  it('兼容带 /v1 和不带 /v1 的 OpenAI 模型路径', () => {
    expect(modelProbeInternals.openAiModelUrls('https://api.example.com/v1')).toEqual([
      'https://api.example.com/v1/models',
    ])
    expect(modelProbeInternals.openAiModelUrls('https://api.example.com')).toEqual([
      'https://api.example.com/models',
      'https://api.example.com/v1/models',
    ])
  })
})

describe('probeModelEndpoint', () => {
  it('自动识别优先使用 OpenAI compatible 成功结果', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      data: [{ id: 'claude-sonnet-4' }],
    })))

    const result = await probeModelEndpoint({
      providerHint: 'auto',
      baseUrl: 'https://proxy.example.com/v1',
      apiKey: 'sk-test-123456',
      fetchImpl,
    })

    expect(result.provider).toBe('openai-compatible')
    expect(result.base_url).toBe('https://proxy.example.com/v1')
    expect(result.models[0]?.id).toBe('claude-sonnet-4')
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://proxy.example.com/v1/models',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer sk-test-123456' }),
      }),
    )
    expect(result.auth_method).toBe('bearer')
    expect(result.probe_source).toBe('model-list')
  })

  it('OpenAI compatible 失败后可回退 Anthropic compatible', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('nope', { status: 404, statusText: 'Not Found' }))
      .mockResolvedValueOnce(new Response('nope', { status: 404, statusText: 'Not Found' }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        data: [{ id: 'claude-opus-4', display_name: 'Claude Opus 4' }],
      })))

    const result = await probeModelEndpoint({
      providerHint: 'auto',
      baseUrl: 'https://proxy.example.com',
      apiKey: 'sk-ant-test-123456',
      fetchImpl,
    })

    expect(result.provider).toBe('anthropic-compatible')
    expect(result.auth_method).toBe('bearer')
    expect(result.models[0]).toEqual({
      id: 'claude-opus-4',
      display_name: 'Claude Opus 4',
    })
  })

  it('自动识别传入模型时优先验证真实生成接口，避免被 OpenAI 模型列表误判', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('nope', { status: 404, statusText: 'Not Found' }))
      .mockResolvedValueOnce(new Response('nope', { status: 404, statusText: 'Not Found' }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: 'msg_1',
        content: [{ type: 'text', text: 'ok' }],
      })))

    const result = await probeModelEndpoint({
      providerHint: 'auto',
      baseUrl: 'https://fufu.example.com/proxy',
      apiKey: 'sk-ant-test-123456',
      authMethod: 'bearer',
      probeModel: 'mimo-v2.5-pro',
      fetchImpl,
    })

    expect(result.provider).toBe('anthropic-compatible')
    expect(result.auth_method).toBe('bearer')
    expect(result.probe_source).toBe('chat-test')
    expect(fetchImpl).not.toHaveBeenCalledWith(
      'https://fufu.example.com/proxy/models',
      expect.anything(),
    )
    expect(fetchImpl).toHaveBeenLastCalledWith(
      'https://fufu.example.com/proxy/messages',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('自动识别遇到 Anthropic 路径时优先验证 Anthropic Messages', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('nope', { status: 404, statusText: 'Not Found' }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: 'msg_1',
        content: [{ type: 'text', text: 'ok' }],
      })))

    const result = await probeModelEndpoint({
      providerHint: 'auto',
      baseUrl: 'https://fufu.example.com/anthropic',
      apiKey: 'sk-ant-test-123456',
      authMethod: 'bearer',
      probeModel: 'mimo-v2.5-pro',
      fetchImpl,
    })

    expect(result.provider).toBe('anthropic-compatible')
    expect(result.base_url).toBe('https://fufu.example.com/anthropic')
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      'https://fufu.example.com/anthropic/messages',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      'https://fufu.example.com/anthropic/v1/messages',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('Anthropic compatible 模型列表不可用时用 Messages 真实请求兜底', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      id: 'msg_1',
      content: [{ type: 'text', text: 'ok' }],
    })))

    const result = await probeModelEndpoint({
      providerHint: 'anthropic-compatible',
      baseUrl: 'https://fufu.example.com/anthropic',
      apiKey: 'sk-ant-test-123456',
      authMethod: 'bearer',
      probeModel: 'mimo-v2.5-pro',
      fetchImpl,
    })

    expect(result.provider).toBe('anthropic-compatible')
    expect(result.auth_method).toBe('bearer')
    expect(result.probe_source).toBe('chat-test')
    expect(result.base_url).toBe('https://fufu.example.com/anthropic')
    expect(result.models[0]).toEqual({
      id: 'mimo-v2.5-pro',
      display_name: 'mimo-v2.5-pro（测试通过）',
    })
    expect(fetchImpl).toHaveBeenLastCalledWith(
      'https://fufu.example.com/anthropic/messages',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer sk-ant-test-123456',
          'anthropic-version': '2023-06-01',
        }),
      }),
    )
  })

  it('Messages 兜底在 /v1 路径成功时仍返回用户填写的 Base URL', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response('nope', { status: 404, statusText: 'Not Found' }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'msg_2' })))

    const result = await probeModelEndpoint({
      providerHint: 'anthropic-compatible',
      baseUrl: 'https://fufu.example.com/anthropic',
      apiKey: 'sk-ant-test-123456',
      authMethod: 'bearer',
      probeModel: 'mimo-v2.5-pro',
      fetchImpl,
    })

    expect(result.base_url).toBe('https://fufu.example.com/anthropic')
    expect(fetchImpl).toHaveBeenLastCalledWith(
      'https://fufu.example.com/anthropic/v1/messages',
      expect.objectContaining({ method: 'POST' }),
    )
  })
})
