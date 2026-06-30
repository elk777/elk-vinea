import { z } from 'zod'
import { providerEnum } from './enums'

export const modelProviderHintSchema = z.enum([
  'auto',
  'openai',
  'anthropic',
  'openai-compatible',
  'anthropic-compatible',
])
export type ModelProviderHint = z.infer<typeof modelProviderHintSchema>

export const modelAuthMethodSchema = z.enum(['api-key', 'bearer'])
export type ModelAuthMethod = z.infer<typeof modelAuthMethodSchema>

export const modelConfigPublicSchema = z.object({
  id: z.string().uuid(),
  provider: providerEnum,
  display_name: z.string().nullable(),
  base_url: z.string().url().nullable().optional(),
  default_model: z.string().nullable(),
  auth_method: modelAuthMethodSchema.nullable().optional(),
  is_default: z.boolean(),
  api_key_masked: z.string(),
})
export type ModelConfigPublic = z.infer<typeof modelConfigPublicSchema>

export const createModelConfigRequestSchema = z.object({
  provider: providerEnum,
  display_name: z.string().max(50).optional(),
  base_url: z.string().url().optional(),
  default_model: z.string().min(1),
  api_key: z.string().min(8),
  auth_method: modelAuthMethodSchema.optional(),
  is_default: z.boolean().optional(),
}).refine(
  (value) => !['openai-compatible', 'anthropic-compatible'].includes(value.provider) || !!value.base_url,
  { message: '兼容端点必须提供 base_url', path: ['base_url'] },
)
export type CreateModelConfigRequest = z.infer<typeof createModelConfigRequestSchema>

export const modelProbeRequestSchema = z.object({
  provider_hint: modelProviderHintSchema.default('auto'),
  base_url: z.string().url().optional(),
  api_key: z.string().min(8),
  auth_method: modelAuthMethodSchema.optional(),
  probe_model: z.string().min(1).optional(),
})
export type ModelProbeRequest = z.infer<typeof modelProbeRequestSchema>

export const modelProbeItemSchema = z.object({
  id: z.string().min(1),
  display_name: z.string().optional(),
})
export type ModelProbeItem = z.infer<typeof modelProbeItemSchema>

export const modelProbeResponseSchema = z.object({
  provider: providerEnum,
  base_url: z.string().url().nullable(),
  auth_method: modelAuthMethodSchema,
  models: z.array(modelProbeItemSchema),
  capabilities: z.array(z.string()),
  probe_source: z.enum(['model-list', 'chat-test']),
  latency_ms: z.number().int().nonnegative(),
})
export type ModelProbeResponse = z.infer<typeof modelProbeResponseSchema>

export const modelConfigTestRequestSchema = z.object({
  provider: providerEnum,
  base_url: z.string().url().optional(),
  default_model: z.string().min(1),
  api_key: z.string().min(8),
  auth_method: modelAuthMethodSchema.optional(),
}).refine(
  (value) => !['openai-compatible', 'anthropic-compatible'].includes(value.provider) || !!value.base_url,
  { message: '兼容端点必须提供 base_url', path: ['base_url'] },
)
export type ModelConfigTestRequest = z.infer<typeof modelConfigTestRequestSchema>
