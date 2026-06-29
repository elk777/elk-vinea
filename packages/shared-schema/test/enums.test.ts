import { describe, expect, it } from 'vitest'
import { providerEnum, techStackSourceEnum } from '../src/enums'

describe('enums', () => {
  it('provider 接受四种合法值', () => {
    expect(providerEnum.parse('openai')).toBe('openai')
    expect(providerEnum.parse('anthropic')).toBe('anthropic')
    expect(providerEnum.parse('openai-compatible')).toBe('openai-compatible')
    expect(providerEnum.parse('anthropic-compatible')).toBe('anthropic-compatible')
  })

  it('provider 拒绝非法值', () => {
    expect(() => providerEnum.parse('gemini')).toThrow()
  })

  it('tech_stack_source 三态', () => {
    expect(techStackSourceEnum.options).toEqual([
      'platform_default',
      'user_explicit',
      'llm_inferred',
    ])
  })
})
