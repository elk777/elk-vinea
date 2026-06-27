<script setup lang="ts">
import {
  buildFeedErrorPayload,
  type ToolCallFailureResult,
} from './ToolCallCard.utils'

const props = defineProps<{
  toolName: string
  args: Record<string, unknown>
  status: 'running' | 'success' | 'error'
  result?: ToolCallFailureResult
}>()

const emit = defineEmits<{
  feedError: [payload: { toolName: string; summary: string }]
}>()

const isError = computed(() =>
  props.status === 'error' || (props.result?.exit_code != null && props.result.exit_code !== 0))

const dotClass = computed(() => {
  if (isError.value) return 'text-[#ef4444]'
  if (props.status === 'success') return 'text-[#22c55e]'
  return 'text-[#f2b84b]'
})

const cardClass = computed(() =>
  isError.value
    ? 'border-[#fca5a5] bg-[#fff1f2]'
    : 'border-[#c9d3d3] bg-white')

const argsSummary = computed(() => JSON.stringify(props.args))
const logText = computed(() => props.result?.stderr || props.result?.stdout || '')

function onFeedError(): void {
  if (!props.result) return
  emit('feedError', buildFeedErrorPayload(props.toolName, props.result))
}
</script>

<template>
  <div
    class="elk-mono rounded-md border px-3 py-2 text-xs shadow-sm"
    :class="cardClass"
  >
    <div class="flex min-w-0 items-center gap-2">
      <span :class="dotClass">●</span>
      <span class="font-semibold text-[#111820]">{{ toolName }}</span>
      <span class="min-w-0 flex-1 truncate text-[#64727f]">{{ argsSummary }}</span>
      <span class="uppercase text-[#8fa3aa]">{{ status }}</span>
    </div>

    <div v-if="isError" class="mt-2 space-y-2">
      <pre class="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-white/70 p-2 text-[#b91c1c]">{{ logText }}</pre>
      <UButton
        size="xs"
        color="error"
        variant="soft"
        @click="onFeedError"
      >
        把错误反馈给 AI 修复
      </UButton>
    </div>
  </div>
</template>
