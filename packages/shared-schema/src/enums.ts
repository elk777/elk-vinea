import { z } from 'zod'

export const providerEnum = z.enum(['openai', 'anthropic', 'openai-compatible', 'anthropic-compatible'])
export type Provider = z.infer<typeof providerEnum>

export const techStackSourceEnum = z.enum([
  'platform_default',
  'user_explicit',
  'llm_inferred',
])
export type TechStackSource = z.infer<typeof techStackSourceEnum>

export const conversationRoleEnum = z.enum(['user', 'assistant', 'system'])
export type ConversationRole = z.infer<typeof conversationRoleEnum>
