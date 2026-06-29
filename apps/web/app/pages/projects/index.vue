<script setup lang="ts">
import type { ProjectListItem } from '@elk/shared-schema'

interface ApiErrorLike {
  statusCode?: number
  statusMessage?: string
  message?: string
}

interface ProjectStatus {
  label: string
  dotClass: string
  textClass: string
}

interface RecentProjectCard {
  project: ProjectListItem
  status: ProjectStatus
}

const { list, create } = useProjectsApi()
const toast = useToast()
const route = useRoute()
const prompt = shallowRef(readPromptQuery(route.query.prompt) || '客户成功 CRM，包含客户列表、续费风险和数据看板。')
const creating = shallowRef(false)
const promptInput = useTemplateRef<HTMLTextAreaElement>('projectPrompt')
const promptExamples = [
  'AI 招聘官网',
  '订阅后台',
  '运营数据看板',
]

const {
  data,
  error,
  pending,
  refresh,
} = await useAsyncData('projects', () => list())

const projects = computed<ProjectListItem[]>(() => data.value?.projects ?? [])
const recentProjects = computed<RecentProjectCard[]>(() =>
  projects.value.slice(0, 3).map((project) => ({
    project,
    status: getProjectStatus(project),
  })),
)
const canCreate = computed(() => prompt.value.trim().length > 0 && !creating.value)
const isAuthError = computed(() => {
  const currentError = error.value as ApiErrorLike | null
  return currentError?.statusCode === 401
})
const errorTitle = computed(() => isAuthError.value ? '需要重新登录' : '项目列表暂时不可用')
const errorDescription = computed(() => {
  if (isAuthError.value) return '登录状态已失效，重新登录后可以继续查看和生成项目。'
  const currentError = error.value as ApiErrorLike | null
  return currentError?.statusMessage ?? currentError?.message ?? '请稍后重试。'
})

function readPromptQuery(value: unknown): string {
  const promptQuery = Array.isArray(value) ? value[0] : value
  return typeof promptQuery === 'string' ? promptQuery.trim().slice(0, 500) : ''
}

