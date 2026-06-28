<script setup lang="ts">
import 'monaco-editor/min/vs/editor/editor.main.css'
import { onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import type * as Monaco from 'monaco-editor'

type MonacoModule = {
  editor: typeof Monaco.editor
}
type WorkerConstructor = new () => Worker
type MonacoEnvironment = {
  getWorker: (workerId: string, label: string) => Worker
}

const model = defineModel<string>({ required: true })
const props = withDefaults(defineProps<{
  language?: string
  theme?: string
}>(), {
  language: 'typescript',
  theme: 'vs-dark',
})

const editorEl = shallowRef<HTMLDivElement | null>(null)
const isLoading = shallowRef(true)
const loadError = shallowRef('')

let editorInstance: Monaco.editor.IStandaloneCodeEditor | null = null
let monacoInstance: MonacoModule | null = null
let workerReady: Promise<void> | null = null
let applyingExternalValue = false

async function ensureMonacoWorkers(): Promise<void> {
  workerReady ??= import('monaco-editor/esm/vs/editor/editor.worker?worker')
    .then((module) => {
      const EditorWorker = module.default as WorkerConstructor
      const scope = self as typeof self & { MonacoEnvironment?: MonacoEnvironment }
      scope.MonacoEnvironment ??= {
        getWorker: () => new EditorWorker(),
      }
    })

  await workerReady
}

async function mountEditor(): Promise<void> {
  const container = editorEl.value
  if (!container) return

  isLoading.value = true
  loadError.value = ''

  try {
    await ensureMonacoWorkers()
    const monaco = await import('monaco-editor/esm/vs/editor/editor.api.js')
    monacoInstance = { editor: monaco.editor }
    editorInstance = monacoInstance.editor.create(container, {
      value: model.value,
      language: props.language,
      theme: props.theme,
      automaticLayout: true,
      fontSize: 13,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      tabSize: 2,
    })

    editorInstance.onDidChangeModelContent(() => {
      const nextValue = editorInstance?.getValue() ?? ''
      if (applyingExternalValue || nextValue === model.value) return
      model.value = nextValue
    })
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error)
  } finally {
    isLoading.value = false
  }
}

watch(model, (value) => {
  if (!editorInstance || value === editorInstance.getValue()) return
  applyingExternalValue = true
  editorInstance.setValue(value)
  applyingExternalValue = false
})

watch(() => props.language, (language) => {
  const editorModel = editorInstance?.getModel()
  if (!editorModel || !monacoInstance) return
  monacoInstance.editor.setModelLanguage(editorModel, language)
})

watch(() => props.theme, (theme) => {
  monacoInstance?.editor.setTheme(theme)
})

onMounted(() => {
  void mountEditor()
})

onBeforeUnmount(() => {
  editorInstance?.dispose()
  editorInstance = null
})
</script>

<template>
  <div class="relative h-full min-h-0 w-full">
    <div ref="editorEl" class="h-full w-full" />
    <div
      v-if="isLoading"
      class="absolute inset-0 flex items-center justify-center bg-[#111820] text-sm text-[#8fa3aa]"
    >
      编辑器加载中...
    </div>
    <div
      v-else-if="loadError"
      class="absolute inset-0 flex items-center justify-center bg-[#111820] px-4 text-center text-sm text-[#fca5a5]"
    >
      编辑器加载失败: {{ loadError }}
    </div>
  </div>
</template>
