<script setup lang="ts">
interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
}

const store = useWorkspaceStore()
const emit = defineEmits<{
  send: [text: string]
}>()
const messages = ref<ChatMessage[]>([])
const draft = shallowRef('')
const projectName = computed(() => store.project?.name ?? '工作台')

function createMessageId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${messages.value.length}`
}

function onSend(): void {
  const text = draft.value.trim()
  if (!text) return

  messages.value.push({ id: createMessageId(), role: 'user', text })
  emit('send', text)
  draft.value = ''
}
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
      <div v-if="messages.length > 0" class="space-y-3">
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
      </div>

      <WorkspaceTerminalCard
        v-if="false"
        title="npm install"
        status="running"
      />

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
          placeholder="描述你想要的功能..."
          @keydown.enter.exact.prevent="onSend"
        />
        <UButton icon="i-lucide-send" class="h-10" @click="onSend">
          发送
        </UButton>
      </div>
    </footer>
  </section>
</template>
