<script setup lang="ts">
interface ProjectTemplate {
  id: string
  name: string
  category: string
  description: string
  prompt: string
  icon: string
  toneClass: string
  tags: string[]
}

const user = useSupabaseUser()
const selectedCategory = shallowRef('全部')
const featuredTemplate: ProjectTemplate = {
  id: 'customer-success-crm',
  name: '客户成功 CRM',
  category: '业务系统',
  description: '客户分层、续费风险、跟进任务和经营看板一体化。',
  prompt: '客户成功 CRM，包含客户列表、客户分层、续费风险预警、跟进任务和数据看板。',
  icon: 'i-lucide-handshake',
  toneClass: 'bg-[#edf4e8] text-[#5f8d66]',
  tags: ['客户列表', '续费风险', '数据看板'],
}
const templates: ProjectTemplate[] = [
  featuredTemplate,
  {
    id: 'ai-recruiting-site',
    name: 'AI 招聘官网',
    category: '官网',
    description: '品牌首页、职位列表、候选人投递和企业亮点展示。',
    prompt: 'AI 招聘官网，包含品牌首页、职位列表、候选人投递表单、岗位详情和企业优势展示。',
    icon: 'i-lucide-building-2',
    toneClass: 'bg-[#fff0e8] text-[#b66b50]',
    tags: ['职位列表', '投递表单', '品牌首页'],
  },
  {
    id: 'subscription-admin',
    name: '订阅后台',
    category: '后台管理',
    description: '套餐、账单、续费、优惠券和管理员审核流程。',
    prompt: '订阅后台，包含套餐管理、订阅订单、账单记录、续费提醒、优惠券和管理员审核。',
    icon: 'i-lucide-credit-card',
    toneClass: 'bg-[#eef2f6] text-[#466076]',
    tags: ['套餐管理', '账单', '续费'],
  },
  {
    id: 'operations-dashboard',
    name: '运营数据看板',
    category: '数据分析',
    description: '核心指标、渠道转化、留存趋势和异常提醒。',
    prompt: '运营数据看板，包含核心指标总览、渠道转化漏斗、留存趋势、异常提醒和明细表格。',
    icon: 'i-lucide-chart-no-axes-combined',
    toneClass: 'bg-[#f7efd8] text-[#8f6a2c]',
    tags: ['指标总览', '转化漏斗', '留存趋势'],
  },
  {
    id: 'mini-store-admin',
    name: '小店管理台',
    category: '后台管理',
    description: '商品、库存、订单、发货和售后状态集中管理。',
    prompt: '小店管理台，包含商品管理、库存预警、订单列表、发货流程、售后状态和销售数据。',
    icon: 'i-lucide-store',
    toneClass: 'bg-[#edf4e8] text-[#5f8d66]',
    tags: ['商品库存', '订单', '售后'],
  },
  {
    id: 'course-landing',
    name: '课程售卖页',
    category: '官网',
    description: '课程介绍、讲师介绍、目录、评价和购买入口。',
    prompt: '课程售卖页，包含课程介绍、讲师介绍、课程目录、学员评价、价格套餐和购买入口。',
    icon: 'i-lucide-graduation-cap',
    toneClass: 'bg-[#fff0e8] text-[#b66b50]',
    tags: ['课程目录', '评价', '购买入口'],
  },
]
const categories = computed(() => [
  '全部',
  ...Array.from(new Set(templates.map((template) => template.category))),
])
const visibleTemplates = computed(() => {
  if (selectedCategory.value === '全部') return templates
  return templates.filter((template) => template.category === selectedCategory.value)
})

function selectCategory(category: string): void {
  selectedCategory.value = category
}

async function useTemplate(template: ProjectTemplate): Promise<void> {
  await navigateTo({
    path: user.value ? '/projects' : '/login',
    query: user.value ? { prompt: template.prompt } : undefined,
  })
}
</script>

