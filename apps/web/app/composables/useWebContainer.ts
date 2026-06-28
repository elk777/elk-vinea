import type {
  CommandResult,
  FileNode,
  FileSystemTree,
} from '@elk/webcontainer-runtime'

type WebContainerRuntime = typeof import('@elk/webcontainer-runtime')

const previewUrl = shallowRef('')
const devLogBuffer: string[] = []
let runtimePromise: Promise<WebContainerRuntime> | null = null

function appendDevLog(chunk: string): void {
  devLogBuffer.push(chunk)
  if (devLogBuffer.length > 500) {
    devLogBuffer.splice(0, devLogBuffer.length - 500)
  }
}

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
  listTree: () => Promise<FileNode[]>
  readFile: (path: string) => Promise<string>
  writeFile: (path: string, content: string) => Promise<void>
  deleteFile: (path: string) => Promise<void>
  runCommand: (cmd: string, onData?: (chunk: string) => void) => Promise<CommandResult>
  startPreview: (cmd: string, onData?: (chunk: string) => void) => Promise<void>
  stopPreview: () => Promise<void>
  readLogs: (source: 'dev' | 'build') => Promise<string>
  previewUrl: typeof previewUrl
} {
  const store = useWorkspaceStore()

  async function refreshTree(): Promise<void> {
    const runtime = await getRuntime()
    const nodes: FileNode[] = await runtime.listTree()
    store.setFileTree(nodes)
  }

  async function listTree(): Promise<FileNode[]> {
    const runtime = await getRuntime()
    return await runtime.listTree()
  }

  async function loadProject(files: FileSystemTree, cmds: string[]): Promise<void> {
    const runtime = await getRuntime()
    runtime.stopDevServer()
    previewUrl.value = ''
    devLogBuffer.splice(0)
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

  async function deleteFile(path: string): Promise<void> {
    const runtime = await getRuntime()
    const wc = await runtime.getWebContainer()
    await wc.fs.rm(path, { force: true, recursive: true })
    await refreshTree()
  }

  async function runCommand(
    cmd: string,
    onData?: (chunk: string) => void,
  ): Promise<CommandResult> {
    const runtime = await getRuntime()
    return await runtime.runCommand(cmd, (chunk) => {
      appendDevLog(chunk)
      onData?.(chunk)
    })
  }

  async function startPreview(
    cmd: string,
    onData?: (chunk: string) => void,
  ): Promise<void> {
    const runtime = await getRuntime()
    const { url } = await runtime.startDevServer(cmd, (chunk) => {
      appendDevLog(chunk)
      onData?.(chunk)
    })
    previewUrl.value = url
  }

  async function stopPreview(): Promise<void> {
    const runtime = await getRuntime()
    runtime.stopDevServer()
    previewUrl.value = ''
  }

  async function readLogs(_source: 'dev' | 'build'): Promise<string> {
    return devLogBuffer.join('')
  }

  return {
    boot: async () => {
      const runtime = await getRuntime()
      return await runtime.getWebContainer()
    },
    loadProject,
    refreshTree,
    listTree,
    readFile,
    writeFile,
    deleteFile,
    runCommand,
    startPreview,
    stopPreview,
    readLogs,
    previewUrl,
  }
}
