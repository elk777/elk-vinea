import { describe, expect, it } from 'vitest'
import { modelConfigPublicSchema, projectSchema, techStackSchema } from '../src/index'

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

  it('project 接受 Supabase 返回的 offset 时间格式', () => {
    const parsed = projectSchema.parse({
      id: '11111111-1111-1111-1111-111111111111',
      owner_id: '22222222-2222-2222-2222-222222222222',
      name: 'demo',
      description: null,
      template: 'nuxt4-fullstack',
      tech_stack: {
        frontend: 'nuxt4',
        ui: 'nuxt-ui',
        db: 'sqlite-libsql',
        source: 'platform_default',
      },
      tech_stack_source: 'platform_default',
      current_version: 0,
      active_session_id: null,
      active_session_expires_at: '2026-06-29T10:01:30+00:00',
      last_opened_at: '2026-06-29T10:00:00+00:00',
      created_at: '2026-06-29T09:59:00+00:00',
      updated_at: '2026-06-29T10:00:30+00:00',
      subscription_tier: 'free',
    })

    expect(parsed.last_opened_at).toBe('2026-06-29T10:00:00+00:00')
  })
})
