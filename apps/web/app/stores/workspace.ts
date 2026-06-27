import { defineStore } from 'pinia'
import type { Project } from '@elk/shared-schema'
import type { FileNode } from '@elk/webcontainer-runtime'

interface WorkspaceState {
  project: Project | null
  fileTree: FileNode[]
  selectedPath: string | null
  sessionId: string | null
  expiresAt: string | null
  heldByOther: { lastActivityAt: string; expiresAt: string } | null
  defaultModelConfigId: string | null
}

export const useWorkspaceStore = defineStore('workspace', {
  state: (): WorkspaceState => ({
    project: null,
    fileTree: [],
    selectedPath: null,
    sessionId: null,
    expiresAt: null,
    heldByOther: null,
    defaultModelConfigId: null,
  }),
  actions: {
    setProject(project: Project) {
      this.project = project
    },
    setProjectVersion(version: number) {
      if (this.project) this.project.current_version = version
    },
    setFileTree(nodes: FileNode[]) {
      this.fileTree = nodes
    },
    selectFile(path: string) {
      this.selectedPath = path
    },
    setSession(session: { sessionId: string; expiresAt: string } | null) {
      this.sessionId = session?.sessionId ?? null
      this.expiresAt = session?.expiresAt ?? null
    },
    setHeldByOther(heldByOther: { lastActivityAt: string; expiresAt: string } | null) {
      this.heldByOther = heldByOther
    },
    setDefaultModelConfigId(id: string | null) {
      this.defaultModelConfigId = id
    },
  },
})
