import { defineStore } from 'pinia'
import type { Project } from '@elk/shared-schema'

export interface FileNode {
  name: string
  path: string
  type: 'file' | 'dir'
  children?: FileNode[]
}

interface WorkspaceState {
  project: Project | null
  fileTree: FileNode[]
  selectedPath: string | null
}

export const useWorkspaceStore = defineStore('workspace', {
  state: (): WorkspaceState => ({
    project: null,
    fileTree: [],
    selectedPath: null,
  }),
  actions: {
    setProject(project: Project) {
      this.project = project
    },
    setFileTree(nodes: FileNode[]) {
      this.fileTree = nodes
    },
    selectFile(path: string) {
      this.selectedPath = path
    },
  },
})
