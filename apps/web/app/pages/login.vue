<script setup lang="ts">
import { enterpriseEmailValidationError } from '../utils/enterpriseEmail'

interface TurnstileApi {
  render: (el: string, opts: Record<string, unknown>) => string
  reset: (id?: string) => void
}

interface PublicSupabaseConfig {
  url?: string
  key?: string
}

type AuthMode = 'login' | 'signup'
type AuthAction = 'send-login-code' | 'send-signup-code' | 'verify-login' | 'verify-signup' | 'github' | 'google'
type CaptchaState = 'idle' | 'loading' | 'ready' | 'failed'
type OAuthProvider = 'github' | 'google'

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const config = useRuntimeConfig()
const toast = useToast()

const activeMode = shallowRef<AuthMode>('login')
const loginEmail = shallowRef('')
const loginOtp = shallowRef('')
const loginCodeSent = shallowRef(false)
const signupEmail = shallowRef('')
const signupName = shallowRef('')
const signupOtp = shallowRef('')
const signupCodeSent = shallowRef(false)
const captchaToken = shallowRef('')
const captchaState = shallowRef<CaptchaState>('idle')
const pendingAction = shallowRef<AuthAction | null>(null)
const authError = shallowRef('')
const authInfo = shallowRef('')
const resendSeconds = shallowRef(0)
const isLocalDev = shallowRef(false)

const supabaseConfig = computed(() => (config.public.supabase ?? {}) as PublicSupabaseConfig)
const authConfigured = computed(() => {
  const url = String(supabaseConfig.value.url ?? '').trim()
  const key = String(supabaseConfig.value.key ?? '').trim()
  return url.length > 0 && key.length > 0 && !key.startsWith('<')
})
const turnstileSiteKey = computed(() => String(config.public.turnstileSiteKey ?? '').trim())
const captchaEnabled = computed(() => turnstileSiteKey.value.length > 0)
const captchaReady = computed(() => !captchaEnabled.value || captchaToken.value.length > 0)
const authBusy = computed(() => pendingAction.value != null)
const currentEmail = computed(() => activeMode.value === 'login' ? loginEmail.value : signupEmail.value)
const currentOtp = computed(() => activeMode.value === 'login' ? loginOtp.value : signupOtp.value)
const currentCodeSent = computed(() => activeMode.value === 'login' ? loginCodeSent.value : signupCodeSent.value)
const isLoginMode = computed(() => activeMode.value === 'login')
const primaryActionLabel = computed(() => isLoginMode.value ? '验证并登录' : '完成注册')
const sendActionLabel = computed(() => {
  if (resendSeconds.value > 0) return `${resendSeconds.value}s`
  return currentCodeSent.value ? '重新发送' : '发送验证码'
})
const authConfigText = computed(() => (
  authConfigured.value ? '' : 'Supabase 环境变量未配置，请先执行 pnpm local 后刷新页面'
))
const captchaStatusText = computed(() => {
  if (!captchaEnabled.value) return '本地验证码未配置，请重新执行 pnpm local'
  if (captchaState.value === 'failed') return '验证码加载失败，请刷新页面后再试'
  if (captchaState.value === 'loading') return '验证码正在加载'
  if (!captchaToken.value) return '请先完成人机验证'
  return ''
})
const oauthEnabled = computed<Record<OAuthProvider, boolean>>(() => ({
  github: readBoolean(config.public.authGithubEnabled),
  google: readBoolean(config.public.authGoogleEnabled),
}))
const oauthHintText = computed(() => {
  const missing = [
    oauthEnabled.value.github ? '' : 'GitHub',
    oauthEnabled.value.google ? '' : 'Google',
  ].filter(Boolean)

  if (missing.length === 0) return ''
  return `${missing.join(' / ')} 登录未配置 client id / secret`
})

let widgetId: string | undefined
let resendTimer: number | undefined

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

function readBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value !== 'string') return false
  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase())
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
  isLocalDev.value = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  renderTurnstile()
})

onBeforeUnmount(() => {
  if (resendTimer) window.clearInterval(resendTimer)
})

watch(
  user,
  async (value) => {
    if (value) await navigateTo('/projects')
  },
  { immediate: true },
)

watch([activeMode, loginEmail, loginOtp, signupEmail, signupName, signupOtp], () => {
  if (authError.value || authInfo.value) clearAuthMessage()
})

