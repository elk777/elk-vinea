import { getWebContainer } from './boot'
import { isIgnored } from './fs'
import type { FsChange, FsWatchHandle } from './types'

export function createDebouncer<T>(
  ms: number,
  flush: (items: T[]) => void,
): { push: (item: T) => void; flushNow: () => void; cancel: () => void } {
  let buffer: T[] = []
  let timer: ReturnType<typeof setTimeout> | null = null

  function flushNow(): void {
    if (timer) clearTimeout(timer)
    timer = null
    if (buffer.length === 0) return
    const items = buffer
    buffer = []
    flush(items)
  }

  function cancel(): void {
    if (timer) clearTimeout(timer)
    buffer = []
    timer = null
  }

  return {
    push(item) {
      buffer.push(item)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        flushNow()
      }, ms)
    },
    flushNow,
    cancel,
  }
}

export function watchFs(onBatch: (changes: FsChange[]) => void): FsWatchHandle {
  const debouncer = createDebouncer<FsChange>(5000, onBatch)
  let disposed = false
  let stop: (() => void) | undefined

  getWebContainer().then((wc) => {
    if (disposed) return

    const watcher = wc.fs.watch('/', { recursive: true }, (event, filename) => {
      const path = String(filename ?? '')
      if (!path || isIgnored(path)) return
      debouncer.push({ path, type: event === 'rename' ? 'unlink' : 'change' })
    })

    stop = () => watcher.close()
  }).catch(() => {
    debouncer.cancel()
  })

  const handle = (() => {
    disposed = true
    debouncer.cancel()
    stop?.()
  }) as FsWatchHandle
  handle.flush = () => {
    if (disposed) return
    debouncer.flushNow()
  }
  return handle
}
