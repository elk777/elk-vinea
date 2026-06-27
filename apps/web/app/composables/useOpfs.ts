import {
  del as idbDel,
  get as idbGet,
  keys as idbKeys,
  set as idbSet,
} from 'idb-keyval'

interface OpfsMeta {
  version: number
  updatedAt: string
}

const memoryStore = new Map<string, Uint8Array | OpfsMeta>()

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined'
}

function hasOpfs(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.storage?.getDirectory
}

function fileKey(projectId: string, path: string): string {
  return `opfs:${projectId}:${path}`
}

function metaKey(projectId: string): string {
  return `opfs:${projectId}:__meta__`
}

async function getRootDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!hasOpfs()) return null
  return await navigator.storage.getDirectory()
}

async function getProjectDirectory(
  projectId: string,
  create: boolean,
): Promise<FileSystemDirectoryHandle | null> {
  const root = await getRootDirectory()
  if (!root) return null

  try {
    return await root.getDirectoryHandle(projectId, { create })
  } catch {
    return null
  }
}

async function getParentDirectory(
  projectId: string,
  path: string,
  create: boolean,
): Promise<{ dir: FileSystemDirectoryHandle; name: string } | null> {
  const projectDir = await getProjectDirectory(projectId, create)
  if (!projectDir) return null

  const segments = path.split('/').filter(Boolean)
  const name = segments.pop()
  if (!name) return null

  let dir = projectDir
  for (const segment of segments) {
    try {
      dir = await dir.getDirectoryHandle(segment, { create })
    } catch {
      return null
    }
  }

  return { dir, name }
}

async function listOpfsFiles(
  dir: FileSystemDirectoryHandle,
  prefix = '',
): Promise<string[]> {
  const files: string[] = []

  for await (const [name, handle] of dir.entries()) {
    const path = prefix ? `${prefix}/${name}` : name
    if (handle.kind === 'file') {
      files.push(path)
    } else {
      files.push(...await listOpfsFiles(handle, path))
    }
  }

  return files
}

async function fallbackGet<T>(key: string): Promise<T | undefined> {
  if (hasIndexedDb()) return await idbGet<T>(key)
  return memoryStore.get(key) as T | undefined
}

async function fallbackSet(key: string, value: Uint8Array | OpfsMeta): Promise<void> {
  if (hasIndexedDb()) {
    await idbSet(key, value)
    return
  }
  memoryStore.set(key, value)
}

async function fallbackDelete(key: string): Promise<void> {
  if (hasIndexedDb()) {
    await idbDel(key)
    return
  }
  memoryStore.delete(key)
}

async function fallbackKeys(): Promise<string[]> {
  if (hasIndexedDb()) {
    return (await idbKeys()).filter((key): key is string => typeof key === 'string')
  }
  return [...memoryStore.keys()]
}

export function useOpfs(): {
  readFile: (projectId: string, path: string) => Promise<Uint8Array | null>
  writeFile: (projectId: string, path: string, bytes: Uint8Array) => Promise<void>
  deleteFile: (projectId: string, path: string) => Promise<void>
  listFiles: (projectId: string) => Promise<string[]>
  clearProject: (projectId: string) => Promise<void>
  getMeta: (projectId: string) => Promise<OpfsMeta | null>
  setMeta: (projectId: string, meta: OpfsMeta) => Promise<void>
} {
  async function readFile(projectId: string, path: string): Promise<Uint8Array | null> {
    const parent = await getParentDirectory(projectId, path, false)
    if (parent) {
      try {
        const handle = await parent.dir.getFileHandle(parent.name, { create: false })
        const file = await handle.getFile()
        return new Uint8Array(await file.arrayBuffer())
      } catch {
        return null
      }
    }

    return await fallbackGet<Uint8Array>(fileKey(projectId, path)) ?? null
  }

  async function writeFile(projectId: string, path: string, bytes: Uint8Array): Promise<void> {
    const parent = await getParentDirectory(projectId, path, true)
    if (parent) {
      const handle = await parent.dir.getFileHandle(parent.name, { create: true })
      const writable = await handle.createWritable()
      await writable.write(toArrayBuffer(bytes))
      await writable.close()
      return
    }

    await fallbackSet(fileKey(projectId, path), bytes)
  }

  async function deleteFile(projectId: string, path: string): Promise<void> {
    const parent = await getParentDirectory(projectId, path, false)
    if (parent) {
      await parent.dir.removeEntry(parent.name).catch(() => {})
      return
    }

    await fallbackDelete(fileKey(projectId, path))
  }

  async function listFiles(projectId: string): Promise<string[]> {
    const projectDir = await getProjectDirectory(projectId, false)
    if (projectDir) return await listOpfsFiles(projectDir)

    const prefix = `opfs:${projectId}:`
    return (await fallbackKeys())
      .filter((key) => key.startsWith(prefix) && key !== metaKey(projectId))
      .map((key) => key.slice(prefix.length))
  }

  async function clearProject(projectId: string): Promise<void> {
    const root = await getRootDirectory()
    if (root) await root.removeEntry(projectId, { recursive: true }).catch(() => {})

    const prefix = `opfs:${projectId}:`
    for (const key of await fallbackKeys()) {
      if (key.startsWith(prefix)) await fallbackDelete(key)
    }
  }

  async function getMeta(projectId: string): Promise<OpfsMeta | null> {
    return await fallbackGet<OpfsMeta>(metaKey(projectId)) ?? null
  }

  async function setMeta(projectId: string, meta: OpfsMeta): Promise<void> {
    await fallbackSet(metaKey(projectId), meta)
  }

  return {
    readFile,
    writeFile,
    deleteFile,
    listFiles,
    clearProject,
    getMeta,
    setMeta,
  }
}
