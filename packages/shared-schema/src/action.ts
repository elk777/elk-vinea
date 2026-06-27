import { z } from 'zod'

export const agentModeEnum = z.enum(['A', 'B'])
export type AgentMode = z.infer<typeof agentModeEnum>

export const chatRequestSchema = z.object({
  projectId: z.string().uuid(),
  mode: agentModeEnum,
  userMessage: z.string().min(1).max(20_000),
  modelConfigId: z.string().uuid(),
})
export type ChatRequest = z.infer<typeof chatRequestSchema>

export interface FileAction {
  kind: 'file'
  path: string
  content: string
}

export interface ShellAction {
  kind: 'shell'
  command: string
}

export type ParsedAction = FileAction | ShellAction

export const actionParseEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('message-delta'), text: z.string() }),
  z.object({ type: z.literal('artifact-open'), id: z.string(), title: z.string() }),
  z.object({ type: z.literal('file-open'), path: z.string() }),
  z.object({ type: z.literal('file-delta'), path: z.string(), text: z.string() }),
  z.object({ type: z.literal('file-close'), path: z.string() }),
  z.object({ type: z.literal('shell'), command: z.string() }),
  z.object({ type: z.literal('artifact-close') }),
])
export type ActionParseEvent = z.infer<typeof actionParseEventSchema>

export const fileTreeSummarySchema = z.array(
  z.object({ path: z.string(), size: z.number().int().nonnegative() }),
)
export type FileTreeSummary = z.infer<typeof fileTreeSummarySchema>
