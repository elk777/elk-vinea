import { describe, expect, it } from 'vitest'
import { assertSafeBaseUrl, isPrivateHost } from './ssrf'

describe('isPrivateHost', () => {
  it.each([
    'localhost',
    '127.0.0.1',
    '::1',
    '0.0.0.0',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.1',
    '192.168.1.1',
    '169.254.1.1',
  ])('拦私有/本地地址 %s', (host) => {
    expect(isPrivateHost(host)).toBe(true)
  })

  it.each(['api.openai.com', 'api.deepseek.com', '8.8.8.8', '172.32.0.1'])(
    '放行公网地址 %s',
    (host) => {
      expect(isPrivateHost(host)).toBe(false)
    },
  )
})

describe('assertSafeBaseUrl', () => {
  it('放行公网 https', () => {
    expect(() => assertSafeBaseUrl('https://api.deepseek.com/v1')).not.toThrow()
  })

  it('拦 localhost', () => {
    expect(() => assertSafeBaseUrl('http://localhost:11434/v1')).toThrow()
  })

  it('拦非 http 协议', () => {
    expect(() => assertSafeBaseUrl('file:///etc/passwd')).toThrow()
  })

  it('拦 user@host 绕过', () => {
    expect(() => assertSafeBaseUrl('http://127.0.0.1@evil.com')).toThrow()
  })
})
