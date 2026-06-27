import { z } from 'zod'
import { providerEnum } from './enums'

export const modelConfigPublicSchema = z.object({
  id: z.string().uuid(),
  provider: providerEnum,
  display_name: z.string().nullable(),
  base_url: z.string().url().nullable().optional(),
  default_model: z.string().nullable(),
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
  is_default: z.boolean().optional(),
}).refine(
  (value) => value.provider !== 'openai-compatible' || !!value.base_url,
  { message: 'openai-compatible 必须提供 base_url', path: ['base_url'] },
)
export type CreateModelConfigRequest = z.infer<typeof createModelConfigRequestSchema>
