import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDebouncer } from '../src/fs-watcher'

afterEach(() => {
  vi.useRealTimers()
})

describe('createDebouncer', () => {
  it('窗口内多次 push 合并为一次 flush', () => {
    vi.useFakeTimers()
    const flush = vi.fn()
    const debouncer = createDebouncer<number>(5000, flush)

    debouncer.push(1)
    debouncer.push(2)
    debouncer.push(3)

    expect(flush).not.toHaveBeenCalled()
    vi.advanceTimersByTime(5000)
    expect(flush).toHaveBeenCalledOnce()
    expect(flush).toHaveBeenCalledWith([1, 2, 3])
  })

  it('flushNow 立即冲刷当前缓冲并清理定时器', () => {
    vi.useFakeTimers()
    const flush = vi.fn()
    const debouncer = createDebouncer<number>(5000, flush)

    debouncer.push(1)
    debouncer.push(2)
    debouncer.flushNow()
    vi.advanceTimersByTime(5000)

    expect(flush).toHaveBeenCalledOnce()
    expect(flush).toHaveBeenCalledWith([1, 2])
  })
})
