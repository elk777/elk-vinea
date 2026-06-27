import { describe, expect, it } from 'vitest'
import { createProjectRequestSchema, projectListItemSchema } from '../src/index'

describe('api-contracts', () => {
  it('新建项目请求需要 name', () => {
    expect(() => createProjectRequestSchema.parse({})).toThrow()
    expect(createProjectRequestSchema.parse({ name: 'demo' }).name).toBe('demo')
  })

  it('列表项含 is_editing 布尔', () => {
    const item = projectListItemSchema.parse({
      id: '11111111-1111-1111-1111-111111111111',
      name: 'demo',
      description: null,
      current_version: 0,
      last_opened_at: null,
      is_editing: false,
    })

    expect(item.is_editing).toBe(false)
  })
})
