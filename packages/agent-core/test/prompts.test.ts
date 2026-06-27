import { describe, expect, it } from 'vitest'
import {
  ACTION_PROTOCOL_PROMPT,
  NUXT4_TEMPLATE,
  SYSTEM_PROMPT,
  TEMPLATE_REGISTRY,
} from '../src/index'

describe('prompts & template', () => {
  it('system 提示词声明单栈拒绝', () => {
    expect(SYSTEM_PROMPT).toContain('Nuxt 4')
    expect(SYSTEM_PROMPT.length).toBeGreaterThan(200)
  })

  it('action 协议提示词含 ai-action 语法', () => {
    expect(ACTION_PROTOCOL_PROMPT).toContain('<ai-action')
    expect(ACTION_PROTOCOL_PROMPT).toContain('type="file"')
    expect(ACTION_PROTOCOL_PROMPT).toContain('type="shell"')
  })

  it('nuxt4 模板含前端 + server + db 脚手架', () => {
    const paths = NUXT4_TEMPLATE.scaffoldFiles.map((file) => file.path)
    expect(paths).toContain('package.json')
    expect(paths).toContain('nuxt.config.ts')
    expect(paths).toContain('app/pages/index.vue')
    expect(paths).toContain('server/api/health.get.ts')
    expect(paths).toContain('server/utils/db.ts')
    expect(NUXT4_TEMPLATE.scaffoldFiles.find((file) => file.path === 'package.json')?.content)
      .toContain('@libsql/client')
    expect(NUXT4_TEMPLATE.postScaffoldCommands).toContain('npm install')
  })

  it('registry 按 id 取到唯一模板', () => {
    expect(TEMPLATE_REGISTRY['nuxt4-fullstack']).toBe(NUXT4_TEMPLATE)
    expect(Object.keys(TEMPLATE_REGISTRY)).toHaveLength(1)
  })
})
