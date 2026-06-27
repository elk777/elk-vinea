<script setup lang="ts">
import type { FileNode } from '~/stores/workspace'

interface VisibleFileNode {
  node: FileNode
  depth: number
}

const store = useWorkspaceStore()
const MonacoEditor = defineAsyncComponent({
  loader: () => import('monaco-editor-vue3').then((module) => module.CodeEditor),
  delay: 200,
  timeout: 30000,
})
const code = shallowRef('// 选择文件查看内容')
const editorOptions = {
  automaticLayout: true,
  fontSize: 13,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  tabSize: 2,
}

function flattenFileNodes(nodes: FileNode[], depth = 0): VisibleFileNode[] {
  return nodes.flatMap((node) => [
    { node, depth },
    ...flattenFileNodes(node.children ?? [], depth + 1),
  ])
}

const visibleNodes = computed(() => flattenFileNodes(store.fileTree))

watch(
  () => store.selectedPath,
  (path) => {
    code.value = path
      ? `// ${path}\n// 文件内容将在后续同步任务接入`
      : '// 选择文件查看内容'
  },
  { immediate: true },
)
</script>

<template>
  <aside class="flex h-full min-w-0 flex-col bg-gray-50">
    <header class="flex h-12 items-center border-b border-gray-200 px-3">
      <h2 class="truncate text-sm font-semibold text-gray-800">
        文件
      </h2>
    </header>

    <div class="min-h-0 flex-1 overflow-auto p-2 text-sm">
      <ul v-if="visibleNodes.length > 0" class="space-y-1">
        <li v-for="item in visibleNodes" :key="item.node.path">
          <button
            type="button"
            class="flex h-8 w-full min-w-0 items-center gap-2 rounded-md pr-2 text-left text-gray-700 hover:bg-white"
            :class="{ 'bg-white font-medium text-primary-700 shadow-sm': store.selectedPath === item.node.path }"
            :style="{ paddingLeft: `${8 + item.depth * 16}px` }"
            @click="store.selectFile(item.node.path)"
          >
            <UIcon
              :name="item.node.type === 'dir' ? 'i-lucide-folder' : 'i-lucide-file-code'"
              class="size-4 shrink-0 text-gray-400"
            />
            <span class="truncate">{{ item.node.name }}</span>
          </button>
        </li>
      </ul>

      <div v-else class="flex h-full items-center justify-center text-sm text-gray-400">
        暂无文件
      </div>
    </div>

    <ClientOnly>
      <div class="h-72 min-h-0 border-t border-gray-200">
        <MonacoEditor
          v-model:value="code"
          width="100%"
          height="100%"
          language="typescript"
          theme="vs-dark"
          :options="editorOptions"
        />
      </div>
      <template #fallback>
        <div class="flex h-72 items-center justify-center border-t border-gray-200 text-sm text-gray-400">
          编辑器加载中...
        </div>
      </template>
    </ClientOnly>
  </aside>
</template>
