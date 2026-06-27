import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useWorkspaceStore } from './workspace'

beforeEach(() => setActivePinia(createPinia()))

describe('workspace store', () => {
  it('selectFile 设置选中路径', () => {
    const store = useWorkspaceStore()

    store.selectFile('app.vue')

    expect(store.selectedPath).toBe('app.vue')
  })

  it('setFileTree 替换文件树', () => {
    const store = useWorkspaceStore()

    store.setFileTree([{ name: 'app.vue', path: 'app.vue', type: 'file' }])

    expect(store.fileTree).toHaveLength(1)
  })
})
