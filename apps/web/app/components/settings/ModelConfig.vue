<script setup lang="ts">
import { RECOMMENDED_MODELS } from '@elk/agent-core'
import type { ModelConfigPublic, Provider } from '@elk/shared-schema'

const { list, create, remove } = useModelConfigs()
const store = useWorkspaceStore()

const configs = ref<ModelConfigPublic[]>([])
const provider = shallowRef<Provider>('openai')
const displayName = shallowRef('')
const baseUrl = shallowRef('')
const model = shallowRef(RECOMMENDED_MODELS.openai[0] ?? '')
const apiKey = shallowRef('')
const isDefault = shallowRef(true)
const saving = shallowRef(false)
const loading = shallowRef(false)
const errorMessage = shallowRef('')

const providerOptions: Provider[] = ['openai', 'anthropic', 'openai-compatible']
const modelOptions = computed(() => RECOMMENDED_MODELS[provider.value])

watch(provider, () => {
  model.value = modelOptions.value[0] ?? ''
  if (provider.value !== 'openai-compatible') baseUrl.value = ''
})

async function refresh(): Promise<void> {
  loading.value = true
  try {
    const response = await list()
    configs.value = response.configs
    const defaultConfig = response.configs.find((config) => config.is_default)
    store.setDefaultModelConfigId(defaultConfig?.id ?? response.configs[0]?.id ?? null)
  } finally {
    loading.value = false
  }
}

async function onSave(): Promise<void> {
  errorMessage.value = ''
  if (!apiKey.value || !model.value) {
    errorMessage.value = '请填写模型和 API key'
    return
  }
  if (provider.value === 'openai-compatible' && !baseUrl.value) {
    errorMessage.value = '请填写 base URL'
    return
  }

  saving.value = true
  try {
    await create({
      provider: provider.value,
      display_name: displayName.value || undefined,
      base_url: provider.value === 'openai-compatible' ? baseUrl.value : undefined,
      default_model: model.value,
      api_key: apiKey.value,
      is_default: isDefault.value,
    })
    apiKey.value = ''
    displayName.value = ''
    await refresh()
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '保存失败'
  } finally {
    saving.value = false
  }
}

async function onDelete(id: string): Promise<void> {
  await remove(id)
  await refresh()
}

onMounted(() => {
  void refresh()
})
</script>

<template>
  <section class="space-y-6">
    <div class="space-y-2">
      <div
        v-for="config in configs"
        :key="config.id"
        class="flex items-center justify-between gap-3 rounded-md border border-[#c9d3d3] bg-white px-3 py-3"
      >
        <div class="min-w-0">
          <div class="flex min-w-0 items-center gap-2">
            <span class="truncate text-sm font-medium text-[#111820]">
              {{ config.display_name || config.provider }}
            </span>
            <UBadge
              v-if="config.is_default"
              color="primary"
              variant="subtle"
            >
              默认
            </UBadge>
          </div>
          <p class="mt-1 truncate text-xs text-[#64727f]">
            {{ config.default_model }} · {{ config.api_key_masked }}
          </p>
        </div>
        <UButton
          size="xs"
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          aria-label="删除"
          @click="onDelete(config.id)"
        />
      </div>

      <div
        v-if="configs.length === 0 && !loading"
        class="rounded-md border border-dashed border-[#c9d3d3] px-3 py-4 text-sm text-[#64727f]"
      >
        暂无模型配置
      </div>
    </div>

    <form
      class="space-y-3 rounded-md border border-[#c9d3d3] bg-white p-4"
      @submit.prevent="onSave"
    >
      <div class="grid gap-3 sm:grid-cols-2">
        <UFormField label="Provider">
          <USelect
            v-model="provider"
            :items="providerOptions"
            class="w-full"
          />
        </UFormField>

        <UFormField label="显示名">
          <UInput
            v-model="displayName"
            class="w-full"
            placeholder="可选"
          />
        </UFormField>
      </div>

      <UFormField
        v-if="provider === 'openai-compatible'"
        label="Base URL"
      >
        <UInput
          v-model="baseUrl"
          class="w-full"
          placeholder="https://api.deepseek.com/v1"
        />
      </UFormField>

      <div class="grid gap-3 sm:grid-cols-2">
        <UFormField label="模型">
          <USelect
            v-model="model"
            :items="modelOptions"
            class="w-full"
          />
        </UFormField>

        <UFormField label="API key">
          <UInput
            v-model="apiKey"
            class="w-full"
            type="password"
            autocomplete="off"
          />
        </UFormField>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <UCheckbox
          v-model="isDefault"
          label="设为默认"
        />
        <UButton
          type="submit"
          icon="i-lucide-save"
          :loading="saving"
        >
          验证并保存
        </UButton>
      </div>

      <p
        v-if="errorMessage"
        class="text-sm text-[#dc2626]"
      >
        {{ errorMessage }}
      </p>
    </form>
  </section>
</template>
