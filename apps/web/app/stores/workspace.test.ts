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

  it('setSession 设置与清空锁会话', () => {
    const store = useWorkspaceStore()

    store.setSession({
      sessionId: '11111111-1111-1111-1111-111111111111',
      expiresAt: '2026-06-17T00:01:30.000Z',
    })
    expect(store.sessionId).toBe('11111111-1111-1111-1111-111111111111')

    store.setSession(null)
    expect(store.sessionId).toBeNull()
  })

  it('setDefaultModelConfigId 写入默认配置 id', () => {
    const store = useWorkspaceStore()

    store.setDefaultModelConfigId('cfg-1')

    expect(store.defaultModelConfigId).toBe('cfg-1')
  })
})
