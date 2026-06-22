import { serverSupabaseUser } from '#supabase/server'

type SupabaseEvent = Parameters<typeof serverSupabaseUser>[0]
type SupabaseUser = NonNullable<Awaited<ReturnType<typeof serverSupabaseUser>>>

function unauthorizedError(): Error & { statusCode: number; statusMessage: string } {
  const createNuxtError = (globalThis as typeof globalThis & {
    createError?: (input: { statusCode: number; statusMessage: string }) => Error & {
      statusCode: number
      statusMessage: string
    }
  }).createError

  if (createNuxtError) {
    return createNuxtError({ statusCode: 401, statusMessage: '未登录' })
  }

  return Object.assign(new Error('未登录'), {
    statusCode: 401,
    statusMessage: '未登录',
  })
}

export async function requireUser(event: SupabaseEvent): Promise<SupabaseUser> {
  const user = await serverSupabaseUser(event)
  if (!user) throw unauthorizedError()
  return user
}
