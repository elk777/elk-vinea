<template>
  <div class="vinea-backdrop pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <div class="vinea-grain" />
    <svg class="vinea-watermark vinea-watermark-left" viewBox="0 0 420 420" fill="none">
      <path d="M36 78 H158 L240 18" stroke="currentColor" stroke-width="10" stroke-linecap="round" />
      <path d="M142 79 C178 84 218 81 290 93 C252 138 221 179 191 225 C159 177 121 135 68 96 C91 83 115 77 142 79Z" stroke="currentColor" stroke-width="8" stroke-linejoin="round" />
      <path d="M152 82 C132 131 124 181 130 233" stroke="currentColor" stroke-width="7" stroke-linecap="round" />
      <circle cx="70" cy="206" r="42" stroke="currentColor" stroke-width="8" />
      <circle cx="132" cy="196" r="42" stroke="currentColor" stroke-width="8" />
      <circle cx="104" cy="270" r="43" stroke="currentColor" stroke-width="8" />
      <circle cx="171" cy="265" r="43" stroke="currentColor" stroke-width="8" />
      <circle cx="142" cy="340" r="43" stroke="currentColor" stroke-width="8" />
    </svg>
    <svg class="vinea-watermark vinea-watermark-right" viewBox="0 0 420 420" fill="none">
      <path d="M384 78 H262 L180 18" stroke="currentColor" stroke-width="10" stroke-linecap="round" />
      <path d="M278 79 C242 84 202 81 130 93 C168 138 199 179 229 225 C261 177 299 135 352 96 C329 83 305 77 278 79Z" stroke="currentColor" stroke-width="8" stroke-linejoin="round" />
      <path d="M268 82 C288 131 296 181 290 233" stroke="currentColor" stroke-width="7" stroke-linecap="round" />
      <circle cx="350" cy="206" r="42" stroke="currentColor" stroke-width="8" />
      <circle cx="288" cy="196" r="42" stroke="currentColor" stroke-width="8" />
      <circle cx="316" cy="270" r="43" stroke="currentColor" stroke-width="8" />
      <circle cx="249" cy="265" r="43" stroke="currentColor" stroke-width="8" />
      <circle cx="278" cy="340" r="43" stroke="currentColor" stroke-width="8" />
    </svg>
  </div>
</template>

<style scoped>
.vinea-backdrop {
  background:
    linear-gradient(104deg, #f4c1a0 0%, #f2d6b8 34%, #dfd8bd 55%, #b8cdb7 100%);
}

.vinea-grain {
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(135, 78, 58, 0.055) 1px, transparent 1px),
    linear-gradient(90deg, rgba(57, 98, 71, 0.045) 1px, transparent 1px);
  background-size: 38px 38px;
  opacity: 0.34;
}

.vinea-watermark {
  position: absolute;
  width: min(42vw, 520px);
  min-width: 300px;
  color: rgba(132, 85, 65, 0.18);
}

.vinea-watermark-left {
  left: -130px;
  top: 110px;
}

.vinea-watermark-right {
  right: -130px;
  top: 108px;
  color: rgba(57, 91, 69, 0.18);
}

@media (max-width: 768px) {
  .vinea-watermark {
    width: 360px;
    opacity: 0.42;
  }

  .vinea-watermark-left {
    left: -210px;
  }

  .vinea-watermark-right {
    right: -210px;
  }
}
</style>
