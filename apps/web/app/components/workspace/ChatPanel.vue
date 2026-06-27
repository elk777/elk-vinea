<script setup lang="ts">
import { decideMode } from '@elk/agent-core'
import type { ToolCallFailureResult } from './ToolCallCard.utils'

const store = useWorkspaceStore()
const projectId = computed(() => store.project?.id ?? '')
const agentA = useAgent()
const agentB = useAgentTools(projectId)
const modelConfigs = useModelConfigs()
const { draft, load: loadDraft, clear: clearDraft } = useDraft(() => store.project?.id)
const projectName = computed(() => store.project?.name ?? '工作台')
const lastMode = shallowRef<'A' | 'B'>('A')
const busy = computed(() => agentA.isStreaming.value || agentB.status.value === 'running')
const modelConfigLoading = shallowRef(false)
const modelConfigNotice = shallowRef('')
const hasMessages = computed(() => {
  if (lastMode.value === 'A') {
    return agentA.messages.value.length > 0 || agentA.shellCards.value.length > 0
  }
  return agentB.messages.value.length > 0
})

type RenderPart =
  | { type: 'text'; text: string }
  | { type: 'tool-invocation'; toolInvocation: ToolInvocationLike }
  | { type: string }

interface ToolInvocationLike {
  state: 'partial-call' | 'call' | 'result'
  toolName: string
  args?: unknown
  result?: unknown
}

type ToolCardResult = ToolCallFailureResult & { ok?: boolean }

function messageParts(message: { parts?: RenderPart[] }): RenderPart[] {
  return message.parts ?? []
}

function isTextPart(part: RenderPart): part is { type: 'text'; text: string } {
  return part.type === 'text' && 'text' in part
}

function isToolInvocationPart(
  part: RenderPart,
): part is { type: 'tool-invocation'; toolInvocation: ToolInvocationLike } {
  return part.type === 'tool-invocation' && 'toolInvocation' in part
}

function toArgs(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}

function toToolResult(value: unknown): ToolCardResult | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as ToolCardResult
  }
  return undefined
}

function toolStatus(invocation: ToolInvocationLike): 'running' | 'success' | 'error' {
  if (invocation.state !== 'result') return 'running'
  const result = toToolResult(invocation.result)
  if (result?.ok === false) return 'error'
  if (result?.exit_code != null && result.exit_code !== 0) return 'error'
  return 'success'
}

async function loadDefaultModelConfigId(): Promise<void> {
  if (store.defaultModelConfigId) return
  modelConfigLoading.value = true
  try {
    const response = await modelConfigs.list()
    const defaultConfig = response.configs.find((config) => config.is_default)
    store.setDefaultModelConfigId(defaultConfig?.id ?? response.configs[0]?.id ?? null)
  } catch {
    modelConfigNotice.value = '请先在设置页配置模型'
  } finally {
    modelConfigLoading.value = false
  }
}

watch(
  () => store.project?.id,
  () => {
    void loadDraft()
  },
  { immediate: true },
)

onMounted(() => {
  void loadDefaultModelConfigId()
})

async function onSend(): Promise<void> {
  const text = draft.value.trim()
  if (!text || busy.value || !store.project) return
  const modelConfigId = store.defaultModelConfigId
  if (!modelConfigId) {
    modelConfigNotice.value = '请先在设置页配置模型'
    return
  }

  const project = store.project
  await clearDraft()
  modelConfigNotice.value = ''
  const mode = decideMode({
    currentVersion: project.current_version,
    userMessage: text,
  })
  lastMode.value = mode
  if (mode === 'A') {
    await agentA.send({
      projectId: project.id,
      mode,
      userMessage: text,
      modelConfigId,
    })
    return
  }

  await agentB.sendToolMode(text, modelConfigId)
}

async function onFeedError(payload: { toolName: string; summary: string }): Promise<void> {
  if (busy.value) return
  const modelConfigId = store.defaultModelConfigId
  if (!modelConfigId) {
    modelConfigNotice.value = '请先在设置页配置模型'
    return
  }
  lastMode.value = 'B'
  await agentB.sendToolMode(payload.summary, modelConfigId)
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
      <div v-if="hasMessages" class="space-y-3">
        <template v-if="lastMode === 'A'">
          <div
            v-for="message in agentA.messages.value"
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
            v-for="card in agentA.shellCards.value"
            :key="card.id"
            class="elk-mono flex items-center gap-2 rounded-md bg-[#111820] px-3 py-2 text-xs text-[#d7e1e4]"
          >
            <span :class="shellStatusClass[card.status]">●</span>
            <span class="min-w-0 flex-1 truncate">$ {{ card.command }}</span>
            <span class="uppercase text-[#8fa3aa]">{{ card.status }}</span>
          </div>
        </template>

        <template v-else>
          <div
            v-for="message in agentB.messages.value"
            :key="message.id"
            class="space-y-2"
          >
            <div
              v-for="(part, index) in messageParts(message)"
              :key="`${message.id}-${index}`"
              class="flex"
              :class="message.role === 'user' ? 'justify-end' : 'justify-start'"
            >
              <p
                v-if="isTextPart(part)"
                class="max-w-[78%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm leading-6 shadow-sm"
                :class="message.role === 'user'
                  ? 'bg-[#0f766e] text-white'
                  : 'border border-[#c9d3d3] bg-white text-[#111820]'"
              >
                {{ part.text }}
              </p>

              <WorkspaceToolCallCard
                v-else-if="isToolInvocationPart(part)"
                class="max-w-full flex-1"
                :tool-name="part.toolInvocation.toolName"
                :args="toArgs(part.toolInvocation.args)"
                :status="toolStatus(part.toolInvocation)"
                :result="toToolResult(part.toolInvocation.result)"
                @feed-error="onFeedError"
              />
            </div>
          </div>
        </template>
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
      <p
        v-if="(!store.defaultModelConfigId && !modelConfigLoading) || modelConfigNotice"
        class="mb-2 text-xs text-[#b45309]"
      >
        {{ modelConfigNotice || '请先在设置页配置模型' }}
        <NuxtLink
          to="/settings"
          class="font-medium text-[#0f766e] underline underline-offset-2"
        >
          去设置
        </NuxtLink>
      </p>
      <div
        v-if="lastMode === 'B' && busy"
        class="mb-2 flex items-center gap-2"
      >
        <UButton
          size="xs"
          variant="soft"
          icon="i-lucide-pause"
          @click="agentB.pause()"
        >
          暂停
        </UButton>
        <UButton
          size="xs"
          color="error"
          variant="soft"
          icon="i-lucide-square"
          @click="agentB.cancel()"
        >
          取消
        </UButton>
      </div>
      <div class="flex items-end gap-2">
        <UTextarea
          v-model="draft"
          :rows="2"
          class="min-w-0 flex-1"
          :disabled="busy"
          placeholder="描述你想要的功能..."
          @keydown.enter.exact.prevent="onSend"
        />
        <UButton
          icon="i-lucide-send"
          class="h-10"
          :loading="busy"
          :disabled="!store.defaultModelConfigId || modelConfigLoading"
          @click="onSend"
        >
          发送
        </UButton>
      </div>
    </footer>
  </section>
</template>
