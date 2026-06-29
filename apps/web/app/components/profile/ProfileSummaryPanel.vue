<script setup lang="ts">
interface AccountInfoRow {
  label: string
  value: string
  mono?: boolean
}

defineProps<{
  displayName: string
  email: string
  initials: string
  avatarUrl: string
  providerLabel: string
  accountRows: AccountInfoRow[]
}>()
</script>

<template>
  <section class="rounded-[12px] border border-white/70 bg-white/76 p-6 shadow-[0_18px_50px_rgba(93,63,45,0.15)] backdrop-blur-md">
    <div class="flex items-start gap-4">
      <span class="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-[#6f9a72] text-xl font-semibold text-white shadow-[0_12px_28px_rgba(68,105,73,0.24)]">
        <img
          v-if="avatarUrl"
          :src="avatarUrl"
          alt=""
          class="size-full object-cover"
        >
        <span v-else>{{ initials }}</span>
      </span>
      <div class="min-w-0">
        <p class="text-xl font-semibold leading-7 text-[#142019]">
          {{ displayName }}
        </p>
        <p class="mt-1 truncate text-sm text-[#7f7166]">
          {{ email || '未公开邮箱' }}
        </p>
        <span class="mt-3 inline-flex items-center gap-2 rounded-full border border-[#d9e6d4] bg-[#edf4e8] px-3 py-1 text-xs font-medium text-[#5f8d66]">
          <span class="size-1.5 rounded-full bg-[#5f8d66]" />
          {{ providerLabel }}
        </span>
      </div>
    </div>

    <dl class="mt-6 divide-y divide-[#eadbc9]">
      <div
        v-for="row in accountRows"
        :key="row.label"
        class="grid gap-2 py-3 sm:grid-cols-[7rem_minmax(0,1fr)]"
      >
        <dt class="text-sm text-[#8e624f]">
          {{ row.label }}
        </dt>
        <dd
          class="min-w-0 break-words text-sm font-medium text-[#2b2018]"
          :class="{ 'elk-mono text-xs leading-6': row.mono }"
        >
          {{ row.value }}
        </dd>
      </div>
    </dl>

    <div class="mt-6 grid gap-3 sm:grid-cols-2">
      <UButton
        to="/projects"
        icon="i-lucide-folder-open"
        color="primary"
        class="justify-center rounded-[10px] bg-[#5f8d66] text-white hover:bg-[#527f59]"
      >
        项目工作台
      </UButton>
      <UButton
        to="/settings"
        icon="i-lucide-sliders-horizontal"
        color="neutral"
        variant="outline"
        class="justify-center rounded-[10px] border-[#dfd3c7] text-[#5e4a3f] hover:text-[#8f4e39]"
      >
        模型设置
      </UButton>
    </div>
  </section>
</template>
