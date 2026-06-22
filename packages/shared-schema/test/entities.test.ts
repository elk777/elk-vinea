import { describe, expect, it } from 'vitest'
import { modelConfigPublicSchema, techStackSchema } from '../src/index'

describe('entities', () => {
  it('techStack 默认平台栈通过校验', () => {
    const techStack = techStackSchema.parse({
      frontend: 'nuxt4',
      ui: 'nuxt-ui',
      db: 'sqlite-libsql',
      source: 'platform_default',
    })

    expect(techStack.frontend).toBe('nuxt4')
  })

  it('modelConfigPublic 不包含明文 key 字段', () => {
    const parsed = modelConfigPublicSchema.parse({
      id: '11111111-1111-1111-1111-111111111111',
      provider: 'openai',
      display_name: 'my gpt',
      default_model: 'gpt-5',
      is_default: true,
      api_key_masked: 'sk-***last4',
    })

    expect('api_key_ciphertext' in parsed).toBe(false)
    expect(parsed.api_key_masked).toMatch(/\*\*\*/)
  })
})
