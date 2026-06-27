<script setup lang="ts">
import { decideMode } from '@elk/agent-core'

const store = useWorkspaceStore()
const { messages, isStreaming, shellCards, send } = useAgent()
const { draft, load: loadDraft, clear: clearDraft } = useDraft(() => store.project?.id)
const projectName = computed(() => store.project?.name ?? '工作台')
const PLACEHOLDER_MODEL_CONFIG_ID = '00000000-0000-0000-0000-000000000000'

watch(
  () => store.project?.id,
  () => {
    void loadDraft()
  },
  { immediate: true },
)

async function onSend(): Promise<void> {
  const text = draft.value.trim()
  if (!text || isStreaming.value || !store.project) return

  const project = store.project
  await clearDraft()
  const mode = decideMode({
    currentVersion: project.current_version,
    userMessage: text,
  })
  await send({
    projectId: project.id,
    mode,
    userMessage: text,
    modelConfigId: PLACEHOLDER_MODEL_CONFIG_ID,
  })
}

const shellStatusClass = computed(() => ({
  queued: 'text-[#f2b84b]',
  running: 'text-[#f2b84b]',
  success: 'text-[#22c55e]',
  error: 'text-[#ef4444]',
}))
</script>

<template>
  <section class="flex h-full min-w-0 flex-col border-r border-[#c9d3d3] bg-[#f7f9f8]">
    <header class="flex h-12 items-center justify-between border-b border-[#c9d3d3] bg-white/80 px-4">
      <h2 class="truncate text-sm font-semibold text-[#111820]">
        {{ projectName }}
      </h2>
      <span class="elk-mono text-[11px] uppercase text-[#0f766e]">agent</span>
    </header>

    <div class="min-h-0 flex-1 overflow-auto p-4">
      <div v-if="messages.length > 0 || shellCards.length > 0" class="space-y-3">
        <div
          v-for="message in messages"
          :key="message.id"
          class="flex"
          :class="message.role === 'user' ? 'justify-end' : 'justify-start'"
        >
          <p
            class="max-w-[78%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm leading-6 shadow-sm"
            :class="message.role === 'user'
              ? 'bg-[#0f766e] text-white'
              : 'border border-[#c9d3d3] bg-white text-[#111820]'"
          >
            {{ message.text }}
          </p>
        </div>

        <div
          v-for="card in shellCards"
          :key="card.id"
          class="elk-mono flex items-center gap-2 rounded-md bg-[#111820] px-3 py-2 text-xs text-[#d7e1e4]"
        >
          <span :class="shellStatusClass[card.status]">●</span>
          <span class="min-w-0 flex-1 truncate">$ {{ card.command }}</span>
          <span class="uppercase text-[#8fa3aa]">{{ card.status }}</span>
        </div>
      </div>

      <div v-else class="flex h-full items-center justify-center px-6 text-center text-sm text-[#64727f]">
        <div>
          <p class="elk-mono text-xs uppercase text-[#0f766e]">
            no messages
          </p>
          <p class="mt-2">
            输入需求后，消息会出现在这里。
          </p>
        </div>
      </div>
    </div>

    <footer class="border-t border-[#c9d3d3] bg-white/90 p-3">
      <div class="flex items-end gap-2">
        <UTextarea
          v-model="draft"
          :rows="2"
          class="min-w-0 flex-1"
          :disabled="isStreaming"
          placeholder="描述你想要的功能..."
          @keydown.enter.exact.prevent="onSend"
        />
        <UButton
          icon="i-lucide-send"
          class="h-10"
          :loading="isStreaming"
          @click="onSend"
        >
          发送
        </UButton>
      </div>
    </footer>
  </section>
</template>
