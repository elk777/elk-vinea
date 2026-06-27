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
const editingCount = computed(() => projects.value.filter((project) => project.is_editing).length)
const projectCountLabel = computed(() => `${projects.value.length} 个项目`)

function formatLastOpened(value: string | null): string {
  if (!value) return '尚未打开'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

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
  <main class="elk-grid-surface min-h-screen px-4 py-5 text-[#111820] sm:px-6 lg:px-8">
    <div class="mx-auto flex min-h-[calc(100vh-40px)] max-w-6xl flex-col gap-5">
      <header class="rounded-lg border border-[#c9d3d3] bg-white/90 p-5 elk-panel-shadow">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p class="elk-mono text-xs uppercase text-[#0f766e]">
              projects
            </p>
            <h1 class="mt-2 text-3xl font-semibold">
              项目工作区
            </h1>
          </div>
          <div class="flex gap-2">
            <UButton icon="i-lucide-home" variant="ghost" color="neutral" to="/">
              首页
            </UButton>
          </div>
        </div>

        <div class="mt-6 grid gap-3 sm:grid-cols-3">
          <div class="rounded-md border border-[#d6dddd] bg-[#f7f9f8] p-4">
            <p class="elk-mono text-xs uppercase text-[#64727f]">
              total
            </p>
            <p class="mt-2 text-2xl font-semibold">
              {{ projectCountLabel }}
            </p>
          </div>
          <div class="rounded-md border border-[#d6dddd] bg-[#f7f9f8] p-4">
            <p class="elk-mono text-xs uppercase text-[#64727f]">
              active
            </p>
            <p class="mt-2 text-2xl font-semibold">
              {{ editingCount }} 编辑中
            </p>
          </div>
          <form class="rounded-md border border-[#d6dddd] bg-[#111820] p-3" @submit.prevent="onCreate">
            <div class="flex gap-2">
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
                class="justify-center"
              >
                新建
              </UButton>
            </div>
          </form>
        </div>
      </header>

      <div v-if="pending" class="rounded-lg border border-[#c9d3d3] bg-white/90 p-5 text-sm text-[#64727f]">
        加载中...
      </div>

      <div
        v-else-if="error"
        class="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-white/90 p-5 text-sm text-red-600"
      >
        <span>加载失败</span>
        <UButton icon="i-lucide-refresh-cw" size="sm" color="error" variant="soft" @click="refresh">
          重试
        </UButton>
      </div>

      <div v-else-if="projects.length > 0" class="grid gap-4 lg:grid-cols-2">
        <UCard
          v-for="project in projects"
          :key="project.id"
          role="button"
          tabindex="0"
          class="cursor-pointer border-[#c9d3d3] bg-white/90 transition hover:-translate-y-0.5 hover:shadow-lg"
          @click="openProject(project)"
          @keydown.enter.prevent="openProject(project)"
          @keydown.space.prevent="openProject(project)"
        >
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="elk-mono text-xs uppercase text-[#0f766e]">
                version {{ project.current_version }}
              </p>
              <h2 class="mt-2 truncate text-xl font-semibold">
                {{ project.name }}
              </h2>
              <p class="mt-3 line-clamp-2 min-h-10 text-sm leading-6 text-[#64727f]">
                {{ project.description || '暂无描述' }}
              </p>
            </div>
            <UBadge v-if="project.is_editing" color="warning" variant="subtle">
              编辑中
            </UBadge>
          </div>
          <template #footer>
            <div class="flex items-center justify-between gap-3 text-sm text-[#64727f]">
              <span>最近打开 {{ formatLastOpened(project.last_opened_at) }}</span>
              <UIcon name="i-lucide-arrow-right" class="size-4" />
            </div>
          </template>
        </UCard>
      </div>

      <div v-else class="rounded-lg border border-dashed border-[#aebbbb] bg-white/100 p-10 text-center">
        <p class="elk-mono text-xs uppercase text-[#0f766e]">
          empty workspace
        </p>
        <h2 class="mt-3 text-2xl font-semibold">
          暂无项目
        </h2>
        <p class="mt-3 text-sm text-[#64727f]">
          输入名称后新建一个项目。
        </p>
      </div>
    </div>
  </main>
</template>
