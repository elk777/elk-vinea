<script setup lang="ts">
import type { ProjectListItem } from '@elk/shared-schema'

interface ApiErrorLike {
  statusCode?: number
  statusMessage?: string
  message?: string
}

interface AccountInfoRow {
  label: string
  value: string
  mono?: boolean
}

interface ProjectMetric {
  label: string
  value: string
  hint: string
  icon: string
}

const {
  user,
  email,
  displayName,
  avatarUrl,
  initials,
  providerLabel,
  userId,
  createdAt,
  lastSignInAt,
  emailConfirmedAt,
} = useUserProfile()
const { list } = useProjectsApi()

const {
  data,
  error,
  pending,
  refresh,
} = await useAsyncData(
  'profile-projects',
  async () => {
    if (!user.value) return { projects: [] }
    return await list()
  },
  { watch: [user] },
)

const projects = computed<ProjectListItem[]>(() => data.value?.projects ?? [])
const activeProjects = computed(() => projects.value.filter((project) => project.is_editing))
const totalVersions = computed(() =>
  projects.value.reduce((total, project) => total + project.current_version, 0),
)
const lastOpenedProject = computed(() =>
  projects.value
    .filter((project) => project.last_opened_at)
    .sort((left, right) =>
      new Date(right.last_opened_at ?? '').getTime() - new Date(left.last_opened_at ?? '').getTime(),
    )[0],
)
const projectMetrics = computed<ProjectMetric[]>(() => [
  {
    label: '项目总数',
    value: String(projects.value.length),
    hint: '归属于当前账户',
    icon: 'i-lucide-folder-kanban',
  },
  {
    label: '生成版本',
    value: String(totalVersions.value),
    hint: '累计快照版本',
    icon: 'i-lucide-git-branch',
  },
  {
    label: '进行中',
    value: String(activeProjects.value.length),
    hint: '仍有编辑会话',
    icon: 'i-lucide-loader-circle',
  },
])
const accountRows = computed<AccountInfoRow[]>(() => [
  {
    label: '用户 ID',
    value: userId.value || '未登录',
    mono: true,
  },
  {
    label: '注册时间',
    value: formatDateTime(createdAt.value),
  },
  {
    label: '最近登录',
    value: formatDateTime(lastSignInAt.value),
  },
  {
    label: '邮箱验证',
    value: emailConfirmedAt.value ? '已验证' : '待验证',
  },
])
const isAuthError = computed(() => {
  const currentError = error.value as ApiErrorLike | null
  return currentError?.statusCode === 401
})
const projectErrorTitle = computed(() => isAuthError.value ? '需要重新登录' : '项目资产暂时不可用')
const projectErrorDescription = computed(() => {
  if (isAuthError.value) return '登录状态已失效，重新登录后可以继续查看项目资产。'
  const currentError = error.value as ApiErrorLike | null
  return currentError?.statusMessage ?? currentError?.message ?? '请稍后重试。'
})
const recentActivityText = computed(() => {
  if (!lastOpenedProject.value) return '暂无项目打开记录'
  return `${lastOpenedProject.value.name} · ${formatDateTime(lastOpenedProject.value.last_opened_at)}`
})

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '暂无记录'
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

async function openProject(project: ProjectListItem): Promise<void> {
  await navigateTo(`/projects/${project.id}`)
}
</script>

