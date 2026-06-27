<script setup lang="ts">
const user = useSupabaseUser()
</script>

<template>
  <div class="min-h-screen flex flex-col items-center justify-center gap-4">
    <h1 class="text-3xl font-bold">elk-vinea · AI Coding Agent</h1>
    <UButton :to="user ? '/projects' : '/login'" size="lg">
      {{ user ? '进入工作台' : '登录 / 注册' }}
    </UButton>
  </div>
</template>
