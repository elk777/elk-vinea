<script setup lang="ts">
import { RECOMMENDED_MODELS } from '@elk/agent-core'
import type {
  ModelAuthMethod,
  ModelConfigPublic,
  ModelProbeItem,
  ModelProbeResponse,
  ModelProviderHint,
  Provider,
} from '@elk/shared-schema'

interface ProtocolOption {
  value: ModelProviderHint | 'gemini'
  title: string
  caption: string
  disabled?: boolean
}

interface AuthMethodOption {
  value: ModelAuthMethod
  title: string
  caption: string
  disabled?: boolean
}

const modelConfigs = useModelConfigs()
const store = useWorkspaceStore()
const toast = useToast()

const configs = ref<ModelConfigPublic[]>([])
const selectedConfigId = shallowRef('')
const providerHint = shallowRef<ModelProviderHint>('auto')
const provider = shallowRef<Provider>('openai-compatible')
const authMethod = shallowRef<ModelAuthMethod>('bearer')
const displayName = shallowRef('')
const baseUrl = shallowRef('')
const model = shallowRef(RECOMMENDED_MODELS['openai-compatible'][0] ?? '')
const apiKey = shallowRef('')
const isDefault = shallowRef(true)
const manualModel = shallowRef(false)
const loading = shallowRef(false)
const probing = shallowRef(false)
const testing = shallowRef(false)
const saving = shallowRef(false)
const deletingId = shallowRef('')
const errorMessage = shallowRef('')
const infoMessage = shallowRef('')
const probeResult = shallowRef<ModelProbeResponse | null>(null)
const preserveModelOnProviderChange = shallowRef(false)

const protocolOptions: ProtocolOption[] = [
  { value: 'auto', title: '自动识别', caption: '先探测协议' },
  { value: 'openai-compatible', title: 'OpenAI Chat', caption: '兼容 /chat/completions' },
  { value: 'anthropic-compatible', title: 'Anthropic Messages', caption: '原生 /messages' },
  { value: 'openai', title: 'OpenAI 官方', caption: 'api.openai.com' },
  { value: 'anthropic', title: 'Anthropic 官方', caption: 'api.anthropic.com' },
  { value: 'gemini', title: 'Gemini', caption: '后续支持', disabled: true },
]

const compatibleProviders = new Set<Provider>(['openai-compatible', 'anthropic-compatible'])
const selectedConfig = computed(() => configs.value.find((config) => config.id === selectedConfigId.value) ?? null)
const authMethodOptions = computed<AuthMethodOption[]>(() => {
  if (provider.value === 'anthropic-compatible') {
    return [
      { value: 'bearer', title: 'ANTHROPIC_AUTH_TOKEN', caption: 'Authorization: Bearer' },
      { value: 'api-key', title: 'ANTHROPIC_API_KEY', caption: 'x-api-key' },
    ]
  }

  if (provider.value === 'anthropic') {
    return [
      { value: 'api-key', title: 'ANTHROPIC_API_KEY', caption: 'x-api-key' },
    ]
  }

  return [
    { value: 'bearer', title: 'Authorization Bearer', caption: 'OpenAI 默认' },
  ]
})
const modelItems = computed<ModelProbeItem[]>(() => {
  const probed = probeResult.value?.models ?? []
  if (probed.length > 0) return probed
  return (RECOMMENDED_MODELS[provider.value] ?? []).map((id) => ({ id }))
})
const providerLabel = computed(() => labelProvider(provider.value))
const canUseBaseUrl = computed(() => compatibleProviders.has(provider.value) || providerHint.value === 'auto')
const probeSummary = computed(() => {
  if (!probeResult.value) return null
  return {
    protocol: labelProvider(probeResult.value.provider),
    count: String(probeResult.value.models.length),
    latency: `${probeResult.value.latency_ms} ms`,
    capabilities: probeResult.value.capabilities,
    source: probeResult.value.probe_source === 'chat-test' ? '真实请求' : '模型列表',
    auth: labelAuthMethod(probeResult.value.auth_method, probeResult.value.provider),
  }
})
const authMethodHint = computed(() => {
  if (provider.value === 'anthropic-compatible') {
    return 'Anthropic Messages 公益站通常使用 ANTHROPIC_AUTH_TOKEN。'
  }
  if (provider.value === 'anthropic') {
    return 'Anthropic 官方通常使用 ANTHROPIC_API_KEY。'
  }
  return 'OpenAI Chat 默认使用 Authorization Bearer。'
})

