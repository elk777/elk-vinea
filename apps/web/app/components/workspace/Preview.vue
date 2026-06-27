<script setup lang="ts">
type PreviewDevice = 'desktop' | 'tablet' | 'mobile'

const { previewUrl: previewSrc } = useWebContainer()
const device = shallowRef<PreviewDevice>('desktop')
const iframeKey = shallowRef(0)
const widths = {
  desktop: '100%',
  tablet: '768px',
  mobile: '375px',
} as const
const devices: Array<{
  value: PreviewDevice
  label: string
  icon: string
}> = [
  { value: 'desktop', label: '桌面', icon: 'i-lucide-monitor' },
  { value: 'tablet', label: '平板', icon: 'i-lucide-tablet' },
  { value: 'mobile', label: '手机', icon: 'i-lucide-smartphone' },
]
const currentWidth = computed(() => widths[device.value])
const hasPreview = computed(() => previewSrc.value.length > 0)

function setDevice(value: PreviewDevice): void {
  device.value = value
}

function refresh(): void {
  iframeKey.value += 1
}

function openNewTab(): void {
  if (!previewSrc.value) return
  window.open(previewSrc.value, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <section class="flex h-full min-w-0 flex-col bg-[#e8eeee]">
    <header class="flex h-12 items-center gap-2 border-b border-[#c9d3d3] bg-white/90 px-3">
      <UButtonGroup size="xs">
        <UButton
          v-for="item in devices"
          :key="item.value"
          :icon="item.icon"
          :variant="device === item.value ? 'solid' : 'ghost'"
          color="neutral"
          @click="setDevice(item.value)"
        >
          {{ item.label }}
        </UButton>
      </UButtonGroup>

      <div class="flex-1" />

      <UTooltip text="刷新">
        <UButton
          icon="i-lucide-refresh-cw"
          size="xs"
          variant="ghost"
          color="neutral"
          aria-label="刷新预览"
          @click="refresh"
        />
      </UTooltip>
      <UTooltip text="新标签打开">
        <UButton
          icon="i-lucide-external-link"
          size="xs"
          variant="ghost"
          color="neutral"
          aria-label="新标签打开预览"
          :disabled="!hasPreview"
          @click="openNewTab"
        />
      </UTooltip>
    </header>

    <div class="min-h-0 flex-1 overflow-auto p-4">
      <div class="flex h-full justify-center">
        <iframe
          v-if="previewSrc"
          :key="iframeKey"
          :src="previewSrc"
          title="项目预览"
          class="h-full rounded-md border border-[#c9d3d3] bg-white shadow-sm"
          :style="{ width: currentWidth }"
        />

        <div
          v-else
          class="flex h-full w-full items-center justify-center rounded-lg border border-dashed border-[#aebbbb] bg-white/80 px-6 text-center text-sm text-[#64727f]"
        >
          <div>
            <p class="elk-mono text-xs uppercase text-[#0f766e]">
              preview standby
            </p>
            <p class="mt-2">
              预览将在 dev server 启动后显示
            </p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
