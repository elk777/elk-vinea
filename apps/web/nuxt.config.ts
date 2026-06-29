// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: process.env.NUXT_DEVTOOLS === 'true' },
  modules: ['@nuxtjs/supabase', '@nuxt/ui', '@pinia/nuxt'],
  css: ['~/assets/css/main.css'],
  vite: {
    optimizeDeps: {
      exclude: ['monaco-editor'],
    },
  },
  fonts: {
    provider: 'local',
  },
  supabase: {
    redirectOptions: { login: '/login', callback: '/confirm', exclude: ['/', '/templates'] },
  },
  runtimeConfig: {
    masterEncryptionKey: process.env.MASTER_ENCRYPTION_KEY,
    modelStubApiKey: process.env.MODEL_STUB_API_KEY,
    modelStubModel: process.env.MODEL_STUB_MODEL,
    modelStubBaseUrl: process.env.MODEL_STUB_BASE_URL,
    public: {
      turnstileSiteKey: '',
      authGithubEnabled: false,
      authGoogleEnabled: false,
    },
  },
  nitro: {
    routeRules: {
      '/**': {
        headers: {
          'Cross-Origin-Opener-Policy': 'same-origin',
          'Cross-Origin-Embedder-Policy': 'credentialless',
        },
      },
    },
  },
})
