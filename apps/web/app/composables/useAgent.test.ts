import { describe, expect, it, vi } from 'vitest'
import type { AgentRuntime } from './useAgent'
import { dispatchActionEvent } from './useAgent'

function makeRuntime(overrides: Partial<AgentRuntime> = {}): AgentRuntime {
  return {
    writeFile: vi.fn(async () => {}),
    runCommand: vi.fn(async () => {}),
    startPreview: vi.fn(async () => {}),
    selectFile: vi.fn(),
    appendAssistant: vi.fn(),
    pushShell: vi.fn(),
    fileBuffers: new Map(),
    ...overrides,
  }
}

describe('dispatchActionEvent', () => {
  it('file 三段事件最终触发一次 writeFile', async () => {
    const writeFile = vi.fn(async () => {})
    const runtime = makeRuntime({ writeFile })

    await dispatchActionEvent(runtime, { type: 'file-open', path: 'app.vue' })
    await dispatchActionEvent(runtime, {
      type: 'file-delta',
      path: 'app.vue',
      text: '<x/>',
    })
    await dispatchActionEvent(runtime, { type: 'file-close', path: 'app.vue' })

    expect(writeFile).toHaveBeenCalledOnce()
    expect(writeFile).toHaveBeenCalledWith('app.vue', '<x/>')
  })

  it('shell 事件入队', async () => {
    const pushShell = vi.fn()
    const runtime = makeRuntime({ pushShell })

    await dispatchActionEvent(runtime, { type: 'shell', command: 'npm install' })

    expect(pushShell).toHaveBeenCalledWith('npm install')
  })

  it('message-delta 追加 assistant 文本', async () => {
    const appendAssistant = vi.fn()
    const runtime = makeRuntime({ appendAssistant })

    await dispatchActionEvent(runtime, { type: 'message-delta', text: 'hi' })

    expect(appendAssistant).toHaveBeenCalledWith('hi')
  })
})
