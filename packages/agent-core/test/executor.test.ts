import { describe, expect, it, vi } from 'vitest'
import { executeToolCall, type ToolExecutorContext } from '../src/index'

function mockContext(overrides: Partial<ToolExecutorContext> = {}): ToolExecutorContext {
  return {
    listFiles: vi.fn(async () => [{ path: 'app.vue', type: 'file' }]),
    readFile: vi.fn(async () => 'line1\nline2\nline3\n'),
    writeFile: vi.fn(async () => {}),
    deleteFile: vi.fn(async () => {}),
    runShell: vi.fn(async () => ({ stdout: 'ok', stderr: '', exitCode: 0 })),
    readLogs: vi.fn(async () => 'listening on 3000'),
    hash: vi.fn(() => 'deadbeef'),
    ...overrides,
  }
}

describe('executeToolCall', () => {
  it('write_file 返回 hash', async () => {
    const context = mockContext()
    const result = await executeToolCall(context, 'write_file', { path: 'a.ts', content: 'x' })
    expect(result).toMatchObject({ ok: true, hash: 'deadbeef' })
    expect(context.writeFile).toHaveBeenCalledWith('a.ts', 'x')
  })

  it('run_shell 透传退出码', async () => {
    const result = await executeToolCall(mockContext(), 'run_shell', { cmd: 'ls' })
    expect(result).toMatchObject({ exit_code: 0 })
  })

  it('apply_patch 成功写回', async () => {
    const context = mockContext()
    const diff = '@@ -1,3 +1,3 @@\n line1\n-line2\n+line2-x\n line3\n'

    const result = await executeToolCall(context, 'apply_patch', {
      path: 'a.ts',
      unified_diff: diff,
    })

    expect(result).toMatchObject({ ok: true, fellBackToWrite: false })
    expect(context.writeFile).toHaveBeenCalledWith('a.ts', 'line1\nline2-x\nline3\n')
  })

  it('apply_patch 上下文不匹配 → fellBackToWrite=true 且不写', async () => {
    const context = mockContext()
    const bad = '@@ -1,3 +1,3 @@\n nope\n-x\n+y\n'

    const result = await executeToolCall(context, 'apply_patch', {
      path: 'a.ts',
      unified_diff: bad,
    })

    expect(result).toMatchObject({ ok: false, fellBackToWrite: true })
    expect(context.writeFile).not.toHaveBeenCalled()
  })

  it('list_files 超 200 项截断', async () => {
    const many = Array.from({ length: 250 }, (_, index) => ({
      path: `f${index}`,
      type: 'file' as const,
    }))
    const context = mockContext({ listFiles: vi.fn(async () => many) })

    const result = await executeToolCall(context, 'list_files', {})

    expect(result).toMatchObject({ total: 250, truncated: true })
    expect((result as { files: unknown[] }).files).toHaveLength(200)
  })
})
