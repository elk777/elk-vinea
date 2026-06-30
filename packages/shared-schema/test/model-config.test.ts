import { describe, expect, it } from 'vitest'
import {
  createModelConfigRequestSchema,
  modelProbeRequestSchema,
  modelProbeResponseSchema,
} from '../src/index'

describe('createModelConfigRequest', () => {
  it('openai 不需要 base_url', () => {
    const result = createModelConfigRequestSchema.parse({
      provider: 'openai',
      default_model: 'gpt-5-mini',
      api_key: 'sk-test-123456',
    })

    expect(result.provider).toBe('openai')
  })

  it('openai-compatible 缺 base_url 报错', () => {
    expect(() => createModelConfigRequestSchema.parse({
      provider: 'openai-compatible',
      default_model: 'deepseek-chat',
      api_key: 'sk-test-123456',
    })).toThrow()
  })

  it('anthropic-compatible 需要 base_url', () => {
    const result = createModelConfigRequestSchema.parse({
      provider: 'anthropic-compatible',
      base_url: 'https://anthropic-proxy.example.com',
      default_model: 'claude-sonnet-4',
      api_key: 'sk-ant-test-123456',
      auth_method: 'bearer',
    })

    expect(result.provider).toBe('anthropic-compatible')
    expect(result.auth_method).toBe('bearer')
  })

  it('probe request 支持认证字段和测试模型', () => {
    const result = modelProbeRequestSchema.parse({
      provider_hint: 'anthropic-compatible',
      base_url: 'https://fufu.example.com/anthropic',
      api_key: 'sk-ant-test-123456',
      auth_method: 'bearer',
      probe_model: 'mimo-v2.5-pro',
    })

    expect(result.auth_method).toBe('bearer')
    expect(result.probe_model).toBe('mimo-v2.5-pro')
  })

  it('probe response 标明认证方式和探测来源', () => {
    const result = modelProbeResponseSchema.parse({
      provider: 'anthropic-compatible',
      base_url: 'https://fufu.example.com/anthropic/v1',
      auth_method: 'bearer',
      models: [{ id: 'mimo-v2.5-pro' }],
      capabilities: ['messages'],
      probe_source: 'chat-test',
      latency_ms: 224,
    })

    expect(result.probe_source).toBe('chat-test')
  })
})
