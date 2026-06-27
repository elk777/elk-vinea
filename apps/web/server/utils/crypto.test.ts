import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { decryptSecret, encryptSecret, maskKey, parseMasterKey } from './crypto'

const MASTER = randomBytes(32).toString('hex')

describe('crypto', () => {
  it('加密后能解密回原文', () => {
    const ciphertext = encryptSecret('sk-secret-12345', MASTER)

    expect(ciphertext).toContain(':')
    expect(decryptSecret(ciphertext, MASTER)).toBe('sk-secret-12345')
  })

  it('每次加密 IV 不同（密文不同）', () => {
    expect(encryptSecret('x', MASTER)).not.toBe(encryptSecret('x', MASTER))
  })

  it('错误 master key 解密失败抛错', () => {
    const ciphertext = encryptSecret('x', MASTER)
    const wrong = randomBytes(32).toString('hex')

    expect(() => decryptSecret(ciphertext, wrong)).toThrow()
  })

  it('maskKey 只露后四位', () => {
    expect(maskKey('sk-abcdefghij1234')).toBe('sk-***...1234')
    expect(maskKey('ab')).toBe('sk-***...****')
  })

  it('parseMasterKey 拒绝非 32 字节', () => {
    expect(() => parseMasterKey('deadbeef')).toThrow()
    expect(parseMasterKey(MASTER).length).toBe(32)
  })
})
