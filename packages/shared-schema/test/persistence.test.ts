import { describe, expect, it } from 'vitest'
import {
  fileBatchConflictSchema,
  fileBatchOkSchema,
  fileBatchRequestSchema,
  snapshotRequestSchema,
  snapshotResponseSchema,
} from '../src/index'

describe('persistence schemas', () => {
  it('fileBatch 要求 expectedVersion', () => {
    expect(() => fileBatchRequestSchema.parse({ files: [] })).toThrow()
    const result = fileBatchRequestSchema.parse({
      files: [{ path: 'a.ts', content_hash: 'h1', size: 10 }],
      expectedVersion: 3,
    })

    expect(result.expectedVersion).toBe(3)
  })

  it('fileBatch entry 支持删除标记', () => {
    const result = fileBatchRequestSchema.parse({
      files: [{ path: 'b.ts', content_hash: '', size: 0, deleted: true }],
      expectedVersion: 3,
    })

    expect(result.files[0]?.deleted).toBe(true)
  })

  it('fileBatch ok 含新 version', () => {
    expect(fileBatchOkSchema.parse({ ok: true, version: 4 }).version).toBe(4)
  })

  it('fileBatch conflict 含 currentVersion', () => {
    const result = fileBatchConflictSchema.parse({
      ok: false,
      conflict: true,
      currentVersion: 5,
    })

    expect(result.currentVersion).toBe(5)
  })

  it('snapshot 请求要 version', () => {
    expect(() => snapshotRequestSchema.parse({})).toThrow()
    expect(snapshotRequestSchema.parse({ version: 1, message: '关闭自动' }).message)
      .toBe('关闭自动')
  })

  it('snapshot 响应含 storageKey', () => {
    const result = snapshotResponseSchema.parse({
      ok: true,
      version: 1,
      storageKey: 'uid/pid/v1.tar.gz',
    })

    expect(result.storageKey).toContain('v1.tar.gz')
  })
})
