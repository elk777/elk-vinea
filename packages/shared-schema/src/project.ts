import { z } from 'zod'
import { timestampSchema } from './datetime'
import { techStackSourceEnum } from './enums'

export const techStackSchema = z.object({
  frontend: z.string(),
  ui: z.string(),
  db: z.string(),
  source: techStackSourceEnum,
})
export type TechStack = z.infer<typeof techStackSchema>

export const projectSchema = z.object({
  id: z.string().uuid(),
  owner_id: z.string().uuid(),
  name: z.string().min(1),
  description: z.string().nullable(),
  template: z.literal('nuxt4-fullstack'),
  tech_stack: techStackSchema,
  tech_stack_source: techStackSourceEnum.nullable(),
  current_version: z.number().int().nonnegative(),
  active_session_id: z.string().uuid().nullable(),
  active_session_expires_at: timestampSchema.nullable(),
  last_opened_at: timestampSchema.nullable(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
  subscription_tier: z.string().default('free'),
})
export type Project = z.infer<typeof projectSchema>

export const projectFileSchema = z.object({
  path: z.string(),
  content_hash: z.string(),
  size: z.number().int().nonnegative(),
  storage_key: z.string(),
})
export type ProjectFile = z.infer<typeof projectFileSchema>
