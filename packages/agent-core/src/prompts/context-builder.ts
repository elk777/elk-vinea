import type { FileTreeSummary } from '@elk/shared-schema'

const MAX_LOG_CHARS = 4000

export function buildContextBlock(input: {
  fileTree: FileTreeSummary
  devLogTail: string
  activeModel: string
}): string {
  const tree = input.fileTree.length === 0
    ? '（空项目，尚无文件）'
    : input.fileTree.map((file) => `${file.path} (${file.size}B)`).join('\n')
  const log = input.devLogTail.slice(-MAX_LOG_CHARS) || '（无日志）'

  return [
    `## 当前激活模型\n${input.activeModel}`,
    `## 当前文件树（路径 + 大小，不含内容）\n${tree}`,
    `## 最近 dev 日志尾部\n${log}`,
  ].join('\n\n')
}