function setMode(mode: AuthMode): void {
  activeMode.value = mode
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

  if (normalized.includes('captcha')) return '验证码校验失败，请刷新页面后再试'
  if (normalized.includes('otp') || normalized.includes('token')) return '邮箱验证码不正确或已过期，请重新获取'
  if (normalized.includes('user not found')) return '这个邮箱还没有注册，请先注册账号'
  if (normalized.includes('already registered') || normalized.includes('already been registered')) {
    return '这个邮箱已经注册，可以直接登录'
  }
  if (normalized.includes('signup') && normalized.includes('disabled')) return '当前不允许注册，请检查 Supabase Auth 配置'
  if (normalized.includes('provider') && normalized.includes('disabled')) return '第三方登录未配置，请先填写 OAuth client id / secret'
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

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, 40)
}

function normalizeOtp(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6)
}

function validateEmail(value: string): boolean {
  if (!authConfigured.value) {
    authError.value = authConfigText.value
    return false
  }

  const error = enterpriseEmailValidationError(value)
  if (error) {
    authError.value = error
    return false
  }
  return true
}

function validateCaptcha(): boolean {
  if (captchaReady.value) return true
  authError.value = captchaStatusText.value || '请先完成人机验证'
  return false
}

function validateSendCode(mode: AuthMode): boolean {
  clearAuthMessage()
  const email = normalizeEmail(mode === 'login' ? loginEmail.value : signupEmail.value)
  if (!validateEmail(email)) return false

  if (mode === 'signup') {
    const name = normalizeName(signupName.value)
    if (name.length < 2) {
      authError.value = '请填写至少 2 个字符的用户名'
      return false
    }
  }

  return validateCaptcha()
}

function validateVerify(mode: AuthMode): boolean {
  clearAuthMessage()
  const email = normalizeEmail(mode === 'login' ? loginEmail.value : signupEmail.value)
  const otp = normalizeOtp(mode === 'login' ? loginOtp.value : signupOtp.value)
  if (!validateEmail(email)) return false
  if (!currentCodeSent.value) {
    authError.value = '请先发送邮箱验证码'
    return false
  }
  if (!/^\d{6}$/.test(otp)) {
    authError.value = '请输入 6 位邮箱验证码'
    return false
  }
  return validateCaptcha()
}

function captchaOptions(): { captchaToken?: string } {
  return captchaEnabled.value ? { captchaToken: captchaToken.value } : {}
}

function resetCaptcha(): void {
  if (!captchaEnabled.value) return

  try {
    turnstile()?.reset(widgetId)
  } catch {
    captchaState.value = 'failed'
  }
  captchaToken.value = ''
}

function startResendCountdown(): void {
  resendSeconds.value = 60
  if (resendTimer) window.clearInterval(resendTimer)

  resendTimer = window.setInterval(() => {
    resendSeconds.value = Math.max(0, resendSeconds.value - 1)
    if (resendSeconds.value === 0 && resendTimer) {
      window.clearInterval(resendTimer)
      resendTimer = undefined
    }
  }, 1000)
}

function authRedirectTo(): string {
  return `${window.location.origin}/confirm`
}

async function sendEmailCode(mode: AuthMode): Promise<void> {
  if (resendSeconds.value > 0 || !validateSendCode(mode)) return

  const email = normalizeEmail(mode === 'login' ? loginEmail.value : signupEmail.value)
  const displayName = normalizeName(signupName.value)
  pendingAction.value = mode === 'login' ? 'send-login-code' : 'send-signup-code'

  try {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        ...captchaOptions(),
        emailRedirectTo: authRedirectTo(),
        shouldCreateUser: mode === 'signup',
        data: mode === 'signup'
          ? {
              full_name: displayName,
              name: displayName,
              display_name: displayName,
            }
          : undefined,
      },
    })

    if (error) {
      setAuthError('发送失败', error)
      return
    }

    if (mode === 'login') loginCodeSent.value = true
    else signupCodeSent.value = true

    startResendCountdown()
    setAuthInfo('验证码已发送', `请查看 ${email} 收到的 6 位验证码。`)
  } catch (error) {
    setAuthError('发送失败', error)
  } finally {
    resetCaptcha()
    pendingAction.value = null
  }
}

