import { describe, expect, it } from 'vitest'
import type { FsChange } from '@elk/webcontainer-runtime'
import { computeHashes, diffAgainstOpfs, type HashedChange } from './usePersistence'

describe('computeHashes', () => {
  it('每个变更文件返回 sha256 hex + size', async () => {
    const changes: FsChange[] = [{ path: 'a.ts', type: 'change' }]
    const readFile = async () => 'hello'

    const result = await computeHashes(changes, readFile)

    expect(result).toHaveLength(1)
    expect(result[0]!.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(result[0]!.size).toBe(5)
  })

  it('unlink 类型跳过读文件', async () => {
    const changes: FsChange[] = [{ path: 'b.ts', type: 'unlink' }]
    const readFile = async () => {
      throw new Error('should not read')
    }

    const result = await computeHashes(changes, readFile)

    expect(result).toEqual([])
  })
})

describe('diffAgainstOpfs', () => {
  it('OPFS 已有同 hash 跳过上传', async () => {
    const bytes = new TextEncoder().encode('hello')
    const [hash] = await computeHashes([{ path: 'a.ts', type: 'change' }], async () => 'hello')
    const hashes: HashedChange[] = [{ ...hash!, bytes }]
    const opfs = {
      readFile: async () => bytes,
      listFiles: async () => ['a.ts'],
    } as unknown as ReturnType<typeof import('./useOpfs').useOpfs>

    const result = await diffAgainstOpfs(hashes, opfs, 'p1')

    expect(result.toUpload).toHaveLength(0)
    expect(result.toSkip).toHaveLength(1)
  })

  it('仅明确 unlink 的路径标记删除', async () => {
    const opfs = {
      readFile: async () => null,
      listFiles: async () => ['old.ts'],
    } as unknown as ReturnType<typeof import('./useOpfs').useOpfs>

    const result = await diffAgainstOpfs([], opfs, 'p1', ['old.ts'])

    expect(result.toDelete).toEqual(['old.ts'])
  })
})
