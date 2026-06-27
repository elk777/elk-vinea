import { createCipheriv, createDecipheriv, createSecretKey, randomBytes } from 'node:crypto'

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const output = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.length
  }
  return output
}

export function parseMasterKey(raw: string): Buffer {
  const candidates = [
    /^[0-9a-fA-F]+$/.test(raw) ? Buffer.from(raw, 'hex') : null,
    Buffer.from(raw, 'base64'),
  ].filter((buffer): buffer is Buffer => buffer != null && buffer.length === 32)

  if (candidates.length === 0) {
    throw new Error('MASTER_ENCRYPTION_KEY 必须是 32 字节（hex 或 base64）')
  }
  return candidates[0]!
}

export function encryptSecret(plaintext: string, masterKey: string): string {
  const key = createSecretKey(Uint8Array.from(parseMasterKey(masterKey)))
  const iv = Uint8Array.from(randomBytes(12))
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = concatBytes([
    Uint8Array.from(cipher.update(plaintext, 'utf8')),
    Uint8Array.from(cipher.final()),
  ])
  const tag = Uint8Array.from(cipher.getAuthTag())
  return `${Buffer.from(iv).toString('base64')}:${Buffer.from(concatBytes([encrypted, tag])).toString('base64')}`
}

export function decryptSecret(ciphertext: string, masterKey: string): string {
  const key = createSecretKey(Uint8Array.from(parseMasterKey(masterKey)))
  const [ivBase64, dataBase64] = ciphertext.split(':')
  if (!ivBase64 || !dataBase64) throw new Error('密文格式非法')

  const iv = Uint8Array.from(Buffer.from(ivBase64, 'base64'))
  const data = Uint8Array.from(Buffer.from(dataBase64, 'base64'))
  if (iv.length !== 12 || data.length <= 16) throw new Error('密文格式非法')

  const encrypted = data.slice(0, data.length - 16)
  const tag = data.slice(data.length - 16)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.from(concatBytes([
    Uint8Array.from(decipher.update(encrypted)),
    Uint8Array.from(decipher.final()),
  ])).toString('utf8')
}

export function maskKey(plaintext: string): string {
  if (plaintext.length < 4) return 'sk-***...****'
  return `sk-***...${plaintext.slice(-4)}`
}
