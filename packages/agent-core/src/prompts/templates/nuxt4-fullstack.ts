const PACKAGE_JSON = JSON.stringify({
  name: 'nuxt4-app',
  private: true,
  type: 'module',
  scripts: {
    dev: 'nuxt dev',
    build: 'nuxt build',
    preview: 'nuxt preview',
  },
  dependencies: {
    '@libsql/client': '^0.14',
    '@nuxt/ui': '^4',
    nuxt: '^4.4.8',
    vue: '^3.5.35',
  },
}, null, 2)

const NUXT_CONFIG = `export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  modules: ['@nuxt/ui'],
})
`

const APP_VUE = `<template>
  <UApp>
    <NuxtPage />
  </UApp>
</template>
`

const INDEX_VUE = `<script setup lang="ts">
const { data: health } = await useFetch('/api/health')
</script>

<template>
  <UContainer class="py-10 space-y-4">
    <h1 class="text-2xl font-bold">Nuxt 4 全栈起点</h1>
    <p class="text-gray-500">服务端状态：{{ health?.status }}</p>
  </UContainer>
</template>
`

const SERVER_HEALTH = `export default defineEventHandler(() => {
  return { status: 'ok' }
})
`

const SERVER_DB = `import { createClient } from '@libsql/client'

// 本地文件库，WebContainer 内持久化到项目目录；禁 native binding（如 better-sqlite3）
export const db = createClient({ url: 'file:local.db' })
`

export const NUXT4_TEMPLATE = {
  id: 'nuxt4-fullstack' as const,
  scaffoldFiles: [
    { path: 'package.json', content: PACKAGE_JSON },
    { path: 'nuxt.config.ts', content: NUXT_CONFIG },
    { path: 'app/app.vue', content: APP_VUE },
    { path: 'app/pages/index.vue', content: INDEX_VUE },
    { path: 'server/api/health.get.ts', content: SERVER_HEALTH },
    { path: 'server/utils/db.ts', content: SERVER_DB },
  ],
  postScaffoldCommands: ['npm install', 'npm run dev'],
  rules: 'Nuxt 4 全栈：源码放 app/（pages/components/composables），server API 放 server/api/，DB 用 @libsql/client（禁 native binding 如 better-sqlite3）。新增页面放 app/pages/，新增接口放 server/api/，复用 server/utils/db.ts 的 db 客户端。',
}

export const TEMPLATE_REGISTRY: Record<string, typeof NUXT4_TEMPLATE> = {
  'nuxt4-fullstack': NUXT4_TEMPLATE,
}