async function verifyEmailCode(mode: AuthMode): Promise<void> {
  if (!validateVerify(mode)) return

  const email = normalizeEmail(mode === 'login' ? loginEmail.value : signupEmail.value)
  const token = normalizeOtp(mode === 'login' ? loginOtp.value : signupOtp.value)
  pendingAction.value = mode === 'login' ? 'verify-login' : 'verify-signup'

  try {
    const { error } = await supabase.auth.verifyOtp({
      email,
      token,
      type: 'email',
      options: {
        ...captchaOptions(),
        redirectTo: authRedirectTo(),
      },
    })

    if (error) {
      setAuthError(mode === 'login' ? '登录失败' : '注册失败', error)
      return
    }

    if (mode === 'signup') {
      const displayName = normalizeName(signupName.value)
      const { error: updateError } = await supabase.auth.updateUser({
        data: {
          full_name: displayName,
          name: displayName,
          display_name: displayName,
        },
      })
      if (updateError) {
        toast.add({
          title: '用户名保存失败',
          description: authErrorMessage(updateError),
          color: 'warning',
        })
      }
    }

    setAuthInfo(mode === 'login' ? '登录成功' : '注册成功', '正在进入项目工作台')
    await navigateTo('/projects')
  } catch (error) {
    setAuthError(mode === 'login' ? '登录失败' : '注册失败', error)
  } finally {
    resetCaptcha()
    pendingAction.value = null
  }
}

