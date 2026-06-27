import type { ActionParseEvent } from '@elk/shared-schema'

type ParserState = 'idle' | 'message' | 'artifact' | 'file' | 'shell'

const ENTITIES: Record<string, string> = {
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
}

function decodeEntities(value: string): string {
  return value.replace(/&(lt|gt|amp|quot|#39);/g, (match) => ENTITIES[match] ?? match)
}

function attr(tag: string, name: string): string {
  return new RegExp(`${name}="([^"]*)"`).exec(tag)?.[1] ?? ''
}

export function createActionStreamParser(
  onEvent: (event: ActionParseEvent) => void,
): { push: (chunk: string) => void; end: () => void } {
  let state: ParserState = 'idle'
  let buffer = ''
  let shellBuffer = ''
  let currentPath = ''

  function emitText(text: string): void {
    if (!text) return
    if (state === 'message') {
      onEvent({ type: 'message-delta', text: decodeEntities(text) })
    } else if (state === 'file') {
      onEvent({ type: 'file-delta', path: currentPath, text: decodeEntities(text) })
    } else if (state === 'shell') {
      shellBuffer += text
    }
  }

  function handleTag(tag: string): void {
    if (tag.startsWith('<ai-message')) {
      state = 'message'
      return
    }
    if (tag === '</ai-message>') {
      state = 'artifact'
      return
    }
    if (tag.startsWith('<ai-artifact')) {
      state = 'artifact'
      onEvent({
        type: 'artifact-open',
        id: attr(tag, 'id'),
        title: attr(tag, 'title'),
      })
      return
    }
    if (tag === '</ai-artifact>') {
      state = 'idle'
      onEvent({ type: 'artifact-close' })
      return
    }
    if (tag.startsWith('<ai-action')) {
      const kind = attr(tag, 'type')
      if (kind === 'file') {
        currentPath = attr(tag, 'path')
        state = 'file'
        onEvent({ type: 'file-open', path: currentPath })
      } else if (kind === 'shell') {
        shellBuffer = ''
        state = 'shell'
      }
      return
    }
    if (tag === '</ai-action>') {
      if (state === 'file') {
        onEvent({ type: 'file-close', path: currentPath })
        currentPath = ''
      } else if (state === 'shell') {
        onEvent({ type: 'shell', command: decodeEntities(shellBuffer).trim() })
        shellBuffer = ''
      }
      state = 'artifact'
    }
  }

  function process(): void {
    for (;;) {
      const lt = buffer.indexOf('<')
      if (lt === -1) return

      if (lt > 0) {
        emitText(buffer.slice(0, lt))
        buffer = buffer.slice(lt)
        continue
      }

      const gt = buffer.indexOf('>')
      if (gt === -1) return

      const tag = buffer.slice(0, gt + 1)
      buffer = buffer.slice(gt + 1)
      handleTag(tag)
    }
  }

  return {
    push(chunk: string): void {
      buffer += chunk
      process()
    },
    end(): void {
      emitText(buffer)
      buffer = ''
    },
  }
}
