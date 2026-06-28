<script setup lang="ts">
interface TurnstileApi {
  render: (el: string, opts: Record<string, unknown>) => string
  reset: (id?: string) => void
}

interface PublicSupabaseConfig {
  url?: string
  key?: string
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
const supabaseConfig = computed(() => (config.public.supabase ?? {}) as PublicSupabaseConfig)
const authConfigured = computed(() => {
  const url = String(supabaseConfig.value.url ?? '').trim()
  const key = String(supabaseConfig.value.key ?? '').trim()
  return url.length > 0 && key.length > 0 && !key.startsWith('<')
})
const turnstileSiteKey = computed(() => String(config.public.turnstileSiteKey ?? '').trim())
const captchaEnabled = computed(() => turnstileSiteKey.value.length > 0)
const passwordReady = computed(() => password.value.length > 0)
const captchaReady = computed(() => !captchaEnabled.value || captchaToken.value.length > 0)
const authBusy = computed(() => pendingAction.value != null)
const authConfigText = computed(() => (
  authConfigured.value ? '' : 'Supabase 环境变量未配置，请先执行 pnpm local 后刷新页面'
))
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
  if (normalized.includes('invalid api key') || normalized.includes('apikey')) return 'Supabase key 无效，请重新执行 pnpm local 同步本地配置'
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
  if (!authConfigured.value) {
    authError.value = authConfigText.value
    return false
  }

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
  <main class="relative min-h-screen overflow-hidden bg-[#f2d6b8] text-[#2b2018]">
    <VineaBackdrop />

    <div class="relative mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      <header class="flex h-16 items-center justify-between px-1 sm:px-2">
        <VineaLogo />

        <UButton
          color="neutral"
          variant="ghost"
          icon="i-lucide-home"
          class="rounded-[10px] text-[#8e624f] hover:text-[#8f4e39]"
          to="/"
        >
          首页
        </UButton>
      </header>

      <section class="grid flex-1 items-center gap-10 py-16 lg:grid-cols-[0.92fr_0.78fr]">
        <div class="max-w-2xl">
          <p class="text-sm font-medium text-[#5f8d66]">
            Vinea
          </p>
          <h1 class="mt-5 text-4xl font-semibold leading-tight tracking-normal text-[#974f3a] sm:text-5xl lg:text-6xl">
            登录后继续让一句话长出整个项目
          </h1>
          <p class="mt-5 max-w-xl text-base leading-7 text-[#7f7166] sm:text-lg">
            项目、模型配置和生成记录会保存在你的工作台里。
          </p>

          <div class="mt-10 grid gap-4 sm:grid-cols-3">
            <div class="rounded-[10px] border border-white/70 bg-white/55 p-5 shadow-[0_12px_30px_rgba(93,63,45,0.12)] backdrop-blur-md">
              <div class="flex items-center gap-2 text-sm font-medium text-[#5f8d66]">
                <span class="size-2 rounded-full bg-[#5f8d66]" />
                Auth
              </div>
              <p class="mt-3 text-sm leading-6 text-[#5e4a3f]">
                Supabase 会话
              </p>
            </div>
            <div class="rounded-[10px] border border-white/70 bg-white/55 p-5 shadow-[0_12px_30px_rgba(93,63,45,0.12)] backdrop-blur-md">
              <div class="flex items-center gap-2 text-sm font-medium text-[#974f3a]">
                <span class="size-2 rounded-full bg-[#974f3a]" />
                BYOK
              </div>
              <p class="mt-3 text-sm leading-6 text-[#5e4a3f]">
                自有模型密钥
              </p>
            </div>
            <div class="rounded-[10px] border border-white/70 bg-white/55 p-5 shadow-[0_12px_30px_rgba(93,63,45,0.12)] backdrop-blur-md">
              <div class="flex items-center gap-2 text-sm font-medium text-[#b66b50]">
                <span class="size-2 rounded-full bg-[#b66b50]" />
                Sync
              </div>
              <p class="mt-3 text-sm leading-6 text-[#5e4a3f]">
                项目快照恢复
              </p>
            </div>
          </div>
        </div>

        <section class="rounded-[12px] border border-white/70 bg-white/75 p-6 shadow-[0_24px_60px_rgba(93,63,45,0.18)] backdrop-blur-md sm:p-7">
          <div class="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 class="text-2xl font-semibold tracking-normal text-[#974f3a]">
                登录 / 注册
              </h2>
              <p class="mt-2 text-sm text-[#7f7166]">
                继续进入 Vinea 工作台。
              </p>
            </div>
            <span class="hidden items-center gap-2 text-xs text-[#5f8d66] sm:flex">
              <span class="size-2 rounded-full bg-[#5f8d66]" />
              安全入口
            </span>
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

            <div v-if="captchaEnabled" class="rounded-[8px] border border-[#dfd3c7] bg-[#fff8ef]/80 p-3">
              <div id="cf-turnstile" class="min-h-8" />
              <p
                v-if="captchaStatusText"
                class="mt-2 text-sm text-[#b45309]"
              >
                {{ captchaStatusText }}
              </p>
            </div>
            <p v-else class="rounded-[8px] border border-[#dfd3c7] bg-[#fff8ef]/80 px-3 py-2 text-sm text-[#7f7166]">
              本地验证码已关闭，可以直接登录或注册
            </p>
            <p
              v-if="authConfigText"
              class="rounded-[8px] border border-[#fed7aa] bg-[#fff7ed] px-3 py-2 text-sm text-[#9a3412]"
              aria-live="polite"
            >
              {{ authConfigText }}
            </p>

            <p
              v-if="authError"
              class="rounded-[8px] border border-[#fecaca] bg-[#fff1f2] px-3 py-2 text-sm text-[#b91c1c]"
              aria-live="polite"
            >
              {{ authError }}
            </p>
            <p
              v-else-if="authInfo"
              class="rounded-[8px] border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-2 text-sm text-[#166534]"
              aria-live="polite"
            >
              {{ authInfo }}
            </p>

            <div class="grid gap-2 sm:grid-cols-2">
              <UButton
                type="submit"
                icon="i-lucide-log-in"
                size="xl"
                class="justify-center rounded-[10px] bg-[#5f8d66] text-white shadow-[0_12px_24px_rgba(68,105,73,0.2)] hover:bg-[#527f59]"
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
                variant="outline"
                class="justify-center rounded-[10px] border-[#dfd3c7] text-[#5e4a3f] hover:text-[#8f4e39]"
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
              class="rounded-[10px] text-[#5e4a3f] hover:text-[#8f4e39]"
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
              class="justify-center rounded-[10px] border-[#dfd3c7] text-[#5e4a3f] hover:text-[#8f4e39]"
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
              class="justify-center rounded-[10px] border-[#dfd3c7] text-[#5e4a3f] hover:text-[#8f4e39]"
              :loading="pendingAction === 'google'"
              :disabled="authBusy"
              @click="signInOAuth('google')"
            >
              Google 登录
            </UButton>
          </div>
        </section>
      </section>
    </div>
  </main>
</template>
