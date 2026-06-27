import { tool } from 'ai'
import {
  applyPatchParamsSchema,
  deleteFileParamsSchema,
  listFilesParamsSchema,
  readFileParamsSchema,
  readLogsParamsSchema,
  runShellParamsSchema,
  writeFileParamsSchema,
} from '@elk/shared-schema'

export const toolDefinitions = {
  list_files: tool({
    description: '列出项目文件树（可选子路径）',
    parameters: listFilesParamsSchema,
  }),
  read_file: tool({
    description: '读取指定文件内容',
    parameters: readFileParamsSchema,
  }),
  write_file: tool({
    description: '写入或覆盖文件完整内容',
    parameters: writeFileParamsSchema,
  }),
  apply_patch: tool({
    description: '对文件应用 unified diff；失败应改用 write_file',
    parameters: applyPatchParamsSchema,
  }),
  delete_file: tool({
    description: '删除文件',
    parameters: deleteFileParamsSchema,
  }),
  run_shell: tool({
    description: '在项目根执行 shell 命令',
    parameters: runShellParamsSchema,
  }),
  read_logs: tool({
    description: '读取 dev/build 最近日志',
    parameters: readLogsParamsSchema,
  }),
}
