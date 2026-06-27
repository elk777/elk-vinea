<script setup lang="ts">
interface TurnstileApi {
  render: (el: string, opts: Record<string, unknown>) => string
  reset: (id?: string) => void
}

type AuthAction = 'login' | 'signup' | 'magic' | 'github' | 'google'
type CaptchaState = 'idle' | 'loading' | 'ready' | 'failed'

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const config = useRuntimeConfig()
const email = shallowRef('')
const password = shallowRef('')
const captchaToken = shallowRef('')
const captchaState = shallowRef<CaptchaState>('idle')
const pendingAction = shallowRef<AuthAction | null>(null)
const authError = shallowRef('')
const authInfo = shallowRef('')
const toast = useToast()
const turnstileSiteKey = computed(() => String(config.public.turnstileSiteKey ?? '').trim())
const captchaEnabled = computed(() => turnstileSiteKey.value.length > 0)
const passwordReady = computed(() => password.value.length > 0)
const captchaReady = computed(() => !captchaEnabled.value || captchaToken.value.length > 0)
const authBusy = computed(() => pendingAction.value != null)
const captchaStatusText = computed(() => {
  if (!captchaEnabled.value) return ''
  if (captchaState.value === 'failed') return '验证码加载失败。本地开发请重新执行 pnpm local 后刷新页面'
  if (captchaState.value === 'loading') return '验证码正在加载，如果这里一直为空，请确认本地验证码已关闭'
  if (!captchaToken.value) return '请先完成验证码'
  return ''
})

let widgetId: string | undefined

if (captchaEnabled.value) {
  useHead({
    script: [
      {
        src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
        async: true,
        defer: true,
      },
    ],
  })
}

function turnstile(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile
}

function renderTurnstile(): void {
  if (!captchaEnabled.value || widgetId) return

  captchaState.value = 'loading'
  const startedAt = Date.now()

  function tryRender(): void {
    const api = turnstile()
    if (!api) {
      if (Date.now() - startedAt > 8000) {
        captchaState.value = 'failed'
        return
      }
      window.setTimeout(tryRender, 200)
      return
    }

    try {
      widgetId = api.render('#cf-turnstile', {
        sitekey: turnstileSiteKey.value,
        callback: (token: string) => {
          captchaToken.value = token
          captchaState.value = 'ready'
        },
        'expired-callback': () => {
          captchaToken.value = ''
        },
        'error-callback': () => {
          captchaToken.value = ''
          captchaState.value = 'failed'
        },
      })
      captchaState.value = 'ready'
    } catch {
      captchaState.value = 'failed'
    }
  }

  tryRender()
}

onMounted(() => {
  renderTurnstile()
})

watch(
  user,
  async (value) => {
    if (value) await navigateTo('/projects')
  },
  { immediate: true },
)

watch([email, password], () => {
  if (authError.value || authInfo.value) clearAuthMessage()
})

function resetCaptcha(): void {
  if (!captchaEnabled.value) return

  try {
    turnstile()?.reset(widgetId)
  } catch {
    captchaState.value = 'failed'
  }
  captchaToken.value = ''
}

function captchaOptions(): { captchaToken?: string } {
  return captchaEnabled.value ? { captchaToken: captchaToken.value } : {}
}

function clearAuthMessage(): void {
  authError.value = ''
  authInfo.value = ''
}

function setAuthInfo(title: string, description: string): void {
  authError.value = ''
  authInfo.value = description
  toast.add({ title, description, color: 'success' })
}

function authErrorMessage(error: unknown): string {
  const message = error instanceof Error
    ? error.message
    : typeof error === 'string'
      ? error
      : '请求失败，请稍后再试'
  const normalized = message.toLowerCase()

  if (normalized.includes('invalid login credentials')) return '邮箱或密码不正确'
  if (normalized.includes('email not confirmed')) return '邮箱还没有完成验证，请先打开验证邮件'
  if (normalized.includes('user already registered') || normalized.includes('already registered')) {
    return '这个邮箱已经注册，可以直接登录'
  }
  if (normalized.includes('signup') && normalized.includes('disabled')) return '当前不允许注册，请检查 Supabase Auth 配置'
  if (normalized.includes('captcha')) return '验证码校验失败，请刷新页面后再试'
  if (normalized.includes('rate limit') || normalized.includes('too many')) return '请求太频繁，请稍后再试'
  if (normalized.includes('fetch')) return '无法连接本地 Supabase，请确认 pnpm local 仍在运行'

  return message
}

function setAuthError(title: string, error: unknown): void {
  const description = authErrorMessage(error)
  authError.value = description
  authInfo.value = ''
  toast.add({ title, description, color: 'error' })
}

