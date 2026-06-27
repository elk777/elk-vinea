<script setup lang="ts">
interface TurnstileApi {
  render: (el: string, opts: Record<string, unknown>) => string
  reset: (id?: string) => void
}

const supabase = useSupabaseClient()
const config = useRuntimeConfig()
const email = shallowRef('')
const password = shallowRef('')
const captchaToken = shallowRef('')
const toast = useToast()
const turnstileSiteKey = computed(() => config.public.turnstileSiteKey.trim())
const captchaEnabled = computed(() => turnstileSiteKey.value.length > 0)
const authDisabled = computed(() => captchaEnabled.value && !captchaToken.value)

let widgetId: string | undefined

useHead({
  script: [
    {
      src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
      async: true,
      defer: true,
    },
  ],
})

function turnstile(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile
}

onMounted(function render(): void {
  if (!captchaEnabled.value) return

  const api = turnstile()
  if (!api) {
    setTimeout(render, 200)
    return
  }

  widgetId = api.render('#cf-turnstile', {
    sitekey: turnstileSiteKey.value,
    callback: (token: string) => {
      captchaToken.value = token
    },
    'expired-callback': () => {
      captchaToken.value = ''
    },
  })
})

function resetCaptcha(): void {
  if (!captchaEnabled.value) return

  turnstile()?.reset(widgetId)
  captchaToken.value = ''
}

function captchaOptions(): { captchaToken?: string } {
  return captchaEnabled.value ? { captchaToken: captchaToken.value } : {}
}

async function signInPassword(): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.value,
    password: password.value,
    options: captchaOptions(),
  })

  resetCaptcha()
  if (error) {
    toast.add({ title: '登录失败', description: error.message, color: 'error' })
    return
  }

  await navigateTo('/projects')
}

async function signUpPassword(): Promise<void> {
  const { error } = await supabase.auth.signUp({
    email: email.value,
    password: password.value,
    options: captchaOptions(),
  })

  resetCaptcha()
  toast.add(
    error
      ? { title: '注册失败', description: error.message, color: 'error' }
      : { title: '验证邮件已发送', color: 'success' },
  )
}

async function signInMagic(): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.value,
    options: captchaOptions(),
  })

  resetCaptcha()
  toast.add(
    error
      ? { title: '发送失败', description: error.message, color: 'error' }
      : { title: '魔法链接已发送', color: 'success' },
  )
}

async function signInOAuth(provider: 'github' | 'google'): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}/confirm` },
  })

  if (error) {
    toast.add({ title: '登录失败', description: error.message, color: 'error' })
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
            <div id="cf-turnstile" />
          </div>
          <p v-else class="rounded-md border border-[#d6dddd] bg-[#f7f9f8] px-3 py-2 text-sm text-[#64727f]">
            本地验证码未启用
          </p>

          <div class="grid gap-2 sm:grid-cols-2">
            <UButton
              type="submit"
              icon="i-lucide-log-in"
              size="xl"
              class="justify-center"
              :disabled="authDisabled"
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
              :disabled="authDisabled"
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
            :disabled="authDisabled"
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
            @click="signInOAuth('google')"
          >
            Google 登录
          </UButton>
        </div>
      </section>
    </div>
  </main>
</template>
