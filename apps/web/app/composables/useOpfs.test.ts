import { describe, expect, it } from 'vitest'
import { useOpfs } from './useOpfs'

const opfs = useOpfs()

describe('useOpfs meta', () => {
  it('meta 默认 null', async () => {
    const result = await opfs.getMeta('p-test-1')

    expect(result).toBeNull()
  })

  it('setMeta / getMeta 往返一致', async () => {
    await opfs.setMeta('p-test-2', {
      version: 3,
      updatedAt: '2026-06-17T00:00:00Z',
    })

    const result = await opfs.getMeta('p-test-2')

    expect(result?.version).toBe(3)
  })
})

describe('useOpfs files', () => {
  it('写入后能列出与读取', async () => {
    await opfs.writeFile('p-test-3', 'a.ts', new Uint8Array([1, 2, 3]))

    const list = await opfs.listFiles('p-test-3')
    const result = await opfs.readFile('p-test-3', 'a.ts')

    expect(list).toContain('a.ts')
    expect(result).toEqual(new Uint8Array([1, 2, 3]))
  })

  it('deleteFile 后不再列出', async () => {
    await opfs.writeFile('p-test-4', 'b.ts', new Uint8Array([0]))
    await opfs.deleteFile('p-test-4', 'b.ts')

    const list = await opfs.listFiles('p-test-4')

    expect(list).not.toContain('b.ts')
  })
})
