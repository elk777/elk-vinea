export interface ToolCallFailureResult {
  exit_code?: number
  stderr?: string
  stdout?: string
}

export function buildFeedErrorPayload(
  toolName: string,
  result: ToolCallFailureResult,
): { toolName: string; summary: string } {
  const rawLines = (result.stderr || result.stdout || '').split('\n')
  const tail = rawLines.slice(-50).join('\n')
  return {
    toolName,
    summary: [
      `刚才的 ${toolName} 失败了（退出码 ${result.exit_code ?? '未知'}）。`,
      '日志尾部：',
      tail,
      '请修复这个错误。',
    ].join('\n'),
  }
}
