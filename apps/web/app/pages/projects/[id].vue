<script setup lang="ts">
import type { Project } from '@elk/shared-schema'
import type { FileSystemTree } from '@elk/webcontainer-runtime'

const route = useRoute()
const store = useWorkspaceStore()
const { loadProject, startPreview } = useWebContainer()
const projectId = computed(() => String(route.params.id))
const { data } = await useAsyncData(
  () => `project-${projectId.value}`,
  () => $fetch<Project>(`/api/projects/${projectId.value}`),
)
const projectName = computed(() => data.value?.name ?? '工作台')
const bootError = shallowRef<string | null>(null)

const SMOKE_TREE: FileSystemTree = {
  'package.json': {
    file: {
      contents: JSON.stringify({
        name: 'elk-smoke',
        type: 'module',
        scripts: { dev: 'node server.mjs' },
      }, null, 2),
    },
  },
  'server.mjs': {
    file: {
      contents: [
        "import http from 'node:http'",
        "http.createServer((_, res) => res.end('<h1>WebContainer OK</h1>')).listen(3000)",
      ].join('\n'),
    },
  },
}

watch(
  data,
  (project) => {
    if (project) store.setProject(project)
  },
  { immediate: true },
)

onMounted(async () => {
  try {
    await loadProject(SMOKE_TREE, [])
    await startPreview('npm run dev')
  } catch (error) {
    bootError.value = error instanceof Error ? error.message : String(error)
  }
})
</script>

<template>
  <main class="flex h-screen flex-col bg-[#111820] text-[#111820]">
    <header class="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 text-white">
      <div class="flex min-w-0 items-center gap-3">
        <UButton icon="i-lucide-arrow-left" size="sm" color="neutral" variant="ghost" to="/projects" />
        <div class="min-w-0">
          <p class="elk-mono text-[11px] uppercase text-[#f2b84b]">
            workspace
          </p>
          <h1 class="truncate text-sm font-semibold">
            {{ projectName }}
          </h1>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UBadge color="warning" variant="soft" class="elk-mono">
          shell
        </UBadge>
        <UBadge v-if="bootError" color="error" variant="soft" class="elk-mono">
          boot error
        </UBadge>
        <UBadge color="neutral" variant="soft" class="elk-mono">
          v{{ data?.current_version ?? 0 }}
        </UBadge>
      </div>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-[300px_minmax(360px,1fr)_minmax(360px,1fr)] overflow-x-auto">
      <WorkspaceFileTree />
      <WorkspaceChatPanel />
      <WorkspacePreview />
    </div>
  </main>
</template>
