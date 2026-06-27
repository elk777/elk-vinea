import { describe, expect, it } from 'vitest'
import { buildContextBlock, buildMessages, buildSystemPrompt } from '../src/index'

describe('messages', () => {
  it('模式 A 系统提示词含 action 协议', () => {
    expect(buildSystemPrompt('A')).toContain('<ai-action')
  })

  it('模式 B 系统提示词含工具规则、不含 action 协议', () => {
    const system = buildSystemPrompt('B')
    expect(system).not.toContain('<ai-action')
    expect(system).toContain('apply_patch')
  })

  it('buildMessages 末尾是注入 context + user', () => {
    const messages = buildMessages({
      history: [{ role: 'user', content: 'hi' }],
      context: 'CTX',
      userMessage: '做个 todo',
    })

    expect(messages.at(-1)).toEqual({ role: 'user', content: '做个 todo' })
    expect(messages.at(-2)).toEqual({ role: 'system', content: 'CTX' })
  })

  it('history 超过 12 条只保留最近 12', () => {
    const history = Array.from({ length: 20 }, (_, index) => ({
      role: 'user' as const,
      content: String(index),
    }))

    const messages = buildMessages({ history, context: 'C', userMessage: 'x' })

    expect(messages).toHaveLength(14)
    expect(messages[0]!.content).toBe('8')
  })

  it('context block 含模型/文件树/日志三段', () => {
    const block = buildContextBlock({
      fileTree: [{ path: 'app.vue', size: 10 }],
      devLogTail: 'listening on 3000',
      activeModel: 'gpt-5-mini',
    })

    expect(block).toContain('gpt-5-mini')
    expect(block).toContain('app.vue')
    expect(block).toContain('listening on 3000')
  })
})
