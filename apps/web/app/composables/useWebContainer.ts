import type {
  CommandResult,
  FileNode,
  FileSystemTree,
} from '@elk/webcontainer-runtime'

type WebContainerRuntime = typeof import('@elk/webcontainer-runtime')

const previewUrl = shallowRef('')
let runtimePromise: Promise<WebContainerRuntime> | null = null

function assertClient(): void {
  if (!import.meta.client) {
    throw new Error('WebContainer 只能在浏览器端调用')
  }
}

async function getRuntime(): Promise<WebContainerRuntime> {
  assertClient()
  runtimePromise ??= import('@elk/webcontainer-runtime')
  return await runtimePromise
}

export function useWebContainer(): {
  boot: () => Promise<unknown>
  loadProject: (files: FileSystemTree, cmds: string[]) => Promise<void>
  refreshTree: () => Promise<void>
  readFile: (path: string) => Promise<string>
  writeFile: (path: string, content: string) => Promise<void>
  runCommand: (cmd: string, onData?: (chunk: string) => void) => Promise<CommandResult>
  startPreview: (cmd: string, onData?: (chunk: string) => void) => Promise<void>
  previewUrl: typeof previewUrl
} {
  const store = useWorkspaceStore()

  async function refreshTree(): Promise<void> {
    const runtime = await getRuntime()
    const nodes: FileNode[] = await runtime.listTree()
    store.setFileTree(nodes)
  }

  async function loadProject(files: FileSystemTree, cmds: string[]): Promise<void> {
    const runtime = await getRuntime()
    await runtime.loadProject(files, cmds)
    await refreshTree()
  }

  async function readFile(path: string): Promise<string> {
    const runtime = await getRuntime()
    return await runtime.readFile(path)
  }

  async function writeFile(path: string, content: string): Promise<void> {
    const runtime = await getRuntime()
    await runtime.writeFile(path, content)
    await refreshTree()
  }

  async function runCommand(
    cmd: string,
    onData?: (chunk: string) => void,
  ): Promise<CommandResult> {
    const runtime = await getRuntime()
    return await runtime.runCommand(cmd, onData)
  }

  async function startPreview(
    cmd: string,
    onData?: (chunk: string) => void,
  ): Promise<void> {
    const runtime = await getRuntime()
    const { url } = await runtime.startDevServer(cmd, onData)
    previewUrl.value = url
  }

  return {
    boot: async () => {
      const runtime = await getRuntime()
      return await runtime.getWebContainer()
    },
    loadProject,
    refreshTree,
    readFile,
    writeFile,
    runCommand,
    startPreview,
    previewUrl,
  }
}
