import { describe, expect, it } from 'vitest'
import { pickProvider, RECOMMENDED_MODELS } from '../src/index'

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

  it('推荐型号清单覆盖三类 provider', () => {
    expect(RECOMMENDED_MODELS.openai).toContain('gpt-5')
    expect(RECOMMENDED_MODELS.anthropic).toContain('claude-opus-4-7')
    expect(RECOMMENDED_MODELS['openai-compatible']).toContain('deepseek-chat')
  })
})
