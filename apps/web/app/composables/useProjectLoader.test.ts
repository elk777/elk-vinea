import { describe, expect, it } from 'vitest'
import type { FileSystemTree } from '@elk/webcontainer-runtime'
import { getPostScaffoldCommands, hasRootPackageJson } from './useProjectLoader'

describe('project loader helpers', () => {
  it('空项目不再返回冒烟启动命令', () => {
    const files: FileSystemTree = {}

    expect(hasRootPackageJson(files)).toBe(false)
    expect(getPostScaffoldCommands(files)).toEqual([])
  })

  it('存在根 package.json 时安装依赖', () => {
    const files: FileSystemTree = {
      'package.json': {
        file: {
          contents: JSON.stringify({ scripts: { dev: 'nuxt dev' } }),
        },
      },
    }

    expect(hasRootPackageJson(files)).toBe(true)
    expect(getPostScaffoldCommands(files)).toEqual(['npm install'])
  })
})