watch(provider, (value, oldValue) => {
  if (preserveModelOnProviderChange.value) {
    preserveModelOnProviderChange.value = false
    return
  }
  const previousRecommendedModels = oldValue ? RECOMMENDED_MODELS[oldValue] ?? [] : []
  if (!model.value || previousRecommendedModels.includes(model.value)) {
    model.value = RECOMMENDED_MODELS[value]?.[0] ?? ''
  }
})

function setProviderAndKeepModel(value: Provider): void {
  if (provider.value === value) return
  preserveModelOnProviderChange.value = true
  provider.value = value
}

function labelProvider(value: Provider): string {
  if (value === 'openai') return 'OpenAI'
  if (value === 'anthropic') return 'Anthropic'
  if (value === 'openai-compatible') return 'OpenAI Chat'
  return 'Anthropic Messages'
}

function defaultAuthMethod(value: Provider): ModelAuthMethod {
  if (value === 'anthropic') return 'api-key'
  return 'bearer'
}

function normalizeBaseUrlInput(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

function labelAuthMethod(value: ModelAuthMethod, targetProvider = provider.value): string {
  if (targetProvider === 'anthropic-compatible') {
    return value === 'bearer' ? 'ANTHROPIC_AUTH_TOKEN' : 'ANTHROPIC_API_KEY'
  }
  if (targetProvider === 'anthropic') {
    return value === 'api-key' ? 'ANTHROPIC_API_KEY' : 'ANTHROPIC_AUTH_TOKEN'
  }
  return 'Authorization Bearer'
}

function providerDotClass(value: Provider): string {
  if (value === 'openai') return 'bg-[#4776b7]'
  if (value === 'anthropic') return 'bg-[#c9862d]'
  if (value === 'anthropic-compatible') return 'bg-[#8f6db7]'
  return 'bg-[#4f8f65]'
}

function selectProtocol(value: ProtocolOption['value']): void {
  const option = protocolOptions.find((item) => item.value === value)
  if (option?.disabled) {
    infoMessage.value = 'Gemini 协议需要单独接入 SDK，后续版本再开放。'
    return
  }

  providerHint.value = value as ModelProviderHint
  probeResult.value = null
  infoMessage.value = ''
  errorMessage.value = ''
  if (value !== 'auto') {
    provider.value = value as Provider
    authMethod.value = defaultAuthMethod(provider.value)
  }
}

function readError(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const data = error as {
      data?: { message?: unknown; statusMessage?: unknown }
      statusMessage?: unknown
      message?: unknown
    }
    if (typeof data.data?.message === 'string') return data.data.message
    if (typeof data.data?.statusMessage === 'string') return data.data.statusMessage
    if (typeof data.statusMessage === 'string') return data.statusMessage
    if (typeof data.message === 'string') return data.message
  }
  if (error instanceof Error) return error.message
  return fallback
}

function configSubtitle(config: ModelConfigPublic): string {
  const modelName = config.default_model ?? '未选择模型'
  const configAuthMethod = config.auth_method ?? defaultAuthMethod(config.provider)
  return `${labelProvider(config.provider)} · ${labelAuthMethod(configAuthMethod, config.provider)} · ${modelName} · ${config.api_key_masked}`
}

function selectConfig(config: ModelConfigPublic): void {
  selectedConfigId.value = config.id
  setProviderAndKeepModel(config.provider)
  providerHint.value = config.provider
  authMethod.value = config.auth_method ?? defaultAuthMethod(config.provider)
  displayName.value = config.display_name ?? ''
  baseUrl.value = config.base_url ?? ''
  model.value = config.default_model ?? RECOMMENDED_MODELS[config.provider]?.[0] ?? ''
  apiKey.value = ''
  isDefault.value = config.is_default
  manualModel.value = false
  probeResult.value = null
  infoMessage.value = '已载入配置，可填写新的 API Key 后另存或重新验证。'
}

