import { z } from 'zod'

export const createProjectRequestSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
})
export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>

export const projectListItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().nullable(),
  current_version: z.number().int(),
  last_opened_at: z.string().datetime().nullable(),
  is_editing: z.boolean(),
})
export type ProjectListItem = z.infer<typeof projectListItemSchema>

export const projectListResponseSchema = z.object({
  projects: z.array(projectListItemSchema),
})
export type ProjectListResponse = z.infer<typeof projectListResponseSchema>
