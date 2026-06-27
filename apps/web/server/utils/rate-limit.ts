const hits = new Map<string, number[]>()

export function checkRateLimit(
  userId: string,
  limit: number,
  windowMs: number,
): { ok: true } | { ok: false; retryAfterMs: number } {
  const now = Date.now()
  const recent = (hits.get(userId) ?? []).filter((time) => now - time < windowMs)

  if (recent.length >= limit) {
    const retryAfterMs = windowMs - (now - recent[0]!)
    hits.set(userId, recent)
    return { ok: false, retryAfterMs }
  }

  recent.push(now)
  hits.set(userId, recent)
  return { ok: true }
}

export function __resetRateLimit(): void {
  hits.clear()
}
