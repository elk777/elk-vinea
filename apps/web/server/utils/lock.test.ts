import { describe, expect, it } from 'vitest'
import { acquireLock, forceAcquireLock, renewLock } from './lock'

interface ProjectRow {
  id: string
  owner_id: string
  active_session_id: string | null
  active_session_expires_at: string | null
}

class ProjectQuery {
  constructor(private row: ProjectRow | null, private patch: Partial<ProjectRow> | null = null) {}

  select(): ProjectQuery {
    return this
  }

  update(patch: Partial<ProjectRow>): ProjectQuery {
    return new ProjectQuery(this.row, patch)
  }

  eq(): ProjectQuery {
    return this
  }

  async single(): Promise<{ data: ProjectRow | null; error: null }> {
    return { data: this.row, error: null }
  }

  then(resolve: (value: { data: null; error: null }) => void): void {
    if (this.row && this.patch) Object.assign(this.row, this.patch)
    resolve({ data: null, error: null })
  }
}

function makeClient(row: ProjectRow): Parameters<typeof acquireLock>[0] {
  return {
    from: () => new ProjectQuery(row),
  } as unknown as Parameters<typeof acquireLock>[0]
}

describe('acquireLock', () => {
  it('无锁时拿到锁', async () => {
    const client = makeClient({
      id: 'p1',
      owner_id: 'u1',
      active_session_id: null,
      active_session_expires_at: null,
    })

    const result = await acquireLock(client, 'p1', 'u1', 's1')

    expect(result.acquired).toBe(true)
  })

  it('锁过期时拿到锁', async () => {
    const client = makeClient({
      id: 'p1',
      owner_id: 'u1',
      active_session_id: 'other',
      active_session_expires_at: new Date(Date.now() - 1000).toISOString(),
    })

    const result = await acquireLock(client, 'p1', 'u1', 's1')

    expect(result.acquired).toBe(true)
  })

  it('锁未过期且 sid 不同返回 heldByOther', async () => {
    const client = makeClient({
      id: 'p1',
      owner_id: 'u1',
      active_session_id: 'other',
      active_session_expires_at: new Date(Date.now() + 60_000).toISOString(),
    })

    const result = await acquireLock(client, 'p1', 'u1', 's1')

    expect(result.acquired).toBe(false)
  })
})

describe('renewLock', () => {
  it('sid 匹配时续约', async () => {
    const client = makeClient({
      id: 'p1',
      owner_id: 'u1',
      active_session_id: 's1',
      active_session_expires_at: new Date(Date.now() + 60_000).toISOString(),
    })

    const result = await renewLock(client, 'p1', 'u1', 's1')

    expect(result.stillHolder).toBe(true)
  })

  it('sid 不匹配时返回 stillHolder=false', async () => {
    const client = makeClient({
      id: 'p1',
      owner_id: 'u1',
      active_session_id: 'other',
      active_session_expires_at: new Date(Date.now() + 60_000).toISOString(),
    })

    const result = await renewLock(client, 'p1', 'u1', 's1')

    expect(result.stillHolder).toBe(false)
  })
})

describe('forceAcquireLock', () => {
  it('直接覆盖原 sid', async () => {
    const row: ProjectRow = {
      id: 'p1',
      owner_id: 'u1',
      active_session_id: 'other',
      active_session_expires_at: new Date(Date.now() + 60_000).toISOString(),
    }
    const client = makeClient(row)

    const result = await forceAcquireLock(client, 'p1', 'u1', 's1')

    expect(result.expiresAt).toBeDefined()
    expect(row.active_session_id).toBe('s1')
  })
})