function validateEmail(): boolean {
  clearAuthMessage()
  const value = email.value.trim()
  if (!value) {
    authError.value = '请先填写邮箱'
    return false
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    authError.value = '请输入有效的邮箱地址'
    return false
  }
  return true
}

function validatePasswordAuth(): boolean {
  if (!validateEmail()) return false
  if (!passwordReady.value) {
    authError.value = '请先填写密码'
    return false
  }
  if (password.value.length < 6) {
    authError.value = '密码至少需要 6 位'
    return false
  }
  if (!captchaReady.value) {
    authError.value = captchaStatusText.value || '请先完成验证码'
    return false
  }
  return true
}

function validateMagicAuth(): boolean {
  if (!validateEmail()) return false
  if (!captchaReady.value) {
    authError.value = captchaStatusText.value || '请先完成验证码'
    return false
  }
  return true
}

function authRedirectTo(): string {
  return `${window.location.origin}/confirm`
}

async function signInPassword(): Promise<void> {
  if (!validatePasswordAuth()) return
  pendingAction.value = 'login'

  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.value.trim(),
      password: password.value,
      options: captchaOptions(),
    })

    if (error) {
      setAuthError('登录失败', error)
      return
    }

    await navigateTo('/projects')
  } catch (error) {
    setAuthError('登录失败', error)
  } finally {
    resetCaptcha()
    pendingAction.value = null
  }
}

async function signUpPassword(): Promise<void> {
  if (!validatePasswordAuth()) return
  pendingAction.value = 'signup'

  try {
    const { data, error } = await supabase.auth.signUp({
      email: email.value.trim(),
      password: password.value,
      options: {
        ...captchaOptions(),
        emailRedirectTo: authRedirectTo(),
      },
    })

    if (error) {
      setAuthError('注册失败', error)
      return
    }

    if (data.session) {
      setAuthInfo('注册成功', '注册成功，正在进入项目工作台')
      await navigateTo('/projects')
      return
    }

    setAuthInfo('注册成功', '注册成功，请打开邮箱中的验证链接后再登录')
  } catch (error) {
    setAuthError('注册失败', error)
  } finally {
    resetCaptcha()
    pendingAction.value = null
  }
}

async function signInMagic(): Promise<void> {
  if (!validateMagicAuth()) return
  pendingAction.value = 'magic'

  try {
    const { error } = await supabase.auth.signInWithOtp({
      email: email.value.trim(),
      options: {
        ...captchaOptions(),
        emailRedirectTo: authRedirectTo(),
      },
    })

    if (error) {
      setAuthError('发送失败', error)
      return
    }

    setAuthInfo('魔法链接已发送', '魔法链接已发送，请到邮箱中打开登录链接')
  } catch (error) {
    setAuthError('发送失败', error)
  } finally {
    resetCaptcha()
    pendingAction.value = null
  }
}

async function signInOAuth(provider: 'github' | 'google'): Promise<void> {
  clearAuthMessage()
  pendingAction.value = provider

  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: authRedirectTo() },
    })

    if (error) setAuthError('登录失败', error)
  } catch (error) {
    setAuthError('登录失败', error)
  } finally {
    pendingAction.value = null
  }
}
</script>

