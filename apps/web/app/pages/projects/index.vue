<script setup lang="ts">
import type { ProjectListItem } from '@elk/shared-schema'

const { list, create } = useProjectsApi()
const toast = useToast()
const newName = shallowRef('')
const creating = shallowRef(false)
const {
  data,
  error,
  pending,
  refresh,
} = await useAsyncData('projects', () => list())

const projects = computed<ProjectListItem[]>(() => data.value?.projects ?? [])
const canCreate = computed(() => newName.value.trim().length > 0 && !creating.value)

async function onCreate(): Promise<void> {
  const name = newName.value.trim()
  if (!name || creating.value) return

  creating.value = true
  try {
    const { id } = await create({ name })
    await navigateTo(`/projects/${id}`)
  } catch (createError) {
    toast.add({
      title: '创建失败',
      description: createError instanceof Error ? createError.message : '请稍后重试',
      color: 'error',
    })
  } finally {
    creating.value = false
  }
}

async function openProject(project: ProjectListItem): Promise<void> {
  await navigateTo(`/projects/${project.id}`)
}
</script>

<template>
  <main class="min-h-screen bg-gray-50 text-gray-950">
    <div class="mx-auto flex min-h-screen max-w-5xl flex-col gap-5 px-4 py-5 sm:px-6">
      <header class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-semibold">
          项目
        </h1>
        <UButton icon="i-lucide-home" variant="ghost" color="neutral" to="/">
          首页
        </UButton>
      </header>

      <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="onCreate">
        <UInput
          v-model="newName"
          icon="i-lucide-folder-plus"
          placeholder="新项目名称"
          class="min-w-0 flex-1"
          :disabled="creating"
        />
        <UButton
          type="submit"
          icon="i-lucide-plus"
          :loading="creating"
          :disabled="!canCreate"
          class="justify-center sm:w-32"
        >
          新建项目
        </UButton>
      </form>

      <div v-if="pending" class="rounded-lg border border-gray-200 bg-white p-5 text-sm text-gray-500">
        加载中...
      </div>

      <div
        v-else-if="error"
        class="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-white p-5 text-sm text-red-600"
      >
        <span>加载失败</span>
        <UButton icon="i-lucide-refresh-cw" size="sm" color="error" variant="soft" @click="refresh">
          重试
        </UButton>
      </div>

      <div v-else-if="projects.length > 0" class="grid gap-3 sm:grid-cols-2">
        <UCard
          v-for="project in projects"
          :key="project.id"
          role="button"
          tabindex="0"
          class="cursor-pointer transition hover:-translate-y-0.5 hover:shadow-md"
          @click="openProject(project)"
          @keydown.enter.prevent="openProject(project)"
          @keydown.space.prevent="openProject(project)"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h2 class="truncate text-base font-semibold">
                {{ project.name }}
              </h2>
              <p class="mt-2 line-clamp-2 min-h-10 text-sm text-gray-500">
                {{ project.description || '暂无描述' }}
              </p>
            </div>
            <UBadge v-if="project.is_editing" color="warning" variant="subtle">
              编辑中
            </UBadge>
          </div>
        </UCard>
      </div>

      <div v-else class="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
        暂无项目
      </div>
    </div>
  </main>
</template>
