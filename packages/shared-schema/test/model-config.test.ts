import { describe, expect, it } from 'vitest'
import { createModelConfigRequestSchema } from '../src/index'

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
})
