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
  <div class="min-h-screen flex items-center justify-center">
    <p>正在登录...</p>
  </div>
</template>
