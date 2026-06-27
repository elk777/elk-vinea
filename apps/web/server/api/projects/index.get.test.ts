import { describe, expect, it } from 'vitest'
import { projectListResponseSchema } from '@elk/shared-schema'

describe('projects list response shape', () => {
  it('空列表符合 schema', () => {
    expect(projectListResponseSchema.parse({ projects: [] }).projects).toEqual([])
  })
})
