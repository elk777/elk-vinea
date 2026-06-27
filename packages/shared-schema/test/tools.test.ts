import { describe, expect, it } from 'vitest'
import {
  applyPatchResultSchema,
  listFilesParamsSchema,
  runShellParamsSchema,
  TOOL_NAMES,
} from '../src/index'

describe('tool schema', () => {
  it('七个工具名齐全', () => {
    expect(TOOL_NAMES).toHaveLength(7)
    expect(TOOL_NAMES).toContain('apply_patch')
  })

  it('list_files path 可选', () => {
    expect(listFilesParamsSchema.parse({}).path).toBeUndefined()
    expect(listFilesParamsSchema.parse({ path: 'app' }).path).toBe('app')
  })

  it('run_shell cmd 必填，timeout 可选', () => {
    expect(() => runShellParamsSchema.parse({})).toThrow()
    expect(runShellParamsSchema.parse({ cmd: 'ls' }).cmd).toBe('ls')
  })

  it('apply_patch 结果含 fellBackToWrite', () => {
    const result = applyPatchResultSchema.parse({
      ok: true,
      hash: 'abc',
      fellBackToWrite: false,
    })

    expect(result.fellBackToWrite).toBe(false)
  })
})
