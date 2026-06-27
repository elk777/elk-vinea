import { beforeEach, describe, expect, it } from 'vitest'
import { __resetRateLimit, checkRateLimit } from './rate-limit'

beforeEach(() => __resetRateLimit())

describe('checkRateLimit', () => {
  it('窗口内放行到上限', () => {
    for (let index = 0; index < 3; index += 1) {
      expect(checkRateLimit('u1', 3, 60_000).ok).toBe(true)
    }
  })

  it('超过上限拒绝并给 retryAfter', () => {
    for (let index = 0; index < 3; index += 1) checkRateLimit('u1', 3, 60_000)

    const result = checkRateLimit('u1', 3, 60_000)

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.retryAfterMs).toBeGreaterThan(0)
  })

  it('不同用户独立计数', () => {
    for (let index = 0; index < 3; index += 1) checkRateLimit('u1', 3, 60_000)

    expect(checkRateLimit('u2', 3, 60_000).ok).toBe(true)
  })
})
