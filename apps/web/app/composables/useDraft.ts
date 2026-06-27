import type { MaybeRefOrGetter, Ref } from 'vue'
import { nextTick, onScopeDispose, shallowRef, toValue, watch } from 'vue'

export function useDraft(projectId: MaybeRefOrGetter<string | undefined>): {
  draft: Ref<string>
  load: () => Promise<void>
  clear: () => Promise<void>
} {
  const draft = shallowRef('')
  let timer: ReturnType<typeof setTimeout> | undefined
  let hydrating = false

  async function load(): Promise<void> {
    const id = toValue(projectId)
    if (!id) return

    hydrating = true
    const { draftText } = await $fetch<{ draftText: string | null }>(
      `/api/projects/${id}/draft`,
    )
    draft.value = draftText ?? ''
    await nextTick()
    hydrating = false
  }

  function scheduleSave(): void {
    const id = toValue(projectId)
    if (!id) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      void $fetch(`/api/projects/${id}/draft`, {
        method: 'PUT',
        body: { draftText: draft.value },
      })
    }, 5000)
  }

  async function clear(): Promise<void> {
    if (timer) clearTimeout(timer)
    timer = undefined
    const id = toValue(projectId)
    draft.value = ''
    if (id) {
      await $fetch(`/api/projects/${id}/draft`, {
        method: 'PUT',
        body: { draftText: '' },
      })
    }
  }

  watch(draft, () => {
    if (!hydrating) scheduleSave()
  })

  onScopeDispose(() => {
    if (timer) clearTimeout(timer)
  })

  return { draft, load, clear }
}
