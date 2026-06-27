import { WebContainer, type FileSystemTree } from '@webcontainer/api'

let instance: WebContainer | null = null
let bootPromise: Promise<WebContainer> | null = null

export class BootError extends Error {
  constructor(public cmd: string, public exitCode: number) {
    super(`命令失败: ${cmd} (exit ${exitCode})`)
    this.name = 'BootError'
  }
}

export async function getWebContainer(): Promise<WebContainer> {
  if (instance) return instance
  if (bootPromise) return bootPromise

  bootPromise = WebContainer.boot({
    coep: 'credentialless',
    workdirName: 'project',
  })
  instance = await bootPromise
  return instance
}

export async function loadProject(
  files: FileSystemTree,
  cmds: string[],
): Promise<void> {
  const wc = await getWebContainer()
  await wc.fs.rm('/', { recursive: true, force: true }).catch(() => {})
  await wc.mount(files)

  for (const cmd of cmds) {
    const proc = await wc.spawn('jsh', ['-c', cmd])
    const exitCode = await proc.exit
    if (exitCode !== 0) throw new BootError(cmd, exitCode)
  }
}
