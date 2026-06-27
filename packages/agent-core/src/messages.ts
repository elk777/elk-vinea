import type { AgentMode } from '@elk/shared-schema'
import { ACTION_PROTOCOL_PROMPT } from './prompts/action-protocol'
import { SYSTEM_PROMPT } from './prompts/system'
import { TOOL_USE_PROMPT } from './prompts/tool-use-rules'
import { NUXT4_TEMPLATE } from './prompts/templates/nuxt4-fullstack'

export interface HistoryMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

const RECENT_WINDOW = 12

export function buildSystemPrompt(mode: AgentMode): string {
  if (mode === 'A') {
    return [SYSTEM_PROMPT, NUXT4_TEMPLATE.rules, ACTION_PROTOCOL_PROMPT].join('\n\n')
  }
  return [SYSTEM_PROMPT, TOOL_USE_PROMPT].join('\n\n')
}

export function buildMessages(input: {
  history: HistoryMessage[]
  context: string
  userMessage: string
}): HistoryMessage[] {
  return [
    ...input.history.slice(-RECENT_WINDOW),
    { role: 'system', content: input.context },
    { role: 'user', content: input.userMessage },
  ]
}