function deriveProjectName(value: string): string {
  const normalized = value
    .trim()
    .replace(/^[做写建生成一个一套\s]+/, '')
    .replace(/[。！？.!?]+$/g, '')

  return (normalized || '新项目').slice(0, 60)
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

function selectExample(example: string): void {
  prompt.value = example
  focusPrompt()
}

function focusPrompt(): void {
  promptInput.value?.focus()
}

async function onCreate(): Promise<void> {
  const description = prompt.value.trim()
  if (!description || creating.value) return

  creating.value = true
  try {
    const { id } = await create({
      name: deriveProjectName(description),
      description: description.slice(0, 500),
    })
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
  <main class="relative min-h-screen overflow-hidden bg-[#f2d6b8] text-[#2b2018]">
    <VineaBackdrop />

    <div class="relative mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      <header class="flex h-16 items-center justify-between px-1 sm:px-2">
        <VineaLogo />

        <nav class="hidden items-center gap-12 text-sm font-medium text-[#8e624f] md:flex" aria-label="主导航">
          <NuxtLink class="text-[#8f4e39]" to="/projects">
            项目
          </NuxtLink>
          <span>模板</span>
          <NuxtLink class="transition hover:text-[#8f4e39]" to="/settings">
            模型
          </NuxtLink>
          <NuxtLink class="transition hover:text-[#8f4e39]" to="/settings">
            设置
          </NuxtLink>
        </nav>

        <div class="flex items-center gap-3 sm:gap-5">
          <span class="hidden items-center gap-2 text-xs text-[#5f8d66] sm:flex">
            <span class="size-2 rounded-full bg-[#5f8d66]" />
            BYOK 正常
          </span>
          <UButton
            type="button"
            color="neutral"
            variant="solid"
            class="rounded-[12px] bg-[#6f9a72] px-5 py-2.5 text-white shadow-[0_12px_28px_rgba(68,105,73,0.28)] hover:bg-[#5f8963]"
            @click="focusPrompt"
          >
            新建项目
          </UButton>
          <UserAccountMenu />
        </div>
      </header>

      <section class="flex flex-1 flex-col items-center pt-16 text-center sm:pt-20">
        <h1 class="max-w-4xl text-4xl font-semibold leading-tight tracking-normal text-[#974f3a] sm:text-5xl lg:text-6xl">
          一句话，长出整个项目
        </h1>
        <p class="mt-5 max-w-2xl text-base leading-7 text-[#7f7166] sm:text-lg">
          从想法到计划、代码和实时预览，保持在一个安静的工作流里。
        </p>

        <form
          class="mt-10 w-full max-w-4xl rounded-[12px] border border-white/70 bg-white/75 p-5 text-left shadow-[0_24px_60px_rgba(93,63,45,0.18)] backdrop-blur-md"
          @submit.prevent="onCreate"
        >
          <label for="project-prompt" class="text-sm font-medium text-[#5f8d66]">
            描述你想构建的应用
          </label>
          <textarea
            id="project-prompt"
            ref="projectPrompt"
            v-model="prompt"
            rows="3"
            class="mt-5 block min-h-24 w-full resize-none border-0 bg-transparent p-0 text-xl leading-9 text-[#2b2018] outline-none placeholder:text-[#aa9a8c]"
            placeholder="例如：客户成功 CRM，包含客户列表、续费风险和数据看板。"
            :disabled="creating"
          />

          <div class="mt-5 flex flex-col gap-4 border-t border-[#dfd3c7] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <button
                v-for="example in promptExamples"
                :key="example"
                type="button"
                class="text-[#5e4a3f] transition hover:text-[#8f4e39] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6f9a72]"
                @click="selectExample(example)"
              >
                {{ example }}
              </button>
            </div>
            <UButton
              type="submit"
              icon="i-lucide-sprout"
              color="primary"
              :loading="creating"
              :disabled="!canCreate"
              class="justify-center rounded-[10px] bg-[#5f8d66] px-6 py-2.5 text-white shadow-[0_12px_24px_rgba(68,105,73,0.2)] hover:bg-[#527f59] disabled:bg-[#a9beb0] sm:min-w-[7.5rem]"
            >
              生成
            </UButton>
          </div>
        </form>

        <section class="mt-24 w-full max-w-6xl text-left">
          <div class="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 class="text-2xl font-semibold tracking-normal text-[#974f3a]">
                继续上次的项目
              </h2>
              <p class="mt-2 text-sm text-[#7f7166]">
                保留上次生成、预览和恢复的位置。
              </p>
            </div>
            <UButton
              v-if="error"
              icon="i-lucide-refresh-cw"
              size="sm"
              color="neutral"
              variant="ghost"
              class="rounded-[8px]"
              @click="refresh"
            >
              重试
            </UButton>
          </div>

          <div v-if="pending" class="mt-6 grid gap-5 md:grid-cols-3">
            <div
              v-for="index in 3"
              :key="index"
              class="h-28 rounded-[10px] border border-white/70 bg-white/55 backdrop-blur-md"
            />
          </div>

          <div
            v-else-if="error"
            class="mt-6 rounded-[10px] border border-white/70 bg-white/75 p-6 shadow-[0_14px_34px_rgba(93,63,45,0.14)] backdrop-blur-md"
          >
            <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p class="font-medium text-[#142019]">
                  {{ errorTitle }}
                </p>
                <p class="mt-2 text-sm leading-6 text-[#7f7166]">
                  {{ errorDescription }}
                </p>
              </div>
              <UButton
                v-if="isAuthError"
                to="/login"
                color="primary"
                class="rounded-[10px] bg-[#5f8d66] text-white hover:bg-[#527f59]"
              >
                重新登录
              </UButton>
            </div>
          </div>

          <div v-else-if="recentProjects.length > 0" class="mt-6 grid gap-5 md:grid-cols-3">
            <article
              v-for="card in recentProjects"
              :key="card.project.id"
              role="button"
              tabindex="0"
              class="group cursor-pointer rounded-[10px] border border-white/70 bg-white/70 p-6 shadow-[0_14px_34px_rgba(93,63,45,0.12)] backdrop-blur-md transition hover:-translate-y-0.5 hover:border-[#d8c3ad] hover:shadow-[0_18px_46px_rgba(93,63,45,0.18)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6f9a72]"
              @click="openProject(card.project)"
              @keydown.enter.prevent="openProject(card.project)"
              @keydown.space.prevent="openProject(card.project)"
            >
              <div class="flex min-h-20 flex-col justify-between">
                <div class="flex items-start justify-between gap-4">
                  <h3 class="line-clamp-2 text-base font-medium leading-6 text-[#142019]">
                    {{ card.project.name }}
                  </h3>
                  <UIcon
                    name="i-lucide-arrow-up-right"
                    class="mt-1 size-4 shrink-0 text-[#a58c79] transition group-hover:text-[#8f4e39]"
                  />
                </div>
                <div class="mt-5 flex items-center justify-between gap-4 text-sm">
                  <span class="flex items-center gap-2">
                    <span class="size-2 rounded-full" :class="card.status.dotClass" />
                    <span :class="card.status.textClass">
                      {{ card.status.label }}
                    </span>
                  </span>
                  <span class="text-[#7f7166]">{{ formatLastOpened(card.project.last_opened_at) }}</span>
                </div>
              </div>
            </article>
          </div>

          <div
            v-else
            class="mt-6 rounded-[10px] border border-dashed border-[#d8c3ad] bg-white/60 p-8 text-center backdrop-blur-md"
          >
            <p class="text-base font-medium text-[#142019]">
              还没有项目
            </p>
            <p class="mt-2 text-sm text-[#7f7166]">
              写下第一句话，Vinea 会从空白开始生成。
            </p>
          </div>
        </section>
      </section>
    </div>
  </main>
</template>
