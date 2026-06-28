<script setup lang="ts">
import type { Project } from '@elk/shared-schema'
import type { FileSystemTree } from '@elk/webcontainer-runtime'

const route = useRoute()
const store = useWorkspaceStore()
const loader = useProjectLoader()
const lock = useProjectLock()
const persistence = usePersistence()
const webcontainer = useWebContainer()
const projectId = computed(() => String(route.params.id))
const projectName = computed(() => store.project?.name ?? '工作台')
const bootError = shallowRef<string | null>(null)
const showConflict = shallowRef(false)
const conflictInfo = shallowRef<{ lastActivityAt: string; expiresAt: string } | null>(null)

function hasRunnablePackage(files: FileSystemTree): boolean {
  const node = files['package.json']
  return !!node && 'file' in node
}

function showLockLostConflict(): void {
  conflictInfo.value = {
    lastActivityAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 90_000).toISOString(),
  }
  showConflict.value = true
  persistence.stop()
}

async function releaseSession(sessionId: string): Promise<void> {
  lock.stopHeartbeat()
  await $fetch(`/api/projects/${projectId.value}/unlock`, {
    method: 'POST',
    body: { sessionId },
  }).catch(() => {})
  store.setSession(null)
}

async function startLockedWorkspace(sessionId: string, project?: Project): Promise<void> {
  lock.startHeartbeat(projectId.value, sessionId, showLockLostConflict)
  lock.releaseOnUnload(projectId.value, sessionId)

  const { files, postScaffoldCommands } = await loader.load(projectId.value, project)
  await webcontainer.boot()
  await webcontainer.loadProject(files, postScaffoldCommands)
  if (hasRunnablePackage(files)) await webcontainer.startPreview('npm run dev')
  persistence.start(projectId.value, sessionId)
}

persistence.onConflict((currentVersion) => {
  store.setProjectVersion(currentVersion)
  showLockLostConflict()
})

onMounted(async () => {
  let acquiredSessionId: string | null = null
  try {
    bootError.value = null
    const project = await $fetch<Project>(`/api/projects/${projectId.value}`)
    store.setProject(project)

    const acquired = await lock.acquire(projectId.value)
    if (!acquired.ok) {
      conflictInfo.value = {
        lastActivityAt: acquired.lastActivityAt,
        expiresAt: acquired.expiresAt,
      }
      showConflict.value = true
      return
    }

    acquiredSessionId = acquired.sessionId
    await startLockedWorkspace(acquired.sessionId, project)
  } catch (error) {
    bootError.value = error instanceof Error ? error.message : String(error)
    persistence.stop()
    await webcontainer.stopPreview()
    if (acquiredSessionId) await releaseSession(acquiredSessionId)
  }
})

onBeforeUnmount(() => {
  const sessionId = store.sessionId
  if (!sessionId) {
    persistence.stop()
    return
  }

  void (async () => {
    await persistence.flush(projectId.value, sessionId)
    void persistence.snapshot(projectId.value, sessionId, '切换项目自动').catch(() => {})
    persistence.stop()
    await webcontainer.stopPreview()
    await releaseSession(sessionId)
  })()
})

async function onConflictResolved(sessionId: string): Promise<void> {
  showConflict.value = false
  conflictInfo.value = null
  try {
    await startLockedWorkspace(sessionId, store.project ?? undefined)
  } catch (error) {
    bootError.value = error instanceof Error ? error.message : String(error)
    persistence.stop()
    await webcontainer.stopPreview()
    await releaseSession(sessionId)
  }
}

function onConflictCancelled(): void {
  void navigateTo('/projects')
}
</script>

<template>
  <main class="flex h-screen flex-col bg-[#111820] text-[#111820]">
    <header class="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/10 px-4 text-white">
      <div class="flex min-w-0 items-center gap-3">
        <UButton icon="i-lucide-arrow-left" size="sm" color="neutral" variant="ghost" to="/projects" />
        <div class="min-w-0">
          <p class="elk-mono text-[11px] uppercase text-[#f2b84b]">
            workspace
          </p>
          <h1 class="truncate text-sm font-semibold">
            {{ projectName }}
          </h1>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UBadge color="warning" variant="soft" class="elk-mono">
          shell
        </UBadge>
        <UBadge v-if="bootError" color="error" variant="soft" class="elk-mono">
          boot error
        </UBadge>
        <UBadge color="neutral" variant="soft" class="elk-mono">
          v{{ store.project?.current_version ?? 0 }}
        </UBadge>
      </div>
    </header>

    <div class="grid min-h-0 flex-1 grid-cols-[300px_minmax(360px,1fr)_minmax(360px,1fr)] overflow-x-auto">
      <WorkspaceFileTree />
      <WorkspaceChatPanel />
      <WorkspacePreview />
    </div>

    <LockConflictDialog
      v-if="showConflict && conflictInfo"
      :project-id="projectId"
      :held-by="conflictInfo"
      @resolved="onConflictResolved"
      @cancelled="onConflictCancelled"
    />
  </main>
</template>
