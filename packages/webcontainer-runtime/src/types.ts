import type { FileSystemTree } from '@webcontainer/api'

export type { FileSystemTree }

export interface FileNode {
  name: string
  path: string
  type: 'file' | 'dir'
  children?: FileNode[]
}

export interface CommandResult {
  stdout: string
  stderr: string
  exitCode: number
}

export interface FsChange {
  path: string
  type: 'add' | 'change' | 'unlink'
}

export type FsWatchHandle = (() => void) & {
  flush: () => void
}

export const IGNORED_SEGMENTS = [
  'node_modules',
  '.git',
  'dist',
  '.nuxt',
  '.output',
  '.cache',
  '.vite',
] as const

export const MAX_SYNC_FILE_BYTES = 5 * 1024 * 1024
