<script setup lang="ts">
const user = useSupabaseUser()
const prompt = shallowRef('客户成功 CRM，包含客户列表、续费风险和数据看板。')
const promptInput = useTemplateRef<HTMLTextAreaElement>('homePrompt')
const promptExamples = [
  'AI 招聘官网',
  '订阅后台',
  '运营数据看板',
]
const primaryLabel = computed(() => (user.value ? '进入工作台' : '登录后生成'))

function selectExample(example: string): void {
  prompt.value = example
  focusPrompt()
}

function focusPrompt(): void {
  promptInput.value?.focus()
}

async function startBuild(): Promise<void> {
  const description = prompt.value.trim().slice(0, 500)

  if (user.value) {
    await navigateTo({
      path: '/projects',
      query: description ? { prompt: description } : undefined,
    })
    return
  }

  await navigateTo('/login')
}
</script>

<template>
  <main class="relative min-h-screen overflow-hidden bg-[#f2d6b8] text-[#2b2018]">
    <VineaBackdrop />

    <section class="relative mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      <header class="flex h-16 items-center justify-between px-1 sm:px-2">
        <VineaLogo />

        <nav class="hidden items-center gap-12 text-sm font-medium text-[#8e624f] md:flex" aria-label="主导航">
          <NuxtLink class="text-[#8f4e39]" to="/projects">
            项目
          </NuxtLink>
          <NuxtLink class="transition hover:text-[#8f4e39]" to="/settings">
            模型
          </NuxtLink>
          <NuxtLink class="transition hover:text-[#8f4e39]" to="/settings">
            设置
          </NuxtLink>
        </nav>

        <div class="flex items-center gap-4">
          <UButton
            color="neutral"
            variant="solid"
            :icon="user ? 'i-lucide-folder-open' : 'i-lucide-lock-keyhole'"
            trailing-icon="i-lucide-leaf"
            class="rounded-[12px] bg-[#6f9a72] px-5 py-2.5 text-white shadow-[0_12px_28px_rgba(68,105,73,0.28)] hover:bg-[#5f8963]"
            :to="user ? '/projects' : '/login'"
          >
            {{ primaryLabel }}
          </UButton>
        </div>
      </header>

      <div class="flex flex-1 flex-col items-center pt-10 text-center sm:pt-12 lg:pt-14">
        <h1 class="flex max-w-4xl items-center gap-3 text-4xl font-semibold leading-tight tracking-normal text-[#974f3a] sm:text-5xl lg:text-6xl">
          <span>Vinea</span>
          <svg class="hidden size-10 sm:block" viewBox="0 0 52 52" fill="none" aria-hidden="true">
            <path d="M28 15 C32 9 39 9 44 13 C38 19 32 20 28 15Z" fill="#7d9a72" />
            <path d="M26 15 C25 21 23 25 19 29" stroke="#7b5c40" stroke-width="2.4" stroke-linecap="round" />
            <circle cx="18" cy="27" r="4.2" fill="#c98263" />
            <circle cx="27" cy="27" r="4.2" fill="#b46b58" />
            <circle cx="36" cy="27" r="4.2" fill="#8f5c4c" />
            <circle cx="22.5" cy="35" r="4.4" fill="#d69673" />
            <circle cx="31.5" cy="35" r="4.4" fill="#aa6854" />
            <circle cx="27" cy="43" r="4.2" fill="#c27b5d" />
          </svg>
        </h1>
        <p class="mt-4 max-w-3xl text-2xl font-medium leading-snug text-[#7f4735] sm:text-3xl">
          一句话，长出整个项目
        </p>
        <p class="mt-4 max-w-2xl text-base leading-7 text-[#7f7166] sm:text-lg">
          输入产品想法，进入项目工作台后继续生成代码、预览和迭代。
        </p>

        <form
          class="mt-8 w-full max-w-4xl rounded-[12px] border border-white/70 bg-white/75 p-5 text-left shadow-[0_24px_60px_rgba(93,63,45,0.18)] backdrop-blur-md"
          @submit.prevent="startBuild"
        >
          <label for="home-prompt" class="text-sm font-medium text-[#5f8d66]">
            描述你想构建的应用
          </label>
          <textarea
            id="home-prompt"
            ref="homePrompt"
            v-model="prompt"
            rows="2"
            class="mt-4 block min-h-[4.5rem] w-full resize-none border-0 bg-transparent p-0 text-lg leading-8 text-[#2b2018] outline-none placeholder:text-[#aa9a8c] sm:text-xl"
            placeholder="例如：客户成功 CRM，包含客户列表、续费风险和数据看板。"
          />

          <div class="mt-4 flex flex-col gap-4 border-t border-[#dfd3c7] pt-4 sm:flex-row sm:items-center sm:justify-between">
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
              icon="i-lucide-code-2"
              color="primary"
              class="justify-center rounded-[10px] bg-[#5f8d66] px-6 py-2.5 text-white shadow-[0_12px_24px_rgba(68,105,73,0.2)] hover:bg-[#527f59] sm:min-w-36"
            >
              开始生成
            </UButton>
          </div>
        </form>

        <div class="mt-6 grid w-full max-w-5xl gap-4 text-left md:grid-cols-3">
          <div class="rounded-[10px] border border-white/70 bg-white/62 p-4 shadow-[0_14px_34px_rgba(93,63,45,0.14)] backdrop-blur-md">
            <div class="flex items-start gap-4">
              <svg class="mt-1 size-12 shrink-0 text-[#7e9a76]" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <rect x="6" y="9" width="34" height="28" rx="3" stroke="currentColor" stroke-width="2" />
                <path d="M11 16 H23 M11 22 H18 M25 22 H35 M11 29 H28" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
                <path d="M31 14 L36 18 L31 22" stroke="#b66b50" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <div>
                <p class="text-lg font-semibold text-[#974f3a]">计划</p>
                <p class="mt-2 text-sm leading-6 text-[#4e4038]">
                  先把一句话变成可以执行的页面、数据和流程结构。
                </p>
              </div>
            </div>
          </div>
          <div class="rounded-[10px] border border-white/70 bg-white/62 p-4 shadow-[0_14px_34px_rgba(93,63,45,0.14)] backdrop-blur-md">
            <div class="flex items-start gap-4">
              <svg class="mt-1 size-12 shrink-0 text-[#7e9a76]" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <path d="M24 39 V25" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
                <path d="M24 27 C18 25 15 20 15 15 C21 15 24 20 24 27Z" stroke="currentColor" stroke-width="2" />
                <path d="M25 29 C31 28 35 23 35 17 C29 18 25 23 25 29Z" stroke="currentColor" stroke-width="2" />
                <path d="M9 31 H15 M33 31 H39 M12 18 H7 M41 18 H36" stroke="#b66b50" stroke-width="2" stroke-linecap="round" />
                <path d="M14 10 L17 7 M34 10 L31 7" stroke="#b66b50" stroke-width="2" stroke-linecap="round" />
              </svg>
              <div>
                <p class="text-lg font-semibold text-[#974f3a]">生成</p>
                <p class="mt-2 text-sm leading-6 text-[#4e4038]">
                  Agent 写入文件、执行命令，并把结果沉淀到项目快照。
                </p>
              </div>
            </div>
          </div>
          <div class="rounded-[10px] border border-white/70 bg-white/62 p-4 shadow-[0_14px_34px_rgba(93,63,45,0.14)] backdrop-blur-md">
            <div class="flex items-start gap-4">
              <svg class="mt-1 size-12 shrink-0 text-[#7e9a76]" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <rect x="8" y="10" width="32" height="24" rx="3" stroke="currentColor" stroke-width="2" />
                <path d="M8 17 H40" stroke="currentColor" stroke-width="2" />
                <path d="M14 24 H24 M14 29 H20" stroke="#b66b50" stroke-width="2" stroke-linecap="round" />
                <path d="M31 24 L36 29 M36 24 L31 29" stroke="#b66b50" stroke-width="2" stroke-linecap="round" />
                <path d="M18 39 H30" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
              </svg>
              <div>
                <p class="text-lg font-semibold text-[#974f3a]">预览</p>
                <p class="mt-2 text-sm leading-6 text-[#4e4038]">
                  在同一个工作台里查看运行效果，再继续调整。
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>
