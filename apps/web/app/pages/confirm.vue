<script setup lang="ts">
const user = useSupabaseUser()
const route = useRoute()

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const authError = computed(() => {
  const description = route.query.error_description ?? route.query.error
  const value = Array.isArray(description) ? description[0] : description
  return typeof value === 'string' ? safeDecode(value).trim() : ''
})

watch(
  user,
  async (value) => {
    if (value) await navigateTo('/projects')
  },
  { immediate: true },
)
</script>

<template>
  <main class="relative grid min-h-screen place-items-center overflow-hidden bg-[#f2d6b8] px-4 text-[#2b2018]">
    <VineaBackdrop />

    <section class="relative w-full max-w-md rounded-[12px] border border-white/70 bg-white/78 p-7 text-center shadow-[0_24px_60px_rgba(93,63,45,0.18)] backdrop-blur-md">
      <div class="mx-auto flex justify-center">
        <VineaLogo />
      </div>

      <div
        class="mx-auto mt-7 grid size-14 place-items-center rounded-[12px]"
        :class="authError ? 'bg-[#fff1f2] text-[#b91c1c]' : 'bg-[#edf4e8] text-[#5f8d66]'"
      >
        <UIcon
          :name="authError ? 'i-lucide-circle-alert' : 'i-lucide-loader-circle'"
          class="size-6"
          :class="{ 'animate-spin': !authError }"
        />
      </div>

      <h1 class="mt-5 text-3xl font-semibold tracking-normal text-[#974f3a]">
        {{ authError ? '登录未完成' : '正在登录' }}
      </h1>
      <p class="mt-3 text-sm leading-6 text-[#7f7166]">
        {{ authError || '正在确认邮箱验证码或第三方登录结果。' }}
      </p>

      <UButton
        v-if="authError"
        to="/login"
        icon="i-lucide-arrow-left"
        class="mt-6 rounded-[10px] bg-[#5f8d66] px-5 text-white hover:bg-[#527f59]"
      >
        返回登录
      </UButton>
    </section>
  </main>
</template>
