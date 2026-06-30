import { beforeEach, describe, expect, it, vi } from 'vitest'
import { testModelConfig } from './model-test'
import { modelValidationCandidates, validateModelConfig } from './model-validation'

vi.mock('./model-test', () => ({
  testModelConfig: vi.fn(),
}))

const mockedTestModelConfig = vi.mocked(testModelConfig)

describe('model validation compatible fallback', () => {
  beforeEach(() => {
    mockedTestModelConfig.mockReset()
  })

  it('OpenAI compatible 生成失败后会尝试 Anthropic compatible', async () => {
    mockedTestModelConfig
      .mockResolvedValueOnce({ ok: false, error: 'Not Found' })
      .mockResolvedValueOnce({ ok: true })

    const result = await validateModelConfig({
      provider: 'openai-compatible',
      baseUrl: 'https://fufu.example.com/anthropic/v1',
      apiKey: 'sk-ant-test-123456',
      authMethod: 'bearer',
      model: 'mimo-v2.5-pro',
    })

    expect(result).toMatchObject({
      ok: true,
      provider: 'anthropic-compatible',
      authMethod: 'bearer',
    })
    expect(mockedTestModelConfig).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ kind: 'openai-compatible' }),
    )
    expect(mockedTestModelConfig).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ kind: 'anthropic-compatible', authMethod: 'bearer' }),
    )
  })

  it('兼容端点验证候选包含主协议和备用协议', () => {
    expect(modelValidationCandidates({
      provider: 'openai-compatible',
      baseUrl: 'https://proxy.example.com/v1',
      apiKey: 'sk-test-123456',
      model: 'mimo-v2.5-pro',
    }).map((candidate) => candidate.provider)).toEqual([
      'openai-compatible',
      'anthropic-compatible',
    ])
  })
})
