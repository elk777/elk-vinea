<script setup lang="ts">
import type { ProjectListItem } from '@elk/shared-schema'

interface ProjectStatus {
  label: string
  dotClass: string
  textClass: string
}

const props = defineProps<{
  projects: ProjectListItem[]
  pending: boolean
  hasError: boolean
  isAuthError: boolean
  errorTitle: string
  errorDescription: string
}>()

const emit = defineEmits<{
  refresh: []
  open: [project: ProjectListItem]
}>()

const sortedProjects = computed(() =>
  [...props.projects].sort((left, right) => projectTime(right) - projectTime(left)),
)

function projectTime(project: ProjectListItem): number {
  if (!project.last_opened_at) return 0
  return new Date(project.last_opened_at).getTime()
}

function formatLastOpened(value: string | null): string {
  if (!value) return '尚未打开'
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function getProjectStatus(project: ProjectListItem): ProjectStatus {
  if (project.is_editing) {
    return {
      label: '生成中',
      dotClass: 'bg-[#5f8d66]',
      textClass: 'text-[#5f8d66]',
    }
  }

  return {
    label: '可继续',
    dotClass: 'bg-[#b66b50]',
    textClass: 'text-[#b66b50]',
  }
}

function openProject(project: ProjectListItem): void {
  emit('open', project)
}
</script>

<template>
  <section class="rounded-[12px] border border-white/70 bg-white/76 p-5 shadow-[0_18px_50px_rgba(93,63,45,0.15)] backdrop-blur-md">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p class="text-sm font-medium text-[#5f8d66]">
          项目资产
        </p>
        <h2 class="mt-1 text-2xl font-semibold tracking-normal text-[#974f3a]">
          项目信息列表
        </h2>
      </div>
      <UButton
        icon="i-lucide-refresh-cw"
        size="sm"
        color="neutral"
        variant="ghost"
        class="self-start rounded-[8px] text-[#5e4a3f]"
        :loading="pending"
        @click="emit('refresh')"
      >
        刷新
      </UButton>
    </div>

    <div v-if="pending" class="mt-5 space-y-3">
      <div
        v-for="index in 4"
        :key="index"
        class="h-16 rounded-[8px] border border-[#eadbc9] bg-white/55"
      />
    </div>

    <div
      v-else-if="hasError"
      class="mt-5 rounded-[10px] border border-[#fed7aa] bg-[#fff7ed]/85 p-5"
    >
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p class="font-medium text-[#9a3412]">
            {{ errorTitle }}
          </p>
          <p class="mt-2 text-sm leading-6 text-[#7f7166]">
            {{ errorDescription }}
          </p>
        </div>
        <UButton
          v-if="isAuthError"
          to="/login"
          icon="i-lucide-log-in"
          class="rounded-[10px] bg-[#5f8d66] text-white hover:bg-[#527f59]"
        >
          重新登录
        </UButton>
      </div>
    </div>

    <div
      v-else-if="sortedProjects.length === 0"
      class="mt-5 rounded-[10px] border border-dashed border-[#d8c3ad] bg-white/60 p-8 text-center"
    >
      <p class="text-base font-medium text-[#142019]">
        暂无项目
      </p>
      <p class="mt-2 text-sm text-[#7f7166]">
        从项目工作台创建第一个应用。
      </p>
      <UButton
        to="/projects"
        icon="i-lucide-sprout"
        class="mt-5 rounded-[10px] bg-[#5f8d66] text-white hover:bg-[#527f59]"
      >
        新建项目
      </UButton>
    </div>

    <div v-else class="mt-5 overflow-hidden rounded-[10px] border border-[#eadbc9] bg-white/64">
      <div class="hidden grid-cols-[minmax(0,1.45fr)_7rem_6rem_9rem_5rem] gap-4 border-b border-[#eadbc9] bg-[#fff8ef]/80 px-4 py-3 text-xs font-medium uppercase text-[#8e624f] md:grid">
        <span>项目</span>
        <span>状态</span>
        <span>版本</span>
        <span>最近打开</span>
        <span class="text-right">操作</span>
      </div>

      <article
        v-for="project in sortedProjects"
        :key="project.id"
        class="grid gap-4 border-b border-[#eadbc9] px-4 py-4 last:border-b-0 md:grid-cols-[minmax(0,1.45fr)_7rem_6rem_9rem_5rem] md:items-center"
      >
        <div class="min-w-0">
          <h3 class="line-clamp-1 text-sm font-semibold text-[#142019]">
            {{ project.name }}
          </h3>
          <p class="mt-1 line-clamp-1 text-xs leading-5 text-[#7f7166]">
            {{ project.description || '暂无描述' }}
          </p>
        </div>

        <div class="flex items-center gap-2 text-sm">
          <span class="size-2 rounded-full" :class="getProjectStatus(project).dotClass" />
          <span :class="getProjectStatus(project).textClass">
            {{ getProjectStatus(project).label }}
          </span>
        </div>

        <span class="elk-mono text-xs text-[#5e4a3f]">
          v{{ project.current_version }}
        </span>

        <span class="text-sm text-[#7f7166]">
          {{ formatLastOpened(project.last_opened_at) }}
        </span>

        <div class="flex justify-start md:justify-end">
          <UButton
            type="button"
            icon="i-lucide-arrow-up-right"
            size="sm"
            color="neutral"
            variant="ghost"
            class="rounded-[8px] text-[#5e4a3f] hover:text-[#8f4e39]"
            :aria-label="`打开项目 ${project.name}`"
            @click="openProject(project)"
          />
        </div>
      </article>
    </div>
  </section>
</template>