function newConfig(): void {
  selectedConfigId.value = ''
  providerHint.value = 'auto'
  provider.value = 'openai-compatible'
  authMethod.value = 'bearer'
  displayName.value = ''
  baseUrl.value = ''
  model.value = RECOMMENDED_MODELS['openai-compatible'][0] ?? ''
  apiKey.value = ''
  isDefault.value = configs.value.length === 0
  manualModel.value = false
  probeResult.value = null
  errorMessage.value = ''
  infoMessage.value = ''
}

async function refresh(): Promise<void> {
  loading.value = true
  try {
    const response = await modelConfigs.list()
    configs.value = response.configs
    const defaultConfig = response.configs.find((config) => config.is_default)
    store.setDefaultModelConfigId(defaultConfig?.id ?? response.configs[0]?.id ?? null)
    if (!selectedConfigId.value && response.configs[0]) selectConfig(response.configs[0])
    if (response.configs.length === 0) newConfig()
  } finally {
    loading.value = false
  }
}

function validateProbeInput(): boolean {
  errorMessage.value = ''
  infoMessage.value = ''
  if (!apiKey.value.trim()) {
    errorMessage.value = '请先填写 API Key'
    return false
  }
  if (compatibleProviders.has(providerHint.value as Provider) && !baseUrl.value.trim()) {
    errorMessage.value = '兼容协议需要填写 Base URL，或切换到官方协议'
    return false
  }
  return true
}

async function onProbe(): Promise<void> {
  if (!validateProbeInput()) return
  probing.value = true
  try {
    const result = await modelConfigs.probe({
      provider_hint: providerHint.value,
      base_url: baseUrl.value.trim() || undefined,
      api_key: apiKey.value.trim(),
      auth_method: authMethod.value,
      probe_model: model.value.trim() || undefined,
    })
    probeResult.value = result
    setProviderAndKeepModel(result.provider)
    authMethod.value = result.auth_method
    baseUrl.value = normalizeBaseUrlInput(baseUrl.value)
    if (result.models[0]) model.value = result.models[0].id
    manualModel.value = false
    infoMessage.value = result.probe_source === 'chat-test'
      ? `${labelProvider(result.provider)} 真实请求连通，已使用 ${result.models[0]?.id ?? '当前模型'}。`
      : `已识别为 ${labelProvider(result.provider)}，拉取到 ${result.models.length} 个模型。`
  } catch (error) {
    errorMessage.value = readError(error, '模型拉取失败')
  } finally {
    probing.value = false
  }
}

function buildConfigBody() {
  const selectedModel = model.value.trim()
  if (!selectedModel) throw new Error('请填写或选择模型')
  if (!apiKey.value.trim()) throw new Error('请填写 API Key')
  if (compatibleProviders.has(provider.value) && !baseUrl.value.trim()) {
    throw new Error('兼容端点需要填写 Base URL')
  }

  return {
    provider: provider.value,
    display_name: displayName.value.trim() || undefined,
    base_url: compatibleProviders.has(provider.value) ? baseUrl.value.trim() : undefined,
    default_model: selectedModel,
    api_key: apiKey.value.trim(),
    auth_method: authMethod.value,
    is_default: isDefault.value,
  }
}

async function onTest(): Promise<void> {
  errorMessage.value = ''
  infoMessage.value = ''
  let body: ReturnType<typeof buildConfigBody>
  try {
    body = buildConfigBody()
  } catch (error) {
    errorMessage.value = readError(error, '请补全模型配置')
    return
  }

  testing.value = true
  try {
    const result = await modelConfigs.test(body)
    if (result.provider && result.provider !== provider.value) {
      setProviderAndKeepModel(result.provider)
      providerHint.value = result.provider
      authMethod.value = result.auth_method ?? defaultAuthMethod(result.provider)
      probeResult.value = null
      infoMessage.value = `模型测试通过，已自动校正为 ${labelProvider(result.provider)}。`
    } else {
      infoMessage.value = '模型测试通过，可以保存。'
    }
  } catch (error) {
    errorMessage.value = readError(error, '模型测试失败')
  } finally {
    testing.value = false
  }
}

