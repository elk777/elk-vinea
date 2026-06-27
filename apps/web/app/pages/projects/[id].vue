<script setup lang="ts">
import type { Project } from '@elk/shared-schema'

const route = useRoute()
const store = useWorkspaceStore()
const projectId = computed(() => String(route.params.id))
const { data } = await useAsyncData(
  () => `project-${projectId.value}`,
  () => $fetch<Project>(`/api/projects/${projectId.value}`),
)

watch(
  data,
  (project) => {
    if (project) store.setProject(project)
  },
  { immediate: true },
)
</script>

<template>
  <main class="grid h-screen grid-cols-[280px_minmax(0,1fr)_minmax(0,1fr)] divide-x divide-gray-200 bg-white text-gray-950">
    <WorkspaceFileTree />
    <WorkspaceChatPanel />
    <WorkspacePreview />
  </main>
</template>
