import { getWebContainer } from './boot'
import { type FileNode, IGNORED_SEGMENTS } from './types'

interface TreeEntry {
  path: string
  type: 'file' | 'dir'
}

export function isIgnored(path: string): boolean {
  return path
    .split('/')
    .filter(Boolean)
    .some((segment) => (IGNORED_SEGMENTS as readonly string[]).includes(segment))
}

export function buildTree(entries: TreeEntry[]): FileNode[] {
  const root: FileNode[] = []
  const dirMap = new Map<string, FileNode>()

  function ensureDir(path: string): FileNode {
    const existing = dirMap.get(path)
    if (existing) return existing

    const name = path.split('/').pop()
    if (!name) throw new Error(`非法目录路径: ${path}`)

    const node: FileNode = { name, path, type: 'dir', children: [] }
    dirMap.set(path, node)

    const parentPath = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    const target = parentPath ? ensureDir(parentPath).children! : root
    target.push(node)
    return node
  }

  for (const entry of entries) {
    if (isIgnored(entry.path)) continue

    if (entry.type === 'dir') {
      ensureDir(entry.path)
      continue
    }

    const name = entry.path.split('/').pop()
    if (!name) continue

    const parentPath = entry.path.includes('/')
      ? entry.path.slice(0, entry.path.lastIndexOf('/'))
      : ''
    const target = parentPath ? ensureDir(parentPath).children! : root
    target.push({ name, path: entry.path, type: 'file' })
  }

  function sort(nodes: FileNode[]): FileNode[] {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1
      return a.name.localeCompare(b.name)
    })
    for (const node of nodes) {
      if (node.children) sort(node.children)
    }
    return nodes
  }

  return sort(root)
}

export async function readFile(path: string): Promise<string> {
  const wc = await getWebContainer()
  return await wc.fs.readFile(path, 'utf-8')
}

export async function writeFile(path: string, content: string): Promise<void> {
  const wc = await getWebContainer()
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
  if (dir) await wc.fs.mkdir(dir, { recursive: true })
  await wc.fs.writeFile(path, content)
}

export async function listTree(): Promise<FileNode[]> {
  const wc = await getWebContainer()
  const entries: TreeEntry[] = []

  async function walk(dir: string): Promise<void> {
    const items = await wc.fs.readdir(dir, { withFileTypes: true })

    for (const item of items) {
      const fullPath = dir === '/' ? item.name : `${dir}/${item.name}`
      if (isIgnored(fullPath)) continue

      if (item.isDirectory()) {
        entries.push({ path: fullPath, type: 'dir' })
        await walk(fullPath)
      } else {
        entries.push({ path: fullPath, type: 'file' })
      }
    }
  }

  await walk('/')
  return buildTree(entries)
}