<template>
  <main class="relative min-h-screen overflow-hidden bg-[#f2d6b8] text-[#2b2018]">
    <VineaBackdrop />

    <div class="relative mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
      <header class="flex h-16 items-center justify-between gap-4 px-1 sm:px-2">
        <VineaLogo />

        <nav class="hidden items-center gap-10 text-sm font-medium text-[#8e624f] md:flex" aria-label="主导航">
          <NuxtLink class="transition hover:text-[#8f4e39]" to="/projects">
            项目
          </NuxtLink>
          <NuxtLink class="text-[#8f4e39]" to="/templates">
            模板
          </NuxtLink>
          <NuxtLink class="transition hover:text-[#8f4e39]" to="/settings">
            模型
          </NuxtLink>
        </nav>

        <div class="flex items-center gap-3">
          <UButton
            v-if="user"
            to="/projects"
            icon="i-lucide-folder-open"
            color="neutral"
            variant="solid"
            class="hidden rounded-[12px] bg-[#6f9a72] px-5 py-2.5 text-white shadow-[0_12px_28px_rgba(68,105,73,0.28)] hover:bg-[#5f8963] sm:inline-flex"
          >
            进入工作台
          </UButton>
          <UserAccountMenu />
        </div>
      </header>

      <section class="py-10">
        <div class="grid gap-6 lg:grid-cols-[0.78fr_0.42fr] lg:items-end">
          <div class="min-w-0">
            <p class="text-sm font-medium text-[#5f8d66]">
              模板库
            </p>
            <h1 class="mt-3 max-w-full text-3xl font-semibold leading-tight tracking-normal text-[#974f3a] sm:max-w-3xl sm:text-5xl">
              从常见业务场景开始生成
            </h1>
            <p class="mt-4 max-w-2xl text-base leading-7 text-[#7f7166]">
              选择一个接近目标的应用模板，Vinea 会把结构化需求带入项目工作台。
            </p>
          </div>

          <section class="min-w-0 rounded-[12px] border border-white/70 bg-white/68 p-5 shadow-[0_14px_34px_rgba(93,63,45,0.12)] backdrop-blur-md">
            <div class="flex items-start gap-4">
              <span class="grid size-12 shrink-0 place-items-center rounded-[10px] bg-[#edf4e8] text-[#5f8d66]">
                <UIcon name="i-lucide-sparkles" class="size-5" />
              </span>
              <div class="min-w-0">
                <p class="text-sm font-semibold text-[#142019]">
                  推荐起点
                </p>
                <p class="mt-1 text-sm leading-6 text-[#7f7166]">
                  {{ featuredTemplate.name }} · {{ featuredTemplate.description }}
                </p>
              </div>
            </div>
          </section>
        </div>

        <div class="mt-8 flex flex-wrap items-center gap-2">
          <button
            v-for="category in categories"
            :key="category"
            type="button"
            class="rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#6f9a72]"
            :class="category === selectedCategory
              ? 'border-[#5f8d66] bg-[#5f8d66] text-white shadow-[0_10px_22px_rgba(68,105,73,0.18)]'
              : 'border-white/70 bg-white/62 text-[#5e4a3f] hover:border-[#d8c3ad] hover:text-[#8f4e39]'"
            @click="selectCategory(category)"
          >
            {{ category }}
          </button>
        </div>

        <section class="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <article
            v-for="template in visibleTemplates"
            :key="template.id"
            class="group flex min-h-[17rem] flex-col rounded-[12px] border border-white/70 bg-white/72 p-5 shadow-[0_16px_42px_rgba(93,63,45,0.13)] backdrop-blur-md transition hover:-translate-y-0.5 hover:border-[#d8c3ad] hover:shadow-[0_22px_54px_rgba(93,63,45,0.18)]"
          >
            <div class="flex items-start justify-between gap-4">
              <span
                class="grid size-12 shrink-0 place-items-center rounded-[10px]"
                :class="template.toneClass"
              >
                <UIcon :name="template.icon" class="size-5" />
              </span>
              <span class="rounded-full border border-[#eadbc9] bg-white/70 px-3 py-1 text-xs font-medium text-[#8e624f]">
                {{ template.category }}
              </span>
            </div>

            <h2 class="mt-5 text-xl font-semibold tracking-normal text-[#974f3a]">
              {{ template.name }}
            </h2>
            <p class="mt-3 flex-1 text-sm leading-6 text-[#5e4a3f]">
              {{ template.description }}
            </p>

            <div class="mt-5 flex flex-wrap gap-2">
              <span
                v-for="tag in template.tags"
                :key="tag"
                class="rounded-full bg-[#fff8ef]/80 px-3 py-1 text-xs text-[#7f7166]"
              >
                {{ tag }}
              </span>
            </div>

            <div class="mt-5 border-t border-[#eadbc9] pt-4">
              <UButton
                type="button"
                icon="i-lucide-sprout"
                color="primary"
                class="w-full justify-center rounded-[10px] bg-[#5f8d66] text-white hover:bg-[#527f59]"
                @click="useTemplate(template)"
              >
                使用模板
              </UButton>
            </div>
          </article>
        </section>
      </section>
    </div>
  </main>
</template>
