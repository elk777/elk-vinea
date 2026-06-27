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
const noCaptcha = computed(() => !captchaToken.value)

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
  const api = turnstile()
  if (!api) {
    setTimeout(render, 200)
    return
  }

  widgetId = api.render('#cf-turnstile', {
    sitekey: config.public.turnstileSiteKey,
    callback: (token: string) => {
      captchaToken.value = token
    },
    'expired-callback': () => {
      captchaToken.value = ''
    },
  })
})

function resetCaptcha(): void {
  turnstile()?.reset(widgetId)
  captchaToken.value = ''
}

async function signInPassword(): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.value,
    password: password.value,
    options: { captchaToken: captchaToken.value },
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
    options: { captchaToken: captchaToken.value },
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
    options: { captchaToken: captchaToken.value },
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
  <div class="min-h-screen flex items-center justify-center">
    <UCard class="w-96">
      <template #header>
        <h2 class="font-semibold">登录 / 注册</h2>
      </template>

      <div class="space-y-3">
        <UInput v-model="email" placeholder="邮箱" type="email" />
        <UInput v-model="password" placeholder="密码" type="password" />
        <div id="cf-turnstile" />
        <div class="flex gap-2">
          <UButton block :disabled="noCaptcha" @click="signInPassword">
            登录
          </UButton>
          <UButton block variant="soft" :disabled="noCaptcha" @click="signUpPassword">
            注册
          </UButton>
        </div>
        <UButton block variant="ghost" :disabled="noCaptcha" @click="signInMagic">
          邮箱魔法链接
        </UButton>
        <USeparator label="或" />
        <UButton block @click="signInOAuth('github')">
          GitHub 登录
        </UButton>
        <UButton block @click="signInOAuth('google')">
          Google 登录
        </UButton>
      </div>
    </UCard>
  </div>
</template>
