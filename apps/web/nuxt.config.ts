// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['@nuxtjs/supabase', '@nuxt/ui', '@pinia/nuxt'],
  css: ['~/assets/css/main.css'],
  supabase: {
    redirectOptions: { login: '/login', callback: '/confirm', exclude: ['/'] },
  },
  runtimeConfig: {
    public: {
      turnstileSiteKey: '',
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
