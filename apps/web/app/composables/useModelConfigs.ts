import type { CreateModelConfigRequest, ModelConfigPublic } from '@elk/shared-schema'

export function useModelConfigs(): {
  list: () => Promise<{ configs: ModelConfigPublic[] }>
  create: (body: CreateModelConfigRequest) => Promise<ModelConfigPublic>
  remove: (id: string) => Promise<void>
} {
  return {
    list: () => $fetch('/api/keys'),
    create: (body) => $fetch('/api/keys', { method: 'POST', body }),
    remove: async (id) => {
      await $fetch(`/api/keys/${id}`, { method: 'DELETE' })
    },
  }
}