<template>
  <main class="relative min-h-screen overflow-hidden bg-[#f2d6b8] text-[#2b2018]">
    <VineaBackdrop />

    <div class="relative mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      <header class="flex h-16 items-center justify-between gap-4 px-1 sm:px-2">
        <VineaLogo />

        <nav class="hidden items-center gap-10 text-sm font-medium text-[#8e624f] md:flex" aria-label="主导航">
          <NuxtLink class="transition hover:text-[#8f4e39]" to="/projects">
            项目
          </NuxtLink>
          <NuxtLink class="transition hover:text-[#8f4e39]" to="/templates">
            模板
          </NuxtLink>
          <NuxtLink class="transition hover:text-[#8f4e39]" to="/settings">
            模型
          </NuxtLink>
          <NuxtLink class="text-[#8f4e39]" to="/profile">
            个人信息
          </NuxtLink>
        </nav>

        <UserAccountMenu />
      </header>

      <section
        v-if="!user"
        class="grid flex-1 place-items-center py-16"
      >
        <div class="w-full max-w-xl rounded-[12px] border border-white/70 bg-white/78 p-8 text-center shadow-[0_24px_60px_rgba(93,63,45,0.18)] backdrop-blur-md">
          <div class="mx-auto grid size-14 place-items-center rounded-[12px] bg-[#edf4e8] text-[#5f8d66]">
            <UIcon name="i-lucide-user-round" class="size-6" />
          </div>
          <h1 class="mt-5 text-3xl font-semibold tracking-normal text-[#974f3a]">
            登录后查看个人信息
          </h1>
          <p class="mt-3 text-sm leading-6 text-[#7f7166]">
            账户资料、登录状态和项目资产会汇总在个人中心。
          </p>
          <UButton
            to="/login"
            icon="i-lucide-log-in"
            size="lg"
            class="mt-6 rounded-[10px] bg-[#5f8d66] px-6 text-white hover:bg-[#527f59]"
          >
            登录 / 注册
          </UButton>
        </div>
      </section>

      <section v-else class="py-10">
        <div class="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p class="text-sm font-medium text-[#5f8d66]">
              账户中心
            </p>
            <h1 class="mt-3 text-4xl font-semibold leading-tight tracking-normal text-[#974f3a] sm:text-5xl">
              个人信息
            </h1>
            <p class="mt-3 max-w-2xl text-base leading-7 text-[#7f7166]">
              集中查看账户资料、项目资产和最近动向。
            </p>
          </div>
          <div class="rounded-[12px] border border-white/70 bg-white/68 px-4 py-3 shadow-[0_14px_34px_rgba(93,63,45,0.12)] backdrop-blur-md">
            <p class="text-xs font-medium uppercase text-[#8e624f]">
              最近动态
            </p>
            <p class="mt-1 max-w-md truncate text-sm font-medium text-[#2b2018]">
              {{ recentActivityText }}
            </p>
          </div>
        </div>

        <div class="mt-8 grid gap-6 lg:grid-cols-[0.36fr_0.64fr]">
          <div class="space-y-6">
            <ProfileSummaryPanel
              :display-name="displayName"
              :email="email"
              :initials="initials"
              :avatar-url="avatarUrl"
              :provider-label="providerLabel"
              :account-rows="accountRows"
            />

            <section class="rounded-[12px] border border-white/70 bg-white/62 p-5 shadow-[0_14px_34px_rgba(93,63,45,0.12)] backdrop-blur-md">
              <p class="text-sm font-medium text-[#5f8d66]">
                安全状态
              </p>
              <div class="mt-4 space-y-3">
                <div class="flex items-center justify-between gap-4 text-sm">
                  <span class="text-[#7f7166]">邮箱验证</span>
                  <span class="font-medium text-[#2b2018]">{{ emailConfirmedAt ? '已完成' : '待验证' }}</span>
                </div>
                <div class="flex items-center justify-between gap-4 text-sm">
                  <span class="text-[#7f7166]">登录方式</span>
                  <span class="font-medium text-[#2b2018]">{{ providerLabel }}</span>
                </div>
              </div>
            </section>
          </div>

          <div class="space-y-6">
            <div class="grid gap-4 md:grid-cols-3">
              <section
                v-for="metric in projectMetrics"
                :key="metric.label"
                class="rounded-[12px] border border-white/70 bg-white/68 p-5 shadow-[0_14px_34px_rgba(93,63,45,0.12)] backdrop-blur-md"
              >
                <div class="flex items-center justify-between gap-4">
                  <div>
                    <p class="text-sm text-[#8e624f]">
                      {{ metric.label }}
                    </p>
                    <p class="mt-2 text-3xl font-semibold tracking-normal text-[#142019]">
                      {{ metric.value }}
                    </p>
                  </div>
                  <span class="grid size-11 place-items-center rounded-[10px] bg-[#edf4e8] text-[#5f8d66]">
                    <UIcon :name="metric.icon" class="size-5" />
                  </span>
                </div>
                <p class="mt-3 text-xs text-[#7f7166]">
                  {{ metric.hint }}
                </p>
              </section>
            </div>

            <ProfileProjectList
              :projects="projects"
              :pending="pending"
              :has-error="!!error"
              :is-auth-error="isAuthError"
              :error-title="projectErrorTitle"
              :error-description="projectErrorDescription"
              @refresh="refresh"
              @open="openProject"
            />
          </div>
        </div>
      </section>
    </div>
  </main>
</template>
