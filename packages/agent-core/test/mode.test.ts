import { describe, expect, it } from 'vitest'
import { decideMode } from '../src/index'

describe('decideMode', () => {
  it('空白项目 → 模式 A', () => {
    expect(decideMode({ currentVersion: 0, userMessage: '做个博客' })).toBe('A')
  })

  it('已有项目普通改动 → 模式 B', () => {
    expect(decideMode({ currentVersion: 3, userMessage: '把按钮改成蓝色' })).toBe('B')
  })

  it('已有项目但要求重写 → 模式 A', () => {
    expect(decideMode({ currentVersion: 3, userMessage: '从头来，重写整个项目' })).toBe('A')
  })
})