<template>
  <main class="elk-grid-surface min-h-screen overflow-hidden px-4 py-6 text-[#111820] sm:px-6 lg:px-8">
    <div class="mx-auto grid min-h-[calc(100vh-48px)] max-w-6xl items-center gap-5 lg:grid-cols-[1.05fr_0.95fr]">
      <section class="relative overflow-hidden rounded-lg border border-[#283746] bg-[#111820] p-6 text-white elk-panel-shadow sm:p-8">
        <div class="absolute inset-x-0 top-0 h-1 bg-[#f2b84b]" />
        <div class="flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="grid size-10 place-items-center rounded-md border border-white/15 bg-white/10 elk-mono text-sm font-semibold">
              EV
            </div>
            <div>
              <p class="elk-mono text-xs uppercase text-[#f2b84b]">
                elk-vinea
              </p>
              <h1 class="text-xl font-semibold tracking-normal">
                AI Coding Agent
              </h1>
            </div>
          </div>
          <UBadge color="warning" variant="soft" class="elk-mono">
            v1 shell
          </UBadge>
        </div>

        <div class="mt-14 max-w-xl">
          <p class="elk-mono text-xs uppercase text-[#9fb2b7]">
            session gate
          </p>
          <h2 class="mt-3 text-4xl font-semibold leading-tight sm:text-5xl">
            进入你的项目工作台
          </h2>
          <p class="mt-5 max-w-lg text-base leading-7 text-[#c4ced2]">
            登录后继续管理项目、打开三栏工作台，并把后续文件同步与 Agent 对话接入同一条工作流。
          </p>
        </div>

        <div class="mt-12 rounded-md border border-white/15 bg-white/[0.04] p-4">
          <div class="flex items-center gap-2 elk-mono text-xs text-[#91a4aa]">
            <span class="size-2 rounded-full bg-[#f2b84b]" />
            <span>workspace shell</span>
          </div>
          <div class="mt-4 grid gap-2 text-sm text-[#dce4e5] sm:grid-cols-3">
            <div class="rounded-md border border-white/10 bg-black/15 p-3">
              <p class="elk-mono text-[11px] uppercase text-[#91a4aa]">
                auth
              </p>
              <p class="mt-2 font-medium">
                Supabase
              </p>
            </div>
            <div class="rounded-md border border-white/10 bg-black/15 p-3">
              <p class="elk-mono text-[11px] uppercase text-[#91a4aa]">
                layout
              </p>
              <p class="mt-2 font-medium">
                三栏工作台
              </p>
            </div>
            <div class="rounded-md border border-white/10 bg-black/15 p-3">
              <p class="elk-mono text-[11px] uppercase text-[#91a4aa]">
                editor
              </p>
              <p class="mt-2 font-medium">
                Monaco
              </p>
            </div>
          </div>
        </div>
      </section>

      <section class="rounded-lg border border-[#c8d2d2] bg-white/90 p-5 elk-panel-shadow sm:p-7">
        <div class="mb-6">
          <p class="elk-mono text-xs uppercase text-[#0f766e]">
            secure access
          </p>
          <h2 class="mt-2 text-2xl font-semibold">
            登录 / 注册
          </h2>
        </div>

        <form class="space-y-4" @submit.prevent="signInPassword">
          <UInput
            v-model="email"
            icon="i-lucide-mail"
            placeholder="邮箱"
            type="email"
            size="xl"
            class="w-full"
            autocomplete="email"
          />
          <UInput
            v-model="password"
            icon="i-lucide-lock"
            placeholder="密码"
            type="password"
            size="xl"
            class="w-full"
            autocomplete="current-password"
          />

          <div v-if="captchaEnabled" class="rounded-md border border-[#d6dddd] bg-[#f7f9f8] p-3">
            <div id="cf-turnstile" class="min-h-8" />
            <p
              v-if="captchaStatusText"
              class="mt-2 text-sm text-[#b45309]"
            >
              {{ captchaStatusText }}
            </p>
          </div>
          <p v-else class="rounded-md border border-[#d6dddd] bg-[#f7f9f8] px-3 py-2 text-sm text-[#64727f]">
            本地验证码已关闭，可以直接登录或注册
          </p>

          <p
            v-if="authError"
            class="rounded-md border border-[#fecaca] bg-[#fff1f2] px-3 py-2 text-sm text-[#b91c1c]"
            aria-live="polite"
          >
            {{ authError }}
          </p>
          <p
            v-else-if="authInfo"
            class="rounded-md border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-2 text-sm text-[#166534]"
            aria-live="polite"
          >
            {{ authInfo }}
          </p>

          <div class="grid gap-2 sm:grid-cols-2">
            <UButton
              type="submit"
              icon="i-lucide-log-in"
              size="xl"
              class="justify-center"
              :loading="pendingAction === 'login'"
              :disabled="authBusy"
            >
              登录
            </UButton>
            <UButton
              type="button"
              icon="i-lucide-user-plus"
              size="xl"
              color="neutral"
              variant="soft"
              class="justify-center"
              :loading="pendingAction === 'signup'"
              :disabled="authBusy"
              @click="signUpPassword"
            >
              注册
            </UButton>
          </div>

          <UButton
            type="button"
            block
            icon="i-lucide-send"
            size="lg"
            color="neutral"
            variant="ghost"
            :loading="pendingAction === 'magic'"
            :disabled="authBusy"
            @click="signInMagic"
          >
            发送邮箱魔法链接
          </UButton>
        </form>

        <USeparator label="或" class="my-6" />

        <div class="grid gap-2 sm:grid-cols-2">
          <UButton
            icon="i-lucide-github"
            size="lg"
            color="neutral"
            variant="outline"
            class="justify-center"
            :loading="pendingAction === 'github'"
            :disabled="authBusy"
            @click="signInOAuth('github')"
          >
            GitHub 登录
          </UButton>
          <UButton
            icon="i-lucide-chrome"
            size="lg"
            color="neutral"
            variant="outline"
            class="justify-center"
            :loading="pendingAction === 'google'"
            :disabled="authBusy"
            @click="signInOAuth('google')"
          >
            Google 登录
          </UButton>
        </div>
      </section>
    </div>
  </main>
</template>
