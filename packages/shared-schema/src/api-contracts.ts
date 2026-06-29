import { z } from 'zod'
import { timestampSchema } from './datetime'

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
  last_opened_at: timestampSchema.nullable(),
  is_editing: z.boolean(),
})
export type ProjectListItem = z.infer<typeof projectListItemSchema>

export const projectListResponseSchema = z.object({
  projects: z.array(projectListItemSchema),
})
export type ProjectListResponse = z.infer<typeof projectListResponseSchema>

export const fileBatchEntrySchema = z.object({
  path: z.string().min(1).max(500),
  content_hash: z.string(),
  size: z.number().int().nonnegative(),
  deleted: z.boolean().optional(),
})
export type FileBatchEntry = z.infer<typeof fileBatchEntrySchema>

export const fileBatchRequestSchema = z.object({
  files: z.array(fileBatchEntrySchema).max(500),
  expectedVersion: z.number().int().nonnegative(),
})
export type FileBatchRequest = z.infer<typeof fileBatchRequestSchema>

export const fileBatchOkSchema = z.object({
  ok: z.literal(true),
  version: z.number().int().nonnegative(),
})
export type FileBatchOk = z.infer<typeof fileBatchOkSchema>

export const fileBatchConflictSchema = z.object({
  ok: z.literal(false),
  conflict: z.literal(true),
  currentVersion: z.number().int().nonnegative(),
})
export type FileBatchConflict = z.infer<typeof fileBatchConflictSchema>

export const snapshotRequestSchema = z.object({
  version: z.number().int().nonnegative(),
  message: z.string().max(200).optional(),
})
export type SnapshotRequest = z.infer<typeof snapshotRequestSchema>

export const snapshotResponseSchema = z.object({
  ok: z.literal(true),
  version: z.number().int().nonnegative(),
  storageKey: z.string().min(1),
})
export type SnapshotResponse = z.infer<typeof snapshotResponseSchema>