async function onSave(): Promise<void> {
  errorMessage.value = ''
  infoMessage.value = ''
  let body: ReturnType<typeof buildConfigBody>
  try {
    body = buildConfigBody()
  } catch (error) {
    errorMessage.value = readError(error, '请补全模型配置')
    return
  }

  saving.value = true
  try {
    const created = await modelConfigs.create(body)
    toast.add({ title: '模型配置已保存', description: created.default_model ?? body.default_model, color: 'success' })
    apiKey.value = ''
    selectedConfigId.value = created.id
    await refresh()
  } catch (error) {
    errorMessage.value = readError(error, '保存失败')
  } finally {
    saving.value = false
  }
}

async function onDelete(id: string): Promise<void> {
  deletingId.value = id
  try {
    await modelConfigs.remove(id)
    toast.add({ title: '模型配置已删除', color: 'success' })
    if (selectedConfigId.value === id) selectedConfigId.value = ''
    await refresh()
  } catch (error) {
    errorMessage.value = readError(error, '删除失败')
  } finally {
    deletingId.value = ''
  }
}

onMounted(() => {
  void refresh()
})
</script>

<template>
  <section class="grid gap-6 lg:grid-cols-[25rem_minmax(0,1fr)]">
    <aside class="rounded-[8px] border border-[#d8e1e8] bg-white shadow-[0_18px_48px_rgba(51,72,92,0.08)]">
      <div class="flex min-h-18 items-center justify-between gap-4 border-b border-[#e5ebef] px-5 py-4">
        <div>
          <h2 class="text-lg font-semibold tracking-normal text-[#17202c]">
            已配置
          </h2>
          <p class="mt-1 text-xs text-[#667487]">
            {{ loading ? '正在同步配置' : `${configs.length} 个模型入口` }}
          </p>
        </div>
        <UButton
          icon="i-lucide-plus"
          color="neutral"
          variant="outline"
          class="rounded-[8px]"
          @click="newConfig"
        >
          新配置
        </UButton>
      </div>

      <div class="grid gap-3 p-4">
        <button
          v-for="config in configs"
          :key="config.id"
          type="button"
          class="grid min-h-28 grid-cols-[1fr_auto] gap-3 rounded-[8px] border bg-white p-4 text-left transition hover:border-[#8fc1a0] hover:bg-[#f7fbf8]"
          :class="selectedConfigId === config.id ? 'border-[#8fc1a0] bg-[#f7fbf8] shadow-[inset_4px_0_0_#4f8f65]' : 'border-[#dfe7ed]'"
          @click="selectConfig(config)"
        >
          <span class="min-w-0">
            <span class="flex items-center gap-2 text-base font-semibold text-[#17202c]">
              <span class="size-2.5 rounded-[3px]" :class="providerDotClass(config.provider)" />
              <span class="truncate">{{ config.display_name || labelProvider(config.provider) }}</span>
            </span>
            <span class="mt-2 block text-sm leading-6 text-[#667487]">
              {{ configSubtitle(config) }}
            </span>
            <span class="mt-3 flex flex-wrap gap-1.5">
              <UBadge v-if="config.is_default" color="primary" variant="subtle">默认</UBadge>
              <UBadge color="neutral" variant="subtle">{{ labelProvider(config.provider) }}</UBadge>
            </span>
          </span>
          <span class="flex flex-col items-end justify-between gap-3">
            <span class="text-xs font-semibold text-[#377a4e]">可用</span>
            <UButton
              icon="i-lucide-trash-2"
              size="xs"
              color="error"
              variant="ghost"
              aria-label="删除模型配置"
              :loading="deletingId === config.id"
              @click.stop="onDelete(config.id)"
            />
          </span>
        </button>

        <div
          v-if="configs.length === 0 && !loading"
          class="rounded-[8px] border border-dashed border-[#c9d3d3] p-6 text-sm leading-6 text-[#667487]"
        >
          暂无模型配置。填写 Base URL 和 API Key 后，可以先拉取模型再保存。
        </div>
      </div>
    </aside>

    <form
      class="rounded-[8px] border border-[#d8e1e8] bg-white p-5 shadow-[0_18px_48px_rgba(51,72,92,0.08)]"
      @submit.prevent="onSave"
    >
      <div class="grid gap-2 rounded-[8px] border border-[#dce7e2] bg-[#f7faf8] p-1.5 sm:grid-cols-2 xl:grid-cols-6">
        <button
          v-for="option in protocolOptions"
          :key="option.value"
          type="button"
          class="min-h-14 rounded-[7px] border px-3 py-2 text-left transition"
          :class="[
            option.value === providerHint
              ? 'border-[#83b996] bg-white text-[#244835] shadow-[0_8px_18px_rgba(79,143,101,0.12)]'
              : 'border-transparent text-[#526174] hover:bg-white/80',
            option.disabled ? 'cursor-not-allowed opacity-50' : '',
          ]"
          @click="selectProtocol(option.value)"
        >
          <span class="block text-sm font-semibold">{{ option.title }}</span>
          <span class="mt-1 block text-xs text-[#7d8a9a]">{{ option.caption }}</span>
        </button>
      </div>

      <div class="mt-6 grid gap-4 xl:grid-cols-2">
        <UFormField label="显示名">
          <UInput
            v-model="displayName"
            size="xl"
            class="w-full"
            placeholder="例如：公益站 Claude"
          />
          <template #hint>
            用于工作台里区分不同 Key。
          </template>
        </UFormField>

        <UFormField label="API Key">
          <UInput
            v-model="apiKey"
            size="xl"
            class="w-full"
            type="password"
            autocomplete="off"
            placeholder="sk-..."
          />
          <template #hint>
            仅后端加密保存。
          </template>
        </UFormField>

        <UFormField label="认证字段" class="xl:col-span-2">
          <div class="grid gap-2 sm:grid-cols-2">
            <button
              v-for="option in authMethodOptions"
              :key="option.value"
              type="button"
              class="min-h-16 rounded-[8px] border px-4 py-3 text-left transition"
              :class="[
                option.value === authMethod
                  ? 'border-[#83b996] bg-[#f7fbf8] text-[#244835] shadow-[inset_4px_0_0_#4f8f65]'
                  : 'border-[#d8e1e8] bg-white text-[#526174] hover:border-[#8fc1a0]',
                option.disabled ? 'cursor-not-allowed opacity-50' : '',
              ]"
              :disabled="option.disabled"
              @click="authMethod = option.value"
            >
              <span class="block text-sm font-semibold">{{ option.title }}</span>
              <span class="mt-1 block text-xs text-[#7d8a9a]">{{ option.caption }}</span>
            </button>
          </div>
          <p class="mt-2 text-xs leading-5 text-[#667487]">
            {{ authMethodHint }}
          </p>
        </UFormField>

        <UFormField
          v-if="canUseBaseUrl"
          label="Base URL"
          class="xl:col-span-2"
        >
          <div class="grid gap-2 sm:grid-cols-[1fr_auto]">
            <UInput
              v-model="baseUrl"
              size="xl"
              class="w-full"
              placeholder="https://proxy.example.com/anthropic"
            />
            <UButton
              type="button"
              icon="i-lucide-radar"
              color="neutral"
              variant="outline"
              class="justify-center rounded-[8px]"
              :loading="probing"
              @click="onProbe"
            >
              探测连接
            </UButton>
          </div>
          <template #hint>
            填写服务商给出的请求地址；探测会兼容原始路径和 /v1 路径。
          </template>
        </UFormField>

        <UFormField label="模型" class="xl:col-span-2">
          <div class="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <UInput
              v-if="manualModel"
              v-model="model"
              size="xl"
              class="w-full"
              placeholder="手动输入模型 ID"
            />
            <USelect
              v-else
              v-model="model"
              size="xl"
              class="w-full"
              :items="modelItems.map((item) => item.id)"
            />
            <UButton
              type="button"
              icon="i-lucide-list-restart"
              color="neutral"
              variant="outline"
              class="justify-center rounded-[8px]"
              :loading="probing"
              @click="onProbe"
            >
              拉取模型
            </UButton>
            <UButton
              type="button"
              color="neutral"
              variant="ghost"
              class="justify-center rounded-[8px]"
              @click="manualModel = !manualModel"
            >
              {{ manualModel ? '选择列表' : '手动输入' }}
            </UButton>
          </div>
          <template #hint>
            拉取失败时可切换为手动输入模型 ID。
          </template>
        </UFormField>
      </div>

      <section class="mt-6 grid gap-4 border-t border-[#e5ebef] pt-5 xl:grid-cols-[1fr_20rem]">
        <div class="rounded-[8px] border border-[#dce6ec] bg-[#fbfdfe] p-3">
          <div v-if="modelItems.length > 0" class="grid gap-1">
            <button
              v-for="item in modelItems.slice(0, 5)"
              :key="item.id"
              type="button"
              class="grid min-h-12 grid-cols-[auto_1fr_auto] items-center gap-3 rounded-[7px] px-3 text-left transition hover:bg-[#edf8f5]"
              :class="item.id === model ? 'bg-[#edf8f5] text-[#0d776d]' : 'text-[#17202c]'"
              @click="model = item.id; manualModel = false"
            >
              <span
                class="size-4 rounded-full border-2"
                :class="item.id === model ? 'border-[5px] border-[#0eaa9b]' : 'border-[#9db0bf]'"
              />
              <span class="min-w-0">
                <span class="block truncate text-sm font-semibold">{{ item.id }}</span>
                <span class="mt-0.5 block truncate text-xs text-[#738195]">
                  {{ item.display_name || `${providerLabel} · 可用于生成项目` }}
                </span>
              </span>
              <UBadge :color="item.id === model ? 'primary' : 'neutral'" variant="subtle">
                {{ item.id === model ? '已选' : '可用' }}
              </UBadge>
            </button>
          </div>
          <p v-else class="p-5 text-sm text-[#667487]">
            暂无模型列表，可先拉取模型，或切换手动输入。
          </p>
        </div>

        <aside class="rounded-[8px] border border-[#cfe3d6] bg-[#f7fbf8] p-4">
          <div class="mb-4 flex items-center justify-between gap-3">
            <h3 class="text-base font-semibold text-[#17202c]">
              探测结果
            </h3>
            <UBadge :color="probeSummary ? 'primary' : 'neutral'" variant="subtle">
              {{ probeSummary ? '已连接' : '未探测' }}
            </UBadge>
          </div>

          <dl class="grid gap-3 text-sm">
            <div class="flex justify-between gap-4">
              <dt class="text-[#526174]">协议</dt>
              <dd class="font-semibold text-[#1f5132]">{{ probeSummary?.protocol || providerLabel }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt class="text-[#526174]">认证</dt>
              <dd class="font-semibold text-[#1f5132]">{{ probeSummary?.auth || labelAuthMethod(authMethod) }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt class="text-[#526174]">来源</dt>
              <dd class="font-semibold text-[#1f5132]">{{ probeSummary?.source || '-' }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt class="text-[#526174]">模型数</dt>
              <dd class="font-semibold text-[#1f5132]">{{ probeSummary?.count || '-' }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt class="text-[#526174]">延迟</dt>
              <dd class="font-semibold text-[#1f5132]">{{ probeSummary?.latency || '-' }}</dd>
            </div>
          </dl>

          <div class="mt-4 flex flex-wrap gap-1.5">
            <UBadge
              v-for="capability in probeSummary?.capabilities || ['chat']"
              :key="capability"
              color="neutral"
              variant="subtle"
            >
              {{ capability }}
            </UBadge>
          </div>
        </aside>
      </section>

      <div
        v-if="errorMessage || infoMessage"
        class="mt-5 rounded-[8px] border px-4 py-3 text-sm"
        :class="errorMessage ? 'border-[#f2c7c7] bg-[#fff5f5] text-[#b75d5d]' : 'border-[#cfe3d6] bg-[#f7fbf8] text-[#377a4e]'"
      >
        {{ errorMessage || infoMessage }}
      </div>

      <footer class="mt-6 flex flex-col gap-4 border-t border-[#e5ebef] pt-5 sm:flex-row sm:items-center sm:justify-between">
        <UCheckbox
          v-model="isDefault"
          label="设为项目默认模型"
        />
        <div class="flex flex-col gap-2 sm:flex-row">
          <UButton
            type="button"
            icon="i-lucide-zap"
            color="neutral"
            variant="outline"
            class="justify-center rounded-[8px]"
            :loading="testing"
            @click="onTest"
          >
            测试一次
          </UButton>
          <UButton
            type="submit"
            icon="i-lucide-save"
            class="justify-center rounded-[8px] bg-[#0eaa9b] text-white hover:bg-[#0b9388]"
            :loading="saving"
          >
            保存配置
          </UButton>
        </div>
      </footer>
    </form>
  </section>
</template>
