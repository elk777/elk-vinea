import { z } from 'zod'

export const TOOL_NAMES = [
  'list_files',
  'read_file',
  'write_file',
  'apply_patch',
  'delete_file',
  'run_shell',
  'read_logs',
] as const
export type ToolName = (typeof TOOL_NAMES)[number]

export const listFilesParamsSchema = z.object({ path: z.string().optional() })
export type ListFilesParams = z.infer<typeof listFilesParamsSchema>
export const listFilesResultSchema = z.object({
  files: z.array(z.object({ path: z.string(), type: z.enum(['file', 'dir']) })),
  total: z.number().int(),
  truncated: z.boolean(),
})

export const readFileParamsSchema = z.object({ path: z.string() })
export type ReadFileParams = z.infer<typeof readFileParamsSchema>
export const readFileResultSchema = z.object({ content: z.string(), hash: z.string() })

export const writeFileParamsSchema = z.object({ path: z.string(), content: z.string() })
export type WriteFileParams = z.infer<typeof writeFileParamsSchema>
export const writeFileResultSchema = z.object({ ok: z.literal(true), hash: z.string() })

export const applyPatchParamsSchema = z.object({ path: z.string(), unified_diff: z.string() })
export type ApplyPatchParams = z.infer<typeof applyPatchParamsSchema>
export const applyPatchResultSchema = z.object({
  ok: z.boolean(),
  hash: z.string(),
  fellBackToWrite: z.boolean(),
})

export const deleteFileParamsSchema = z.object({ path: z.string() })
export type DeleteFileParams = z.infer<typeof deleteFileParamsSchema>
export const deleteFileResultSchema = z.object({ ok: z.literal(true) })

export const runShellParamsSchema = z.object({
  cmd: z.string(),
  cwd: z.string().optional(),
  timeout_ms: z.number().int().positive().optional(),
})
export type RunShellParams = z.infer<typeof runShellParamsSchema>
export const runShellResultSchema = z.object({
  stdout: z.string(),
  stderr: z.string(),
  exit_code: z.number().int(),
  truncated: z.boolean(),
})

export const readLogsParamsSchema = z.object({ source: z.enum(['dev', 'build']) })
export type ReadLogsParams = z.infer<typeof readLogsParamsSchema>
export const readLogsResultSchema = z.object({
  lines: z.string(),
  source: z.enum(['dev', 'build']),
})
