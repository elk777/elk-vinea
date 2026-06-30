import { randomBytes } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { encryptSecret } from './crypto'
import { loadAndDecryptModelConfig } from './model-config'
import { buildProviderConfig, defaultModelAuthMethod } from './model-provider'

const MASTER = randomBytes(32).toString('hex')

describe('model provider auth defaults', () => {
  it('Anthropic compatible 默认使用 Bearer 认证', () => {
    expect(defaultModelAuthMethod('anthropic-compatible')).toBe('bearer')
    expect(defaultModelAuthMethod('anthropic')).toBe('api-key')

    expect(buildProviderConfig({
      provider: 'anthropic-compatible',
      apiKey: 'sk-ant-test-123456',
      baseUrl: 'https://proxy.example.com/anthropic',
      model: 'mimo-v2.5-pro',
    })).toMatchObject({
      kind: 'anthropic-compatible',
      authMethod: 'bearer',
    })
  })

  it('加载旧 Anthropic compatible 配置缺少 auth_method 时按 Bearer 处理', async () => {
    vi.stubGlobal('useRuntimeConfig', () => ({ masterEncryptionKey: MASTER }))

    const row = {
      provider: 'anthropic-compatible',
      base_url: 'https://proxy.example.com/anthropic',
      auth_method: null,
      default_model: 'mimo-v2.5-pro',
      api_key_ciphertext: encryptSecret('sk-ant-test-123456', MASTER),
      user_id: 'user-1',
    }
    const filters = {
      eq: vi.fn(() => filters),
      single: vi.fn(async () => ({ data: row, error: null })),
    }
    const client = {
      from: vi.fn(() => ({
        select: vi.fn(() => filters),
      })),
    }

    const config = await loadAndDecryptModelConfig(client, 'user-1', 'config-1')

    expect(config).toMatchObject({
      kind: 'anthropic-compatible',
      authMethod: 'bearer',
      apiKey: 'sk-ant-test-123456',
    })
  })
})
