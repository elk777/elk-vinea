import { describe, expect, it } from 'vitest'
import { listSnapshots, uploadFileContent, uploadTarball } from './storage'

class BlobLike {
  constructor(private bytes: Uint8Array) {}

  async arrayBuffer(): Promise<ArrayBuffer> {
    return this.bytes.buffer.slice(
      this.bytes.byteOffset,
      this.bytes.byteOffset + this.bytes.byteLength,
    ) as ArrayBuffer
  }
}

function makeStorageClient(): Parameters<typeof uploadFileContent>[0] {
  const files = new Map<string, Uint8Array>()

  return {
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, bytes: Uint8Array) => {
          files.set(`${bucket}/${path}`, bytes)
          return { data: { path }, error: null }
        },
        download: async (path: string) => ({
          data: files.has(`${bucket}/${path}`)
            ? new BlobLike(files.get(`${bucket}/${path}`)!)
            : null,
          error: null,
        }),
        list: async (prefix: string) => ({
          data: [...files.keys()]
            .filter((key) => key.startsWith(`${bucket}/${prefix}/`))
            .map((key) => ({ name: key.slice(`${bucket}/${prefix}/`.length) })),
          error: null,
        }),
      }),
    },
  } as unknown as Parameters<typeof uploadFileContent>[0]
}

describe('uploadFileContent', () => {
  it('内容寻址上传到 <userId>/<hash>', async () => {
    const client = makeStorageClient()

    const result = await uploadFileContent(client, 'u1', 'h1', new Uint8Array([1, 2, 3]))

    expect(result.storageKey).toBe('u1/h1')
  })
})

describe('uploadTarball', () => {
  it('路径包含 version', async () => {
    const client = makeStorageClient()

    const result = await uploadTarball(client, 'u1', 'p1', 5, new Uint8Array([0]))

    expect(result.storageKey).toBe('u1/p1/v5.tar.gz')
  })
})

describe('listSnapshots', () => {
  it('返回 version 整数数组', async () => {
    const client = makeStorageClient()
    await uploadTarball(client, 'u1', 'p1', 1, new Uint8Array([0]))
    await uploadTarball(client, 'u1', 'p1', 3, new Uint8Array([0]))

    const versions = await listSnapshots(client, 'u1', 'p1')

    expect(versions.sort()).toEqual([1, 3])
  })
})
