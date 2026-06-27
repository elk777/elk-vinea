import type {
  CreateProjectRequest,
  ProjectListResponse,
} from '@elk/shared-schema'

export function useProjectsApi() {
  async function list(): Promise<ProjectListResponse> {
    return await $fetch<ProjectListResponse>('/api/projects')
  }

  async function create(body: CreateProjectRequest): Promise<{ id: string }> {
    return await $fetch<{ id: string }>('/api/projects', {
      method: 'POST',
      body,
    })
  }

  return { list, create }
}
