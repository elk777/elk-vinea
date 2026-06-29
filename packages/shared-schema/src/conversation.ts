import { z } from 'zod'
import { timestampSchema } from './datetime'
import { conversationRoleEnum } from './enums'

export const conversationSchema = z.object({
  id: z.string().uuid(),
  project_id: z.string().uuid(),
  role: conversationRoleEnum,
  content_json: z.unknown(),
  model_provider: z.string().nullable(),
  model_name: z.string().nullable(),
  tokens_input: z.number().int().nullable(),
  tokens_output: z.number().int().nullable(),
  created_at: timestampSchema,
})
export type Conversation = z.infer<typeof conversationSchema>

export const conversationDraftSchema = z.object({
  project_id: z.string().uuid(),
  draft_text: z.string(),
  updated_at: timestampSchema,
})
export type ConversationDraft = z.infer<typeof conversationDraftSchema>

export const draftUpsertSchema = z.object({
  draftText: z.string().max(20_000),
})
export type DraftUpsert = z.infer<typeof draftUpsertSchema>
