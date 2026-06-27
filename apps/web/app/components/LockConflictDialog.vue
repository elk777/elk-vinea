<script setup lang="ts">
const props = defineProps<{
  projectId: string
  heldBy: { lastActivityAt: string; expiresAt: string }
}>()

const emit = defineEmits<{
  resolved: [sessionId: string]
  cancelled: []
}>()

const lock = useProjectLock()
const retrying = shallowRef(false)
const forcing = shallowRef(false)
const canForce = shallowRef(false)
let forceTimer: ReturnType<typeof setTimeout> | null = null

const lastActivitySeconds = computed(() => {
  const timestamp = new Date(props.heldBy.lastActivityAt).getTime()
  return Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
})

onMounted(() => {
  forceTimer = setTimeout(() => {
    canForce.value = true
  }, 30_000)
})

onBeforeUnmount(() => {
  if (forceTimer) clearTimeout(forceTimer)
})

async function onRetry(): Promise<void> {
  retrying.value = true
  try {
    const result = await lock.acquire(props.projectId)
    if (result.ok) emit('resolved', result.sessionId)
  } finally {
    retrying.value = false
  }
}

async function onForce(): Promise<void> {
  forcing.value = true
  try {
    const result = await lock.forceAcquire(props.projectId)
    await $fetch(`/api/projects/${props.projectId}/force-release-audit`, {
      method: 'POST',
      body: { toSessionId: result.sessionId },
    })
    emit('resolved', result.sessionId)
  } finally {
    forcing.value = false
  }
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-[#111820]/60 px-4">
    <section class="w-full max-w-lg rounded-lg border border-[#c9d3d3] bg-white p-6 shadow-xl">
      <h2 class="text-lg font-semibold text-[#111820]">
        项目正在另一处编辑中
      </h2>
      <p class="mt-3 text-sm leading-6 text-[#64727f]">
        另一个标签或设备正在编辑此项目，最后活动约 {{ lastActivitySeconds }} 秒前。
        请先关闭其他编辑窗口后重试。
      </p>

      <div class="mt-6 flex justify-end gap-2">
        <UButton color="neutral" variant="ghost" @click="emit('cancelled')">
          取消
        </UButton>
        <UButton :loading="retrying" @click="onRetry">
          我已关闭，重试
        </UButton>
        <UButton
          v-if="canForce"
          color="error"
          :loading="forcing"
          @click="onForce"
        >
          强制释放
        </UButton>
      </div>
    </section>
  </div>
</template>
