<script setup lang="ts">
const user = useSupabaseUser()

watch(
  user,
  async (value) => {
    if (value) await navigateTo('/projects')
  },
  { immediate: true },
)
</script>

<template>
  <main class="elk-grid-surface grid min-h-screen place-items-center px-4 text-[#111820]">
    <section class="w-full max-w-md rounded-lg border border-[#c9d3d3] bg-white/90 p-6 text-center elk-panel-shadow">
      <div class="mx-auto grid size-12 place-items-center rounded-md bg-[#111820] text-white">
        <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin" />
      </div>
      <p class="mt-5 elk-mono text-xs uppercase text-[#0f766e]">
        auth callback
      </p>
      <h1 class="mt-2 text-2xl font-semibold">
        正在登录
      </h1>
    </section>
  </main>
</template>