async function signInOAuth(provider: OAuthProvider): Promise<void> {
  clearAuthMessage()
  if (!oauthEnabled.value[provider]) {
    const providerLabel = provider === 'github' ? 'GitHub' : 'Google'
    authError.value = `${providerLabel} 登录未配置，请先在本地环境写入 OAuth client id / secret`
    return
  }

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

      <section class="grid flex-1 items-center gap-10 py-12 lg:grid-cols-[0.9fr_0.78fr] lg:py-16">
        <div class="max-w-2xl">
          <p class="text-sm font-medium text-[#5f8d66]">
            Vinea secure access
          </p>
          <h1 class="mt-5 text-4xl font-semibold leading-tight tracking-normal text-[#974f3a] sm:text-5xl lg:text-6xl">
            用邮箱验证码进入你的工作台
          </h1>
          <p class="mt-5 max-w-xl text-base leading-7 text-[#7f7166] sm:text-lg">
            注册只需要邮箱、用户名和 6 位验证码；项目、模型配置和生成记录会保存在当前账户里。
          </p>

          <div class="mt-10 grid gap-4 sm:grid-cols-3">
            <div class="rounded-[10px] border border-white/70 bg-white/55 p-5 shadow-[0_12px_30px_rgba(93,63,45,0.12)] backdrop-blur-md">
              <div class="flex items-center gap-2 text-sm font-medium text-[#5f8d66]">
                <span class="size-2 rounded-full bg-[#5f8d66]" />
                Email OTP
              </div>
              <p class="mt-3 text-sm leading-6 text-[#5e4a3f]">
                邮箱验证码
              </p>
            </div>
            <div class="rounded-[10px] border border-white/70 bg-white/55 p-5 shadow-[0_12px_30px_rgba(93,63,45,0.12)] backdrop-blur-md">
              <div class="flex items-center gap-2 text-sm font-medium text-[#974f3a]">
                <span class="size-2 rounded-full bg-[#974f3a]" />
                OAuth
              </div>
              <p class="mt-3 text-sm leading-6 text-[#5e4a3f]">
                GitHub / Google
              </p>
            </div>
            <div class="rounded-[10px] border border-white/70 bg-white/55 p-5 shadow-[0_12px_30px_rgba(93,63,45,0.12)] backdrop-blur-md">
              <div class="flex items-center gap-2 text-sm font-medium text-[#b66b50]">
                <span class="size-2 rounded-full bg-[#b66b50]" />
                Turnstile
              </div>
              <p class="mt-3 text-sm leading-6 text-[#5e4a3f]">
                本地测试验证
              </p>
            </div>
          </div>
        </div>

        <section class="min-w-0 rounded-[12px] border border-white/70 bg-white/75 p-6 shadow-[0_24px_60px_rgba(93,63,45,0.18)] backdrop-blur-md sm:p-7">
          <div class="mb-6 flex items-start justify-between gap-4">
            <div>
              <h2 class="text-2xl font-semibold tracking-normal text-[#974f3a]">
                邮箱安全入口
              </h2>
              <p class="mt-2 text-sm text-[#7f7166]">
                使用 6 位验证码注册或登录。
              </p>
            </div>
            <span class="hidden items-center gap-2 text-xs text-[#5f8d66] sm:flex">
              <span class="size-2 rounded-full bg-[#5f8d66]" />
              无密码
            </span>
          </div>

          <div class="grid grid-cols-2 gap-2 rounded-[12px] border border-[#eadbc9] bg-[#fff8ef]/70 p-1">
            <button
              type="button"
              class="h-11 rounded-[10px] text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6f9a72]"
              :class="activeMode === 'login'
                ? 'bg-[#5f8d66] text-white shadow-[0_10px_22px_rgba(68,105,73,0.18)]'
                : 'text-[#5e4a3f] hover:text-[#8f4e39]'"
              @click="setMode('login')"
            >
              邮箱登录
            </button>
            <button
              type="button"
              class="h-11 rounded-[10px] text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6f9a72]"
              :class="activeMode === 'signup'
                ? 'bg-[#5f8d66] text-white shadow-[0_10px_22px_rgba(68,105,73,0.18)]'
                : 'text-[#5e4a3f] hover:text-[#8f4e39]'"
              @click="setMode('signup')"
            >
              注册账号
            </button>
          </div>

          <form class="mt-5 space-y-4" @submit.prevent="verifyEmailCode(activeMode)">
            <UInput
              v-if="activeMode === 'login'"
              v-model="loginEmail"
              icon="i-lucide-mail"
              placeholder="企业邮箱"
              type="email"
              size="xl"
              class="w-full"
              autocomplete="email"
            />
            <UInput
              v-else
              v-model="signupEmail"
              icon="i-lucide-mail"
              placeholder="企业邮箱"
              type="email"
              size="xl"
              class="w-full"
              autocomplete="email"
            />
            <p class="flex items-center gap-2 rounded-[8px] border border-[#eadbc9] bg-[#fff8ef]/70 px-3 py-2 text-sm leading-5 text-[#7f7166]">
              <UIcon name="i-lucide-building-2" class="size-4 shrink-0 text-[#5f8d66]" />
              请使用公司域名邮箱，不支持 QQ、163、Gmail 等个人邮箱。
            </p>

            <UInput
              v-if="activeMode === 'signup'"
              v-model="signupName"
              icon="i-lucide-user-round"
              placeholder="用户名"
              type="text"
              size="xl"
              class="w-full"
              autocomplete="name"
              maxlength="40"
            />

            <div class="grid gap-2 sm:grid-cols-[1fr_auto]">
              <UInput
                v-if="activeMode === 'login'"
                v-model="loginOtp"
                icon="i-lucide-key-round"
                placeholder="6 位邮箱验证码"
                type="text"
                inputmode="numeric"
                size="xl"
                class="w-full"
                autocomplete="one-time-code"
                maxlength="6"
                @update:model-value="loginOtp = normalizeOtp(String($event ?? ''))"
              />
              <UInput
                v-else
                v-model="signupOtp"
                icon="i-lucide-key-round"
                placeholder="6 位邮箱验证码"
                type="text"
                inputmode="numeric"
                size="xl"
                class="w-full"
                autocomplete="one-time-code"
                maxlength="6"
                @update:model-value="signupOtp = normalizeOtp(String($event ?? ''))"
              />
              <UButton
                type="button"
                icon="i-lucide-mail-check"
                size="xl"
                color="neutral"
                variant="outline"
                class="justify-center rounded-[10px] border-[#dfd3c7] px-4 text-[#5e4a3f] hover:text-[#8f4e39] sm:min-w-36"
                :loading="pendingAction === `send-${activeMode}-code`"
                :disabled="authBusy || resendSeconds > 0"
                @click="sendEmailCode(activeMode)"
              >
                {{ sendActionLabel }}
              </UButton>
            </div>

            <div class="rounded-[8px] border border-[#dfd3c7] bg-[#fff8ef]/80 p-3">
              <div v-if="captchaEnabled" id="cf-turnstile" class="min-h-8" />
              <p
                v-if="captchaStatusText"
                class="text-sm text-[#b45309]"
                :class="{ 'mt-2': captchaEnabled }"
              >
                {{ captchaStatusText }}
              </p>
            </div>

            <p
              v-if="isLocalDev"
              class="rounded-[8px] border border-[#d7e8d5] bg-[#f4fbf2] px-3 py-2 text-sm text-[#4f7754]"
            >
              本地邮件验证码可在
              <a
                href="http://127.0.0.1:54324"
                target="_blank"
                rel="noreferrer"
                class="font-medium underline underline-offset-4"
              >
                Mailpit
              </a>
              查看。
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

            <UButton
              type="submit"
              icon="i-lucide-shield-check"
              size="xl"
              block
              class="justify-center rounded-[10px] bg-[#5f8d66] text-white shadow-[0_12px_24px_rgba(68,105,73,0.2)] hover:bg-[#527f59]"
              :loading="pendingAction === `verify-${activeMode}`"
              :disabled="authBusy"
            >
              {{ primaryActionLabel }}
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
          <p
            v-if="oauthHintText"
            class="mt-3 rounded-[8px] border border-[#eadbc9] bg-[#fff8ef]/80 px-3 py-2 text-sm text-[#7f7166]"
          >
            {{ oauthHintText }}
          </p>
        </section>
      </section>
    </div>
  </main>
</template>
