import type {
  CreateModelConfigRequest,
  ModelAuthMethod,
  ModelConfigPublic,
  ModelConfigTestRequest,
  ModelProbeRequest,
  ModelProbeResponse,
  Provider,
} from '@elk/shared-schema'

export function useModelConfigs(): {
  list: () => Promise<{ configs: ModelConfigPublic[] }>
  probe: (body: ModelProbeRequest) => Promise<ModelProbeResponse>
  test: (body: ModelConfigTestRequest) => Promise<{ ok: true; provider?: Provider; auth_method?: ModelAuthMethod }>
  create: (body: CreateModelConfigRequest) => Promise<ModelConfigPublic>
  remove: (id: string) => Promise<void>
} {
  return {
    list: () => $fetch('/api/keys'),
    probe: (body) => $fetch('/api/keys/probe', { method: 'POST', body }),
    test: (body) => $fetch('/api/keys/test', { method: 'POST', body }),
    create: (body) => $fetch('/api/keys', { method: 'POST', body }),
    remove: async (id) => {
      await $fetch(`/api/keys/${id}`, { method: 'DELETE' })
    },
  }
}
