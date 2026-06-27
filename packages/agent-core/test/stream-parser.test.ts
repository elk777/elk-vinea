import { describe, expect, it } from 'vitest'
import type { ActionParseEvent } from '@elk/shared-schema'
import { createActionStreamParser } from '../src/index'

function collect(chunks: string[]): ActionParseEvent[] {
  const events: ActionParseEvent[] = []
  const parser = createActionStreamParser((event) => events.push(event))
  for (const chunk of chunks) parser.push(chunk)
  parser.end()
  return events
}

const FULL = '<ai-response><ai-message>建一个 Todo。</ai-message>'
  + '<ai-artifact id="scaffold" title="Todo App">'
  + '<ai-action type="file" path="app.vue">&lt;template&gt;hi&lt;/template&gt;</ai-action>'
  + '<ai-action type="shell">npm install</ai-action>'
  + '</ai-artifact></ai-response>'

describe('action stream parser', () => {
  it('一次性喂入完整响应', () => {
    const events = collect([FULL])
    expect(events.map((event) => event.type)).toEqual([
      'message-delta',
      'artifact-open',
      'file-open',
      'file-delta',
      'file-close',
      'shell',
      'artifact-close',
    ])
    expect(events.find((event) => event.type === 'file-open')).toMatchObject({
      type: 'file-open',
      path: 'app.vue',
    })
    expect(events.find((event) => event.type === 'shell')).toMatchObject({
      type: 'shell',
      command: 'npm install',
    })
  })

  it('逐字符分片喂入结果一致', () => {
    const events = collect(FULL.split(''))
    const types = events.map((event) => event.type)
    expect(types).toContain('file-open')
    expect(types).toContain('shell')
    expect(types.at(-1)).toBe('artifact-close')
    const text = events
      .filter((event) => event.type === 'file-delta')
      .map((event) => event.text)
      .join('')
    expect(text).toBe('<template>hi</template>')
  })

  it('实体解码：文件正文 &lt; 还原为 <', () => {
    const text = collect([FULL])
      .filter((event) => event.type === 'file-delta')
      .map((event) => event.text)
      .join('')
    expect(text).toBe('<template>hi</template>')
  })

  it('message 文本被发为 message-delta', () => {
    const message = collect([FULL])
      .filter((event) => event.type === 'message-delta')
      .map((event) => event.text)
      .join('')
    expect(message).toBe('建一个 Todo。')
  })
})
