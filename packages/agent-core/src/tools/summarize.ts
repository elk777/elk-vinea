export const MAX_LIST_ITEMS = 200
export const MAX_TOOL_RESULT_BYTES = 50 * 1024

export function summarizeListResult<T>(
  items: T[],
  max = MAX_LIST_ITEMS,
): { items: T[]; total: number; truncated: boolean } {
  return {
    items: items.slice(0, max),
    total: items.length,
    truncated: items.length > max,
  }
}

export function truncateText(
  text: string,
  maxBytes = MAX_TOOL_RESULT_BYTES,
): { text: string; truncated: boolean } {
  const bytes = new TextEncoder().encode(text)
  if (bytes.length <= maxBytes) return { text, truncated: false }

  let size = 0
  let index = 0
  for (const char of text) {
    const charSize = new TextEncoder().encode(char).length
    if (size + charSize > maxBytes) break
    size += charSize
    index += char.length
  }
  return { text: text.slice(0, index), truncated: true }
}
