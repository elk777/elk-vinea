import { describe, expect, it, vi } from 'vitest'
import { requireUser } from './supabase'

vi.mock('#supabase/server', () => ({
  serverSupabaseUser: vi.fn(async () => null),
}))

describe('requireUser', () => {
  it('未登录抛 401', async () => {
    await expect(requireUser({} as never)).rejects.toMatchObject({ statusCode: 401 })
  })
})
