<template>
  <NuxtLink to="/" class="group flex min-w-0 items-center gap-3" aria-label="Vinea 首页">
    <span class="grid size-12 shrink-0 place-items-center rounded-full border border-white/70 bg-white/85 shadow-[0_10px_28px_rgba(132,85,65,0.18)]">
      <svg
        class="size-8"
        viewBox="0 0 52 52"
        fill="none"
        aria-hidden="true"
      >
        <path d="M28 15 C32 9 39 9 44 13 C38 19 32 20 28 15Z" fill="#7d9a72" />
        <path d="M25 15 C22 10 16 9 11 13 C16 18 22 20 25 15Z" fill="#9fb58a" />
        <path d="M26 15 C25 21 23 25 19 29" stroke="#7b5c40" stroke-width="2.4" stroke-linecap="round" />
        <circle cx="18" cy="27" r="4.2" fill="#c98263" />
        <circle cx="27" cy="27" r="4.2" fill="#b46b58" />
        <circle cx="36" cy="27" r="4.2" fill="#8f5c4c" />
        <circle cx="22.5" cy="35" r="4.4" fill="#d69673" />
        <circle cx="31.5" cy="35" r="4.4" fill="#aa6854" />
        <circle cx="27" cy="43" r="4.2" fill="#c27b5d" />
      </svg>
    </span>
    <span class="vinea-wordmark min-w-0 text-4xl font-semibold tracking-normal text-[#96533d] transition group-hover:text-[#7b4232]">
      Vinea
    </span>
  </NuxtLink>
</template>

<style scoped>
.vinea-wordmark {
  font-family:
    "Snell Roundhand", "Brush Script MT", "Segoe Script", cursive;
  line-height: 1;
}
</style>
