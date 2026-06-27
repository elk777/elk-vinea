import { describe, expect, it } from 'vitest'
import { applyUnifiedDiff, summarizeListResult, truncateText } from '../src/index'

const ORIGINAL = `line1
line2
line3
`
const DIFF = `@@ -1,3 +1,3 @@
 line1
-line2
+line2-changed
 line3
`

describe('applyUnifiedDiff', () => {
  it('应用单 hunk 修改', () => {
    const result = applyUnifiedDiff(ORIGINAL, DIFF)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.patched).toBe('line1\nline2-changed\nline3\n')
  })

  it('上下文不匹配则失败', () => {
    const bad = '@@ -1,3 +1,3 @@\n notexist\n-x\n+y\n'
    expect(applyUnifiedDiff(ORIGINAL, bad).ok).toBe(false)
  })
})

describe('summarize & truncate', () => {
  it('超过上限截断列表并报总数', () => {
    const items = Array.from({ length: 250 }, (_, index) => index)
    const result = summarizeListResult(items, 200)
    expect(result.items).toHaveLength(200)
    expect(result.total).toBe(250)
    expect(result.truncated).toBe(true)
  })

  it('文本超字节上限截断', () => {
    const result = truncateText('a'.repeat(100), 50)
    expect(result.truncated).toBe(true)
    expect(result.text.length).toBeLessThanOrEqual(50)
  })
})
