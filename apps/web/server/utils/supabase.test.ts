import { describe, expect, it, vi } from 'vitest'
import { requireUser } from './supabase'

const serverSupabaseUserMock = vi.hoisted(() => vi.fn())

vi.mock('#supabase/server', () => ({
  serverSupabaseUser: serverSupabaseUserMock,
}))

describe('requireUser', () => {
  it('未登录抛 401', async () => {
    serverSupabaseUserMock.mockResolvedValueOnce(null)

    await expect(requireUser({} as never)).rejects.toMatchObject({ statusCode: 401 })
  })

  it('Supabase 缺失会话错误会转成 401', async () => {
    serverSupabaseUserMock.mockRejectedValueOnce(new Error('Auth session missing!'))

    await expect(requireUser({} as never)).rejects.toMatchObject({ statusCode: 401 })
  })
})
