import type { WebContainerProcess } from '@webcontainer/api'
import { getWebContainer } from './boot'
import type { CommandResult } from './types'

let devServerProcess: WebContainerProcess | null = null

function streamOutput(
  proc: WebContainerProcess,
  onData?: (chunk: string) => void,
): { output: Promise<string> } {
  let stdout = ''
  const output = proc.output
    .pipeTo(new WritableStream<string>({
      write(chunk) {
        stdout += chunk
        onData?.(chunk)
      },
    }))
    .then(() => stdout)
    .catch(() => stdout)

  return { output }
}

export async function runCommand(
  cmd: string,
  onData?: (chunk: string) => void,
): Promise<CommandResult> {
  const wc = await getWebContainer()
  const proc = await wc.spawn('jsh', ['-c', cmd])
  const { output } = streamOutput(proc, onData)
  const exitCode = await proc.exit
  const stdout = await output

  return { stdout, stderr: '', exitCode }
}

export async function startDevServer(
  cmd: string,
  onData?: (chunk: string) => void,
): Promise<{ url: string; port: number }> {
  const wc = await getWebContainer()
  devServerProcess?.kill()
  devServerProcess = await wc.spawn('jsh', ['-c', cmd])
  streamOutput(devServerProcess, onData)

  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('dev server 60s 未就绪'))
    }, 60_000)

    wc.on('server-ready', (port, url) => {
      clearTimeout(timer)
      resolve({ url, port })
    })
  })
}

export function stopDevServer(): void {
  devServerProcess?.kill()
  devServerProcess = null
}
