import { z } from 'zod'

export const LOCK_TTL_SECONDS = 90 as const
export const HEARTBEAT_INTERVAL_MS = 30_000 as const

export const acquireLockRequestSchema = z.object({
  force: z.boolean().optional(),
})
export type AcquireLockRequest = z.infer<typeof acquireLockRequestSchema>

export const lockAcquiredSchema = z.object({
  ok: z.literal(true),
  sessionId: z.string().uuid(),
  expiresAt: z.string().datetime(),
})
export type LockAcquired = z.infer<typeof lockAcquiredSchema>

export const lockHeldByOtherSchema = z.object({
  ok: z.literal(false),
  heldByOther: z.literal(true),
  lastActivityAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
})
export type LockHeldByOther = z.infer<typeof lockHeldByOtherSchema>

export const heartbeatRequestSchema = z.object({
  sessionId: z.string().uuid(),
})
export type HeartbeatRequest = z.infer<typeof heartbeatRequestSchema>

export const heartbeatResponseSchema = z.object({
  ok: z.literal(true),
  stillHolder: z.boolean(),
  expiresAt: z.string().datetime().nullable(),
})
export type HeartbeatResponse = z.infer<typeof heartbeatResponseSchema>

export const unlockRequestSchema = z.object({
  sessionId: z.string().uuid(),
})
export type UnlockRequest = z.infer<typeof unlockRequestSchema>
