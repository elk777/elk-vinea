import { LOCK_TTL_SECONDS } from '@elk/shared-schema'

interface SupabaseError {
  message: string
}

interface ProjectLockSelectFilters {
  eq(column: 'id' | 'owner_id', value: string): ProjectLockSelectFilters
  single(): Promise<{ data: unknown; error: SupabaseError | null }>
}

interface ProjectLockUpdateFilters extends Promise<{ error: SupabaseError | null }> {
  eq(column: 'id' | 'owner_id' | 'active_session_id', value: string): ProjectLockUpdateFilters
}

interface ProjectLockTable {
  select(columns: 'id,owner_id,active_session_id,active_session_expires_at'): ProjectLockSelectFilters
  update(payload: {
    active_session_id?: string | null
    active_session_expires_at: string | null
  } | {
    active_session_expires_at: string
  }): ProjectLockUpdateFilters
}

interface SupabaseClientLike {
  from(table: 'projects'): unknown
}

interface ProjectLockRow {
  id: string
  owner_id: string
  active_session_id: string | null
  active_session_expires_at: string | null
}

type LockAcquireResult =
  | { acquired: true; expiresAt: string }
  | {
    acquired: false
    heldByOther: true
    lastActivityAt: string
    expiresAt: string
  }

async function fetchRow(
  client: SupabaseClientLike,
  projectId: string,
  userId: string,
): Promise<ProjectLockRow | null> {
  const projectsTable = client.from('projects') as ProjectLockTable
  const { data, error } = await projectsTable
    .select('id,owner_id,active_session_id,active_session_expires_at')
    .eq('id', projectId)
    .eq('owner_id', userId)
    .single()

  if (error || !data) return null
  return data as ProjectLockRow
}

function isExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return true
  return new Date(expiresAt).getTime() <= Date.now()
}

function newExpiresAt(): string {
  return new Date(Date.now() + LOCK_TTL_SECONDS * 1000).toISOString()
}

export async function acquireLock(
  client: SupabaseClientLike,
  projectId: string,
  userId: string,
  sessionId: string,
): Promise<LockAcquireResult> {
  const row = await fetchRow(client, projectId, userId)
  if (!row) throw new Error('project not found')

  if (row.active_session_id === sessionId || isExpired(row.active_session_expires_at)) {
    const expiresAt = newExpiresAt()
    const projectsTable = client.from('projects') as ProjectLockTable
    const { error } = await projectsTable
      .update({ active_session_id: sessionId, active_session_expires_at: expiresAt })
      .eq('id', projectId)
      .eq('owner_id', userId)

    if (error) throw new Error(`acquire failed: ${error.message}`)
    return { acquired: true, expiresAt }
  }

  const expiresAt = row.active_session_expires_at ?? newExpiresAt()
  return {
    acquired: false,
    heldByOther: true,
    lastActivityAt: expiresAt,
    expiresAt,
  }
}

export async function renewLock(
  client: SupabaseClientLike,
  projectId: string,
  userId: string,
  sessionId: string,
): Promise<{ stillHolder: true; expiresAt: string } | { stillHolder: false }> {
  const row = await fetchRow(client, projectId, userId)
  if (!row) return { stillHolder: false }
  if (row.active_session_id !== sessionId) return { stillHolder: false }
  if (isExpired(row.active_session_expires_at)) return { stillHolder: false }

  const expiresAt = newExpiresAt()
  const projectsTable = client.from('projects') as ProjectLockTable
  const { error } = await projectsTable
    .update({ active_session_expires_at: expiresAt })
    .eq('id', projectId)
    .eq('owner_id', userId)
    .eq('active_session_id', sessionId)

  if (error) throw new Error(`renew failed: ${error.message}`)
  return { stillHolder: true, expiresAt }
}

export async function releaseLock(
  client: SupabaseClientLike,
  projectId: string,
  userId: string,
  sessionId: string,
): Promise<void> {
  const projectsTable = client.from('projects') as ProjectLockTable
  const { error } = await projectsTable
    .update({ active_session_id: null, active_session_expires_at: null })
    .eq('id', projectId)
    .eq('owner_id', userId)
    .eq('active_session_id', sessionId)

  if (error) throw new Error(`release failed: ${error.message}`)
}

export async function forceAcquireLock(
  client: SupabaseClientLike,
  projectId: string,
  userId: string,
  sessionId: string,
): Promise<{ expiresAt: string }> {
  const expiresAt = newExpiresAt()
  const projectsTable = client.from('projects') as ProjectLockTable
  const { error } = await projectsTable
    .update({ active_session_id: sessionId, active_session_expires_at: expiresAt })
    .eq('id', projectId)
    .eq('owner_id', userId)

  if (error) throw new Error(`force acquire failed: ${error.message}`)
  return { expiresAt }
}
