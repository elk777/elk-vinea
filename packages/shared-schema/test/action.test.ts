import { describe, expect, it } from 'vitest'
import { agentModeEnum, chatRequestSchema } from '../src/index'

describe('action schema', () => {
  it('chatRequest 需要四个字段', () => {
    expect(() => chatRequestSchema.parse({ projectId: 'p' })).toThrow()
    const result = chatRequestSchema.parse({
      projectId: '11111111-1111-1111-1111-111111111111',
      mode: 'A',
      userMessage: '做个 todo',
      modelConfigId: '22222222-2222-2222-2222-222222222222',
    })

    expect(result.mode).toBe('A')
  })

  it('mode 只接受 A / B', () => {
    expect(agentModeEnum.parse('A')).toBe('A')
    expect(() => agentModeEnum.parse('C')).toThrow()
  })
})
