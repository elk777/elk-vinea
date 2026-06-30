import { describe, expect, it } from 'vitest'
import { explainModelTestError } from './model-test'

describe('explainModelTestError', () => {
  it('把 key Not Found 翻译成可操作的模型配置错误', () => {
    expect(explainModelTestError('key Not Found')).toContain('当前 Key、Base URL、认证字段或所选模型')
  })

  it('保留无法识别的上游错误', () => {
    expect(explainModelTestError('quota exceeded')).toBe('quota exceeded')
  })
})
