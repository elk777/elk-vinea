export function applyUnifiedDiff(
  original: string,
  diff: string,
): { ok: true; patched: string } | { ok: false; reason: string } {
  const sourceLines = original.split('\n')
  const diffLines = diff.split('\n')
  const output: string[] = []
  let sourceIndex = 0
  let index = 0

  while (index < diffLines.length) {
    const line = diffLines[index]!
    const header = /^@@ -(\d+)(?:,\d+)? \+\d+(?:,\d+)? @@/.exec(line)
    if (!header) {
      index += 1
      continue
    }

    const hunkStart = Number.parseInt(header[1]!, 10) - 1
    while (sourceIndex < hunkStart && sourceIndex < sourceLines.length) {
      output.push(sourceLines[sourceIndex++]!)
    }

    index += 1
    while (index < diffLines.length && !diffLines[index]!.startsWith('@@')) {
      const diffLine = diffLines[index]!
      if (diffLine.startsWith('-')) {
        if (sourceLines[sourceIndex] !== diffLine.slice(1)) {
          return { ok: false, reason: `上下文不匹配 @行${sourceIndex + 1}` }
        }
        sourceIndex += 1
      } else if (diffLine.startsWith('+')) {
        output.push(diffLine.slice(1))
      } else {
        const context = diffLine.startsWith(' ') ? diffLine.slice(1) : diffLine
        if (sourceLines[sourceIndex] !== context) {
          return { ok: false, reason: `上下文不匹配 @行${sourceIndex + 1}` }
        }
        output.push(sourceLines[sourceIndex++]!)
      }
      index += 1
    }
  }

  while (sourceIndex < sourceLines.length) output.push(sourceLines[sourceIndex++]!)
  return { ok: true, patched: output.join('\n') }
}
