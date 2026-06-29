<template>
  <main class="min-h-screen bg-[#f6f9f7] px-4 py-8 text-[#17202c] sm:px-6 lg:px-10">
    <div class="mx-auto max-w-7xl">
      <header class="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p class="text-sm font-medium text-[#4f8f65]">
            Model gateway
          </p>
          <h1 class="mt-2 text-3xl font-semibold tracking-normal text-[#17202c]">
            模型配置中心
          </h1>
          <p class="mt-2 max-w-2xl text-sm leading-6 text-[#667487]">
            接入官方 Key、公益站和兼容中转，选择项目默认模型。
          </p>
        </div>
        <div class="inline-flex w-fit rounded-[8px] border border-[#d8e1e8] bg-white p-1 text-sm font-medium text-[#526174]">
          <span class="rounded-[6px] bg-[#17202c] px-4 py-2 text-white">模型</span>
          <NuxtLink class="px-4 py-2 transition hover:text-[#17202c]" to="/profile">账户</NuxtLink>
          <NuxtLink class="px-4 py-2 transition hover:text-[#17202c]" to="/projects">项目</NuxtLink>
        </div>
      </header>

      <SettingsModelConfig />
    </div>
  </main>
</template>
