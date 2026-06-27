import type { AgentMode } from '@elk/shared-schema'

const REWRITE_PATTERNS = ['重写', '从头来', '推倒重来', '从零开始', 'rewrite', 'from scratch']

export function decideMode(input: { currentVersion: number; userMessage: string }): AgentMode {
  if (input.currentVersion === 0) return 'A'
  const message = input.userMessage.toLowerCase()
  return REWRITE_PATTERNS.some((pattern) => message.includes(pattern.toLowerCase()))
    ? 'A'
    : 'B'
}
