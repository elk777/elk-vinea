<script setup lang="ts">
const user = useSupabaseUser()
const primaryTarget = computed(() => (user.value ? '/projects' : '/login'))
const primaryLabel = computed(() => (user.value ? '打开项目' : '登录继续'))
</script>

<template>
  <main class="elk-grid-surface min-h-screen px-4 py-6 text-[#111820] sm:px-6 lg:px-8">
    <section class="mx-auto flex min-h-[calc(100vh-48px)] max-w-6xl flex-col justify-between rounded-lg border border-[#c9d3d3] bg-white/106 p-5 elk-panel-shadow sm:p-8">
      <header class="flex items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <div class="grid size-10 place-items-center rounded-md bg-[#111820] text-white elk-mono text-sm font-semibold">
            EV
          </div>
          <div>
            <p class="elk-mono text-xs uppercase text-[#0f766e]">
              elk-vinea
            </p>
            <h1 class="text-lg font-semibold">
              AI Coding Agent
            </h1>
          </div>
        </div>
        <UButton color="neutral" variant="ghost" icon="i-lucide-log-in" :to="primaryTarget">
          {{ primaryLabel }}
        </UButton>
      </header>

      <div class="grid flex-1 items-center gap-8 py-12 lg:grid-cols-[0.95fr_1.05fr]">
        <div>
          <p class="elk-mono text-xs uppercase text-[#0f766e]">
            workspace shell
          </p>
          <h2 class="mt-4 max-w-2xl text-4xl font-semibold leading-tight sm:text-6xl">
            把项目、对话、预览放进同一个工作面
          </h2>
          <p class="mt-5 max-w-xl text-base leading-7 text-[#64727f]">
            当前 v1 工作台已经具备项目列表、三栏布局、Monaco 文件面板和预览骨架。
          </p>
          <div class="mt-8 flex flex-col gap-3 sm:flex-row">
            <UButton size="xl" icon="i-lucide-folder-open" :to="primaryTarget">
              {{ primaryLabel }}
            </UButton>
            <UButton size="xl" color="neutral" variant="outline" icon="i-lucide-shield-check" to="/login">
              账户入口
            </UButton>
          </div>
        </div>

        <div class="overflow-hidden rounded-lg border border-[#1f2b36] bg-[#111820] text-white shadow-2xl">
          <div class="flex h-11 items-center gap-2 border-b border-white/10 px-4">
            <span class="size-2.5 rounded-full bg-[#f2b84b]" />
            <span class="size-2.5 rounded-full bg-[#0f766e]" />
            <span class="size-2.5 rounded-full bg-[#64727f]" />
            <span class="ml-3 elk-mono text-xs text-[#9fb2b7]">/projects/:id</span>
          </div>
          <div class="grid min-h-80 grid-cols-[150px_1fr_1fr] text-sm">
            <div class="border-r border-white/10 bg-white/[0.03] p-4">
              <p class="elk-mono text-xs uppercase text-[#f2b84b]">
                files
              </p>
              <div class="mt-5 space-y-3 text-[#c4ced2]">
                <p>app.vue</p>
                <p>server/api</p>
                <p>preview</p>
              </div>
            </div>
            <div class="border-r border-white/10 p-4">
              <p class="elk-mono text-xs uppercase text-[#f2b84b]">
                chat
              </p>
              <div class="mt-5 rounded-md bg-white/10 p-3 text-[#dce4e5]">
                继续构建项目工作流
              </div>
            </div>
            <div class="bg-[#e8eeee] p-4 text-[#111820]">
              <p class="elk-mono text-xs uppercase text-[#0f766e]">
                preview
              </p>
              <div class="mt-5 h-36 rounded-md border border-[#c9d3d3] bg-white" />
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>
