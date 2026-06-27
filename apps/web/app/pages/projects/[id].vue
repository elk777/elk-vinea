<script setup lang="ts">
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

persistence.onConflict((currentVersion) => {
  store.setProjectVersion(currentVersion)
  conflictInfo.value = {
    lastActivityAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 90_000).toISOString(),
  }
  showConflict.value = true
})

onMounted(async () => {
  try {
    const { files, postScaffoldCommands } = await loader.load(projectId.value)
    await webcontainer.boot()
    await webcontainer.loadProject(files, postScaffoldCommands)
    await webcontainer.startPreview('npm run dev')

    const acquired = await lock.acquire(projectId.value)
    if (!acquired.ok) {
      conflictInfo.value = {
        lastActivityAt: acquired.lastActivityAt,
        expiresAt: acquired.expiresAt,
      }
      showConflict.value = true
      return
    }

    lock.startHeartbeat(projectId.value, acquired.sessionId, () => {
      conflictInfo.value = {
        lastActivityAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 90_000).toISOString(),
      }
      showConflict.value = true
    })
    lock.releaseOnUnload(projectId.value, acquired.sessionId)
    persistence.start(projectId.value, acquired.sessionId)
  } catch (error) {
    bootError.value = error instanceof Error ? error.message : String(error)
  }
})

onBeforeUnmount(() => {
  persistence.stop()
  const sessionId = store.sessionId
  if (!sessionId) return

  void (async () => {
    await persistence.flush(projectId.value, sessionId)
    lock.stopHeartbeat()
    await $fetch(`/api/projects/${projectId.value}/unlock`, {
      method: 'POST',
      body: { sessionId },
    }).catch(() => {})
    store.setSession(null)
  })()
})

function onConflictResolved(sessionId: string): void {
  showConflict.value = false
  conflictInfo.value = null
  lock.startHeartbeat(projectId.value, sessionId, () => {
    showConflict.value = true
  })
  lock.releaseOnUnload(projectId.value, sessionId)
  persistence.start(projectId.value, sessionId)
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
