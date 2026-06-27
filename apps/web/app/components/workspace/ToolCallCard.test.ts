import { describe, expect, it } from 'vitest'
import { buildFeedErrorPayload } from './ToolCallCard.utils'

describe('buildFeedErrorPayload', () => {
  it('包含退出码与日志尾部与修复指令', () => {
    const tail = Array.from({ length: 80 }, (_, index) => `log${index}`).join('\n')
    const payload = buildFeedErrorPayload('run_shell', {
      exit_code: 1,
      stderr: tail,
      stdout: '',
    })

    expect(payload.toolName).toBe('run_shell')
    expect(payload.summary).toContain('退出码 1')
    expect(payload.summary).toContain('请修复')
    expect(payload.summary).toContain('log79')
    expect(payload.summary).not.toContain('log20')
  })
})
