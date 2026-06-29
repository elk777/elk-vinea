<script setup lang="ts">
interface AccountMenuLink {
  label: string
  description: string
  icon: string
  to: string
}

const supabase = useSupabaseClient()
const route = useRoute()
const toast = useToast()
const {
  user,
  email,
  displayName,
  avatarUrl,
  initials,
  providerLabel,
} = useUserProfile()

const menuOpen = shallowRef(false)
const signingOut = shallowRef(false)
const menuRoot = useTemplateRef<HTMLElement>('accountMenu')
const accountLinks: AccountMenuLink[] = [
  {
    label: '个人信息',
    description: '账户资料与项目资产',
    icon: 'i-lucide-user-round',
    to: '/profile',
  },
  {
    label: '项目工作台',
    description: '继续生成和预览',
    icon: 'i-lucide-folder-open',
    to: '/projects',
  },
  {
    label: '模型设置',
    description: '管理 BYOK 配置',
    icon: 'i-lucide-sliders-horizontal',
    to: '/settings',
  },
]

const menuButtonLabel = computed(() => `打开 ${displayName.value} 的账户菜单`)

function toggleMenu(): void {
  menuOpen.value = !menuOpen.value
}

function closeMenu(): void {
  menuOpen.value = false
}

function isActive(path: string): boolean {
  return route.path === path
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string') return message
  }

  return '请稍后重试'
}

async function signOut(): Promise<void> {
  if (signingOut.value) return

  signingOut.value = true
  try {
    const { error } = await supabase.auth.signOut()
    if (error) {
      toast.add({
        title: '退出失败',
        description: describeError(error),
        color: 'error',
      })
      return
    }

    closeMenu()
    toast.add({
      title: '已退出登录',
      description: '你的 Vinea 会话已安全结束',
      color: 'success',
    })
    await navigateTo('/')
  } catch (error) {
    toast.add({
      title: '退出失败',
      description: describeError(error),
      color: 'error',
    })
  } finally {
    signingOut.value = false
  }
}

function onDocumentClick(event: MouseEvent): void {
  const target = event.target
  if (!(target instanceof Node)) return
  if (menuRoot.value?.contains(target)) return
  closeMenu()
}

function onDocumentKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') closeMenu()
}

onMounted(() => {
  document.addEventListener('click', onDocumentClick)
  document.addEventListener('keydown', onDocumentKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocumentClick)
  document.removeEventListener('keydown', onDocumentKeydown)
})
</script>

<template>
  <div ref="accountMenu" class="relative shrink-0">
    <UButton
      v-if="!user"
      to="/login"
      icon="i-lucide-log-in"
      color="neutral"
      variant="solid"
      class="rounded-[10px] bg-[#5f8d66] px-4 py-2.5 text-white shadow-[0_12px_28px_rgba(68,105,73,0.2)] hover:bg-[#527f59]"
    >
      登录 / 注册
    </UButton>

    <div v-else>
      <button
        type="button"
        class="flex max-w-[16rem] items-center gap-3 rounded-[12px] border border-white/70 bg-white/75 px-2.5 py-2 text-left shadow-[0_14px_34px_rgba(93,63,45,0.13)] backdrop-blur-md transition hover:border-[#d8c3ad] hover:bg-white/85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6f9a72]"
        :aria-label="menuButtonLabel"
        aria-haspopup="menu"
        :aria-expanded="menuOpen"
        @click.stop="toggleMenu"
      >
        <span class="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-[#6f9a72] text-sm font-semibold text-white shadow-[0_8px_18px_rgba(68,105,73,0.22)]">
          <img
            v-if="avatarUrl"
            :src="avatarUrl"
            alt=""
            class="size-full object-cover"
          >
          <span v-else>{{ initials }}</span>
        </span>
        <span class="hidden min-w-0 sm:block">
          <span class="block truncate text-sm font-semibold text-[#2b2018]">{{ displayName }}</span>
          <span class="block truncate text-xs text-[#7f7166]">{{ email || providerLabel }}</span>
        </span>
        <UIcon
          name="i-lucide-chevron-down"
          class="hidden size-4 shrink-0 text-[#8e624f] transition sm:block"
          :class="{ 'rotate-180': menuOpen }"
        />
      </button>

      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="translate-y-1 opacity-0"
        enter-to-class="translate-y-0 opacity-100"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="translate-y-0 opacity-100"
        leave-to-class="translate-y-1 opacity-0"
      >
        <div
          v-if="menuOpen"
          role="menu"
          class="absolute right-0 z-40 mt-3 w-[20rem] overflow-hidden rounded-[12px] border border-white/75 bg-[#fffaf3]/95 text-[#2b2018] shadow-[0_24px_60px_rgba(93,63,45,0.22)] backdrop-blur-xl"
        >
          <div class="border-b border-[#eadbc9] px-4 py-4">
            <div class="flex items-center gap-3">
              <span class="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-[#6f9a72] text-sm font-semibold text-white">
                <img
                  v-if="avatarUrl"
                  :src="avatarUrl"
                  alt=""
                  class="size-full object-cover"
                >
                <span v-else>{{ initials }}</span>
              </span>
              <div class="min-w-0">
                <p class="truncate text-sm font-semibold text-[#142019]">
                  {{ displayName }}
                </p>
                <p class="mt-0.5 truncate text-xs text-[#7f7166]">
                  {{ email || providerLabel }}
                </p>
              </div>
            </div>
          </div>

          <div class="py-2">
            <NuxtLink
              v-for="item in accountLinks"
              :key="item.to"
              :to="item.to"
              role="menuitem"
              class="mx-2 flex items-center gap-3 rounded-[8px] px-3 py-2.5 transition hover:bg-[#f2e5d7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6f9a72]"
              :class="{ 'bg-[#edf4e8]': isActive(item.to) }"
              @click="closeMenu"
            >
              <span class="grid size-9 shrink-0 place-items-center rounded-[8px] bg-white/80 text-[#5f8d66]">
                <UIcon :name="item.icon" class="size-4" />
              </span>
              <span class="min-w-0">
                <span class="block text-sm font-medium text-[#2b2018]">{{ item.label }}</span>
                <span class="block truncate text-xs text-[#7f7166]">{{ item.description }}</span>
              </span>
            </NuxtLink>
          </div>

          <div class="border-t border-[#eadbc9] p-2">
            <button
              type="button"
              role="menuitem"
              class="flex w-full items-center gap-3 rounded-[8px] px-3 py-2.5 text-left text-sm font-medium text-[#974f3a] transition hover:bg-[#fff0e8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b66b50] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="signingOut"
              @click="signOut"
            >
              <span class="grid size-9 shrink-0 place-items-center rounded-[8px] bg-[#fff0e8]">
                <UIcon
                  :name="signingOut ? 'i-lucide-loader-circle' : 'i-lucide-log-out'"
                  class="size-4"
                  :class="{ 'animate-spin': signingOut }"
                />
              </span>
              退出登录
            </button>
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>
