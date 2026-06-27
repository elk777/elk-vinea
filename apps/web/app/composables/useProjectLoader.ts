import type { FileNode, FileSystemTree } from '@elk/webcontainer-runtime'
import type { Project } from '@elk/shared-schema'
import { useOpfs } from './useOpfs'

type TreeNode = FileSystemTree[string]
type DirectoryTreeNode = { directory: FileSystemTree }

function isDirectoryTreeNode(node: TreeNode | undefined): node is DirectoryTreeNode {
  return !!node && 'directory' in node
}

function setTreeFile(tree: FileSystemTree, path: string, contents: string): void {
  const segments = path.split('/').filter(Boolean)
  const fileName = segments.pop()
  if (!fileName) return

  let current = tree
  for (const segment of segments) {
    const existing = current[segment]
    if (!isDirectoryTreeNode(existing)) {
      current[segment] = { directory: {} }
    }
    current = (current[segment] as DirectoryTreeNode).directory
  }

  current[fileName] = { file: { contents } }
}

function collectFiles(nodes: FileNode[]): string[] {
  return nodes.flatMap((node) => {
    if (node.type === 'file') return [node.path]
    return collectFiles(node.children ?? [])
  })
}

function createSmokeTree(): FileSystemTree {
  return {
    'package.json': {
      file: {
        contents: JSON.stringify({
          name: 'elk-smoke',
          type: 'module',
          scripts: { dev: 'node server.mjs' },
        }, null, 2),
      },
    },
    'server.mjs': {
      file: {
        contents: [
          "import http from 'node:http'",
          "http.createServer((_, res) => res.end('<h1>WebContainer OK</h1>')).listen(3000)",
        ].join('\n'),
      },
    },
  }
}

export function useProjectLoader(): {
  load: (projectId: string) => Promise<{ files: FileSystemTree; postScaffoldCommands: string[] }>
} {
  const opfs = useOpfs()

  async function loadFromOpfs(projectId: string): Promise<FileSystemTree | null> {
    const paths = await opfs.listFiles(projectId)
    if (paths.length === 0) return null

    const tree: FileSystemTree = {}
    for (const path of paths) {
      const bytes = await opfs.readFile(projectId, path)
      if (!bytes) continue
      setTreeFile(tree, path, new TextDecoder().decode(bytes))
    }
    return tree
  }

  async function loadFromTarball(projectId: string, version: number): Promise<FileSystemTree> {
    const buffer = await $fetch<ArrayBuffer>(
      `/api/projects/${projectId}/snapshot/download?version=${version}`,
      { responseType: 'arrayBuffer' },
    )
    const runtime = await import('@elk/webcontainer-runtime')
    const wc = await runtime.getWebContainer()
    const tmpPath = `/tmp/.snapshot-v${version}.tar.gz`
    await wc.fs.writeFile(tmpPath, new Uint8Array(buffer))
    await runtime.runCommand(`tar xzf ${tmpPath} -C / && rm ${tmpPath}`)

    const nodes = await runtime.listTree()
    const paths = collectFiles(nodes)
    const tree: FileSystemTree = {}
    for (const path of paths) {
      const content = await runtime.readFile(path)
      setTreeFile(tree, path, content)
      await opfs.writeFile(projectId, path, new TextEncoder().encode(content))
    }

    return tree
  }

  async function load(projectId: string): Promise<{
    files: FileSystemTree
    postScaffoldCommands: string[]
  }> {
    const project = await $fetch<Project>(`/api/projects/${projectId}`)
    const store = useWorkspaceStore()
    store.setProject(project)

    const meta = await opfs.getMeta(projectId)
    const cached = meta?.version === project.current_version
      ? await loadFromOpfs(projectId)
      : null
    if (cached) return { files: cached, postScaffoldCommands: [] }

    const latest = await $fetch<{ version: number | null }>(
      `/api/projects/${projectId}/snapshot/latest`,
    )
    if (latest.version == null) {
      return { files: createSmokeTree(), postScaffoldCommands: [] }
    }

    const files = await loadFromTarball(projectId, latest.version)
    await opfs.setMeta(projectId, {
      version: latest.version,
      updatedAt: new Date().toISOString(),
    })
    return { files, postScaffoldCommands: ['npm install'] }
  }

  return { load }
}
