import { describe, expect, it } from 'vitest'
import { buildTree, isIgnored } from '../src/fs'

describe('buildTree', () => {
  it('扁平路径构造嵌套树并排序（目录在前）', () => {
    const tree = buildTree([
      { path: 'app/app.vue', type: 'file' },
      { path: 'package.json', type: 'file' },
      { path: 'app', type: 'dir' },
    ])

    expect(tree[0]!.name).toBe('app')
    expect(tree[0]!.type).toBe('dir')
    expect(tree[0]!.children?.[0]!.name).toBe('app.vue')
    expect(tree[1]!.name).toBe('package.json')
  })
})

describe('isIgnored', () => {
  it('过滤 node_modules 与 .nuxt', () => {
    expect(isIgnored('node_modules/foo/index.js')).toBe(true)
    expect(isIgnored('.nuxt/dev/index.mjs')).toBe(true)
    expect(isIgnored('app/app.vue')).toBe(false)
  })
})
