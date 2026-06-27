import { describe, expect, it, vi } from 'vitest'
import { buildExecutorContext, sha256Hex } from './useAgentTools'

describe('buildExecutorContext', () => {
  it('适配 useWebContainer 为 ToolExecutorContext', async () => {
    const wc = {
      readFile: vi.fn(async () => 'hi'),
      writeFile: vi.fn(async () => {}),
      deleteFile: vi.fn(async () => {}),
      runCommand: vi.fn(async () => ({ stdout: 'o', stderr: '', exitCode: 0 })),
      readLogs: vi.fn(async () => 'log'),
      listTree: vi.fn(async () => [{ path: 'a', type: 'file' as const }]),
    }

    const context = buildExecutorContext(wc)

    expect(await context.readFile('a')).toBe('hi')
    expect(await context.listFiles()).toEqual([{ path: 'a', type: 'file' }])
    expect((await context.runShell('ls')).exitCode).toBe(0)
    expect(typeof context.hash('x')).toBe('string')
  })

  it('平铺树状文件节点', async () => {
    const wc = {
      readFile: vi.fn(async () => ''),
      writeFile: vi.fn(async () => {}),
      deleteFile: vi.fn(async () => {}),
      runCommand: vi.fn(async () => ({ stdout: '', stderr: '', exitCode: 0 })),
      readLogs: vi.fn(async () => ''),
      listTree: vi.fn(async () => [
        {
          path: 'app',
          type: 'dir' as const,
          children: [{ path: 'app.vue', type: 'file' as const }],
        },
      ]),
    }

    const context = buildExecutorContext(wc)

    expect(await context.listFiles()).toEqual([
      { path: 'app', type: 'dir' },
      { path: 'app.vue', type: 'file' },
    ])
    expect(await context.listFiles('app')).toEqual([{ path: 'app', type: 'dir' }])
  })

  it('sha256Hex 稳定且为 hex', () => {
    expect(sha256Hex('abc')).toMatch(/^[0-9a-f]+$/)
    expect(sha256Hex('abc')).toBe(sha256Hex('abc'))
  })
})
