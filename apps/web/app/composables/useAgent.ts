import { createActionStreamParser } from '@elk/agent-core'
import type { ActionParseEvent, ChatRequest } from '@elk/shared-schema'
import type { Ref } from 'vue'
import { ref, shallowRef } from 'vue'

export interface AgentMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
}

export interface ShellCard {
  id: string
  command: string
  status: 'queued' | 'running' | 'success' | 'error'
}

export interface AgentRuntime {
  writeFile: (path: string, content: string) => Promise<void>
  runCommand: (cmd: string, onData?: (chunk: string) => void) => Promise<unknown>
  startPreview: (cmd: string, onData?: (chunk: string) => void) => Promise<void>
  selectFile: (path: string) => void
  appendAssistant: (text: string) => void
  pushShell: (command: string) => void
  fileBuffers: Map<string, string>
}

function createId(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
}

export async function dispatchActionEvent(
  runtime: AgentRuntime,
  event: ActionParseEvent,
): Promise<void> {
  switch (event.type) {
    case 'message-delta':
      runtime.appendAssistant(event.text)
      return
    case 'file-open':
      runtime.fileBuffers.set(event.path, '')
      runtime.selectFile(event.path)
      return
    case 'file-delta':
      runtime.fileBuffers.set(
        event.path,
        `${runtime.fileBuffers.get(event.path) ?? ''}${event.text}`,
      )
      return
    case 'file-close': {
      const content = runtime.fileBuffers.get(event.path) ?? ''
      runtime.fileBuffers.delete(event.path)
      await runtime.writeFile(event.path, content)
      return
    }
    case 'shell':
      runtime.pushShell(event.command)
      return
    case 'artifact-open':
    case 'artifact-close':
      return
  }
}

export function useAgent(): {
  messages: Ref<AgentMessage[]>
  isStreaming: Ref<boolean>
  shellCards: Ref<ShellCard[]>
  send: (request: ChatRequest) => Promise<void>
} {
  const webcontainer = useWebContainer()
  const store = useWorkspaceStore()
  const messages = ref<AgentMessage[]>([])
  const isStreaming = shallowRef(false)
  const shellCards = ref<ShellCard[]>([])
  const fileBuffers = new Map<string, string>()
  let assistant: AgentMessage | null = null

  const runtime: AgentRuntime = {
    writeFile: webcontainer.writeFile,
    runCommand: webcontainer.runCommand,
    startPreview: webcontainer.startPreview,
    selectFile: store.selectFile,
    appendAssistant(text) {
      if (!assistant) {
        assistant = { id: createId(), role: 'assistant', text: '' }
        messages.value.push(assistant)
      }
      assistant.text += text
    },
    pushShell(command) {
      shellCards.value.push({ id: createId(), command, status: 'queued' })
    },
    fileBuffers,
  }

  async function runQueuedShells(): Promise<void> {
    for (const card of shellCards.value) {
      if (card.status !== 'queued') continue
      card.status = 'running'
      try {
        if (/\brun\s+dev\b/.test(card.command)) {
          await runtime.startPreview(card.command)
        } else {
          await runtime.runCommand(card.command)
        }
        card.status = 'success'
      } catch {
        card.status = 'error'
      }
    }
  }

  async function send(request: ChatRequest): Promise<void> {
    messages.value.push({ id: createId(), role: 'user', text: request.userMessage })
    assistant = null
    isStreaming.value = true
    const pendingEvents: Promise<void>[] = []
    const parser = createActionStreamParser((event) => {
      pendingEvents.push(dispatchActionEvent(runtime, event))
    })

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
      })
      if (!response.ok || !response.body) throw new Error(`chat 失败: ${response.status}`)

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        parser.push(decoder.decode(value, { stream: true }))
      }
      parser.end()
      await Promise.all(pendingEvents)
      await runQueuedShells()
    } finally {
      isStreaming.value = false
    }
  }

  return { messages, isStreaming, shellCards, send }
}
