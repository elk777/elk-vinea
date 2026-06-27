import { describe, expect, it } from 'vitest'
import {
  acquireLockRequestSchema,
  heartbeatResponseSchema,
  HEARTBEAT_INTERVAL_MS,
  lockAcquiredSchema,
  lockHeldByOtherSchema,
  LOCK_TTL_SECONDS,
  unlockRequestSchema,
} from '../src/index'

describe('lock schemas', () => {
  it('acquire 默认 force=false', () => {
    expect(acquireLockRequestSchema.parse({}).force).toBeUndefined()
    expect(acquireLockRequestSchema.parse({ force: true }).force).toBe(true)
  })

  it('lockAcquired 必须含 sessionId + expiresAt', () => {
    const result = lockAcquiredSchema.parse({
      ok: true,
      sessionId: '11111111-1111-1111-1111-111111111111',
      expiresAt: '2026-06-17T00:00:00.000Z',
    })

    expect(result.sessionId).toHaveLength(36)
  })

  it('lockHeldByOther 携带 lastActivityAt + expiresAt', () => {
    const result = lockHeldByOtherSchema.parse({
      ok: false,
      heldByOther: true,
      lastActivityAt: '2026-06-17T00:00:00.000Z',
      expiresAt: '2026-06-17T00:01:30.000Z',
    })

    expect(result.heldByOther).toBe(true)
  })

  it('heartbeat stillHolder=false 时 expiresAt 可空', () => {
    const result = heartbeatResponseSchema.parse({
      ok: true,
      stillHolder: false,
      expiresAt: null,
    })

    expect(result.stillHolder).toBe(false)
  })

  it('unlock body 含 sessionId', () => {
    expect(unlockRequestSchema.parse({
      sessionId: '11111111-1111-1111-1111-111111111111',
    }).sessionId).toBe('11111111-1111-1111-1111-111111111111')
  })

  it('TTL 与心跳常量正确', () => {
    expect(LOCK_TTL_SECONDS).toBe(90)
    expect(HEARTBEAT_INTERVAL_MS).toBe(30_000)
  })
})
