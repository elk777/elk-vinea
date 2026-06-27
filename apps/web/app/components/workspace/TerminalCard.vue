<script setup lang="ts">
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'

const props = defineProps<{
  title: string
  status: 'running' | 'success' | 'error'
}>()

const expanded = shallowRef(false)
const lastLine = shallowRef('')
const termEl = useTemplateRef<HTMLDivElement>('termEl')
let term: Terminal | null = null
let fit: FitAddon | null = null
let outputBuffer = ''

const dotClass = computed(() => ({
  running: 'bg-[#f2b84b]',
  success: 'bg-[#22c55e]',
  error: 'bg-[#ef4444]',
})[props.status])

watch(
  () => props.status,
  (status) => {
    if (status === 'error') expanded.value = true
  },
)

function ensureTerminal(): void {
  if (term || !termEl.value) return

  term = new Terminal({
    convertEol: true,
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    fontSize: 12,
    theme: {
      background: '#111820',
      foreground: '#d7e1e4',
    },
  })
  fit = new FitAddon()
  term.loadAddon(fit)
  term.open(termEl.value)
  fit.fit()
  if (outputBuffer) term.write(outputBuffer)
}

watch(expanded, async (value) => {
  if (!value) return
  await nextTick()
  ensureTerminal()
})

function write(chunk: string): void {
  outputBuffer += chunk
  term?.write(chunk)

  const lines = outputBuffer.split(/\r?\n/).filter(Boolean)
  lastLine.value = lines.at(-1) ?? ''
}

defineExpose({ write })
</script>

<template>
  <UCard class="my-2 overflow-hidden" :ui="{ body: 'p-3 sm:p-3' }">
    <button
      type="button"
      class="flex h-8 w-full min-w-0 items-center gap-2 text-left"
      @click="expanded = !expanded"
    >
      <span class="size-2 shrink-0 rounded-full" :class="dotClass" />
      <span class="elk-mono min-w-0 flex-1 truncate text-xs text-[#111820]">
        {{ title }}
      </span>
      <span
        v-if="!expanded"
        class="elk-mono hidden max-w-40 truncate text-xs text-[#64727f] sm:block"
      >
        {{ lastLine }}
      </span>
      <UIcon
        :name="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
        class="size-4 shrink-0 text-[#64727f]"
      />
    </button>

    <div
      v-show="expanded"
      ref="termEl"
      class="mt-2 h-48 overflow-hidden rounded-md border border-[#253442] bg-[#111820]"
    />

    <div v-if="status === 'error'" class="mt-2">
      <slot name="error-action" />
    </div>
  </UCard>
</template>
