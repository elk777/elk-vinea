import { useChat, type UIMessage } from '@ai-sdk/vue'
import { executeToolCall, type ToolExecutorContext } from '@elk/agent-core'
import type { Ref } from 'vue'
import { shallowRef } from 'vue'

type ToolFileEntry = { path: string; type: 'file' | 'dir' }
type ToolFileNode = ToolFileEntry & { children?: ToolFileNode[] }

interface WcLike {
  listTree: () => Promise<ToolFileNode[]>
  readFile: (path: string) => Promise<string>
  writeFile: (path: string, content: string) => Promise<void>
  deleteFile: (path: string) => Promise<void>
  runCommand: (cmd: string) => Promise<{ stdout: string; stderr: string; exitCode: number }>
  readLogs: (source: 'dev' | 'build') => Promise<string>
}

function flattenTree(nodes: ToolFileNode[], basePath?: string): ToolFileEntry[] {
  return nodes.flatMap((node) => [
    { path: node.path, type: node.type },
    ...flattenTree(node.children ?? [], basePath),
  ]).filter((entry) => {
    if (!basePath) return true
    return entry.path === basePath || entry.path.startsWith(`${basePath}/`)
  })
}

export function sha256Hex(content: string): string {
  // FNV-1a 同步占位指纹，仅用于给模型识别内容变化，不作为安全 hash。
  let hash = 0x811c9dc5
  for (let index = 0; index < content.length; index += 1) {
    hash ^= content.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function buildExecutorContext(wc: WcLike): ToolExecutorContext {
  return {
    async listFiles(path?: string): Promise<ToolFileEntry[]> {
      return flattenTree(await wc.listTree(), path)
    },
    readFile: (path) => wc.readFile(path),
    writeFile: (path, content) => wc.writeFile(path, content),
    deleteFile: (path) => wc.deleteFile(path),
    runShell: (cmd) => wc.runCommand(cmd),
    readLogs: (source) => wc.readLogs(source),
    hash: sha256Hex,
  }
}

export function useAgentTools(projectId: Ref<string>): {
  messages: Ref<UIMessage[]>
  status: Ref<'idle' | 'running' | 'paused'>
  sendToolMode: (userMessage: string, modelConfigId: string) => Promise<void>
  pause: () => void
  cancel: () => void
} {
  const webcontainer = useWebContainer()
  const context = buildExecutorContext(webcontainer as unknown as WcLike)
  const status = shallowRef<'idle' | 'running' | 'paused'>('idle')
  let paused = false

  const { messages, append, stop } = useChat({
    api: '/api/chat',
    maxSteps: 12,
    async onToolCall({ toolCall }) {
      if (paused) return { ok: false, paused: true }
      return await executeToolCall(context, toolCall.toolName, toolCall.args)
    },
  })

  async function sendToolMode(userMessage: string, modelConfigId: string): Promise<void> {
    paused = false
    status.value = 'running'
    try {
      await append(
        { role: 'user', content: userMessage },
        {
          body: {
            projectId: projectId.value,
            mode: 'B',
            userMessage,
            modelConfigId,
          },
        },
      )
    } finally {
      status.value = paused ? 'paused' : 'idle'
    }
  }

  function pause(): void {
    paused = true
    status.value = 'paused'
  }

  function cancel(): void {
    paused = true
    stop()
    status.value = 'idle'
  }

  return { messages, status, sendToolMode, pause, cancel }
}
