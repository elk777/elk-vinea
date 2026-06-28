<script setup lang="ts">
import type { FileNode } from '@elk/webcontainer-runtime'
import WorkspaceCodeEditor from './CodeEditor.vue'

interface VisibleFileNode {
  node: FileNode
  depth: number
}

const store = useWorkspaceStore()
const { readFile, writeFile } = useWebContainer()
const code = shallowRef('// 选择文件查看内容')
const loadedContent = shallowRef('')
const loadedPath = shallowRef<string | null>(null)
const isSaving = shallowRef(false)
const saveError = shallowRef('')

function flattenFileNodes(nodes: FileNode[], depth = 0): VisibleFileNode[] {
  return nodes.flatMap((node) => [
    { node, depth },
    ...flattenFileNodes(node.children ?? [], depth + 1),
  ])
}

const visibleNodes = computed(() => flattenFileNodes(store.fileTree))
const selectedLabel = computed(() => store.selectedPath ?? '未选择文件')
const isDirty = computed(() =>
  !!store.selectedPath
  && loadedPath.value === store.selectedPath
  && code.value !== loadedContent.value,
)
const selectedLanguage = computed(() => {
  const path = store.selectedPath ?? ''
  if (path.endsWith('.vue')) return 'vue'
  if (path.endsWith('.json')) return 'json'
  if (path.endsWith('.css')) return 'css'
  if (path.endsWith('.md')) return 'markdown'
  if (path.endsWith('.mjs') || path.endsWith('.js')) return 'javascript'
  return 'typescript'
})

async function onSelect(node: FileNode): Promise<void> {
  if (node.type !== 'file') return
  store.selectFile(node.path)
}

async function saveSelectedFile(): Promise<void> {
  const path = store.selectedPath
  if (!path || path !== loadedPath.value || isSaving.value || !isDirty.value) return

  isSaving.value = true
  saveError.value = ''
  try {
    await writeFile(path, code.value)
    loadedContent.value = code.value
  } catch (error) {
    saveError.value = error instanceof Error ? error.message : String(error)
  } finally {
    isSaving.value = false
  }
}

function onWindowKeydown(event: KeyboardEvent): void {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 's') return
  if (!store.selectedPath) return
  event.preventDefault()
  void saveSelectedFile()
}

watch(
  () => store.selectedPath,
  async (path, _previousPath, onCleanup) => {
    let cancelled = false
    onCleanup(() => {
      cancelled = true
    })

    if (!path) {
      code.value = '// 选择文件查看内容'
      loadedContent.value = code.value
      loadedPath.value = null
      saveError.value = ''
      return
    }

    try {
      const content = await readFile(path)
      if (!cancelled) {
        code.value = content
        loadedContent.value = content
        loadedPath.value = path
        saveError.value = ''
      }
    } catch (error) {
      if (!cancelled) {
        code.value = `// 读取失败: ${error instanceof Error ? error.message : String(error)}`
        loadedContent.value = code.value
        loadedPath.value = path
      }
    }
  },
  { immediate: true },
)

onMounted(() => window.addEventListener('keydown', onWindowKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onWindowKeydown))
</script>

<template>
  <aside class="flex h-full min-w-0 flex-col border-r border-white/10 bg-[#17212b] text-white">
    <header class="flex h-12 items-center justify-between border-b border-white/10 px-3">
      <h2 class="truncate text-sm font-semibold">
        文件
      </h2>
      <span class="elk-mono text-[11px] uppercase text-[#8fa3aa]">tree</span>
    </header>

    <div class="min-h-0 flex-1 overflow-auto p-2 text-sm">
      <ul v-if="visibleNodes.length > 0" class="space-y-1">
        <li v-for="item in visibleNodes" :key="item.node.path">
          <button
            type="button"
            class="flex h-8 w-full min-w-0 items-center gap-2 rounded-md pr-2 text-left text-[#c7d2d7] hover:bg-white/10"
            :class="{ 'bg-[#f2b84b]/15 font-medium text-[#f8d994]': store.selectedPath === item.node.path }"
            :style="{ paddingLeft: `${8 + item.depth * 16}px` }"
            @click="onSelect(item.node)"
          >
            <UIcon
              :name="item.node.type === 'dir' ? 'i-lucide-folder' : 'i-lucide-file-code'"
              class="size-4 shrink-0 text-[#8fa3aa]"
            />
            <span class="truncate">{{ item.node.name }}</span>
          </button>
        </li>
      </ul>

      <div v-else class="flex h-full items-center justify-center text-sm text-[#8fa3aa]">
        暂无文件
      </div>
    </div>

    <ClientOnly>
      <div class="flex h-72 min-h-0 flex-col border-t border-white/10">
        <div class="flex h-9 shrink-0 items-center gap-2 border-b border-white/10 px-2">
          <span class="min-w-0 flex-1 truncate text-xs text-[#8fa3aa]">{{ selectedLabel }}</span>
          <span v-if="saveError" class="max-w-24 truncate text-xs text-[#fca5a5]">{{ saveError }}</span>
          <UTooltip text="保存">
            <UButton
              icon="i-lucide-save"
              size="xs"
              color="neutral"
              variant="ghost"
              aria-label="保存文件"
              :disabled="!isDirty"
              :loading="isSaving"
              @click="saveSelectedFile"
            />
          </UTooltip>
        </div>
        <div class="min-h-0 flex-1">
          <WorkspaceCodeEditor
            v-model="code"
            :language="selectedLanguage"
            theme="vs-dark"
          />
        </div>
      </div>
      <template #fallback>
        <div class="flex h-72 items-center justify-center border-t border-white/10 text-sm text-[#8fa3aa]">
          编辑器加载中...
        </div>
      </template>
    </ClientOnly>
  </aside>
</template>
