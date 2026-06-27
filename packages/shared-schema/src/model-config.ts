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
