import { getWebContainer } from './boot'
import { isIgnored } from './fs'
import type { FsChange } from './types'

export function createDebouncer<T>(
  ms: number,
  flush: (items: T[]) => void,
): { push: (item: T) => void; cancel: () => void } {
  let buffer: T[] = []
  let timer: ReturnType<typeof setTimeout> | null = null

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
        flush(buffer)
        buffer = []
        timer = null
      }, ms)
    },
    cancel,
  }
}

export function watchFs(onBatch: (changes: FsChange[]) => void): () => void {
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

  return () => {
    disposed = true
    debouncer.cancel()
    stop?.()
  }
}
