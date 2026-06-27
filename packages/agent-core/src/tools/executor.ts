import {
  applyPatchParamsSchema,
  deleteFileParamsSchema,
  listFilesParamsSchema,
  readFileParamsSchema,
  readLogsParamsSchema,
  runShellParamsSchema,
  writeFileParamsSchema,
} from '@elk/shared-schema'
import { applyUnifiedDiff } from './patch'
import { summarizeListResult, truncateText } from './summarize'

export interface ToolExecutorContext {
  listFiles(path?: string): Promise<{ path: string; type: 'file' | 'dir' }[]>
  readFile(path: string): Promise<string>
  writeFile(path: string, content: string): Promise<void>
  deleteFile(path: string): Promise<void>
  runShell(
    cmd: string,
    cwd?: string,
    timeoutMs?: number,
  ): Promise<{ stdout: string; stderr: string; exitCode: number }>
  readLogs(source: 'dev' | 'build'): Promise<string>
  hash(content: string): string
}

export async function executeToolCall(
  context: ToolExecutorContext,
  toolName: string,
  args: unknown,
): Promise<unknown> {
  switch (toolName) {
    case 'list_files': {
      const { path } = listFilesParamsSchema.parse(args)
      const summary = summarizeListResult(await context.listFiles(path))
      return { files: summary.items, total: summary.total, truncated: summary.truncated }
    }
    case 'read_file': {
      const { path } = readFileParamsSchema.parse(args)
      const content = await context.readFile(path)
      const truncated = truncateText(content)
      return { content: truncated.text, hash: context.hash(content) }
    }
    case 'write_file': {
      const { path, content } = writeFileParamsSchema.parse(args)
      await context.writeFile(path, content)
      return { ok: true, hash: context.hash(content) }
    }
    case 'apply_patch': {
      const { path, unified_diff } = applyPatchParamsSchema.parse(args)
      const original = await context.readFile(path)
      const result = applyUnifiedDiff(original, unified_diff)
      if (!result.ok) {
        return { ok: false, hash: context.hash(original), fellBackToWrite: true }
      }
      await context.writeFile(path, result.patched)
      return { ok: true, hash: context.hash(result.patched), fellBackToWrite: false }
    }
    case 'delete_file': {
      const { path } = deleteFileParamsSchema.parse(args)
      await context.deleteFile(path)
      return { ok: true }
    }
    case 'run_shell': {
      const { cmd, cwd, timeout_ms: timeoutMs } = runShellParamsSchema.parse(args)
      const result = await context.runShell(cmd, cwd, timeoutMs)
      const stdout = truncateText(result.stdout)
      const stderr = truncateText(result.stderr)
      return {
        stdout: stdout.text,
        stderr: stderr.text,
        exit_code: result.exitCode,
        truncated: stdout.truncated || stderr.truncated,
      }
    }
    case 'read_logs': {
      const { source } = readLogsParamsSchema.parse(args)
      return { lines: truncateText(await context.readLogs(source)).text, source }
    }
    default:
      throw new Error(`未知工具: ${toolName}`)
  }
}
