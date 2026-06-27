function badRequest(message: string): Error & { statusCode: number; statusMessage: string } {
  return Object.assign(new Error(message), {
    statusCode: 400,
    statusMessage: message,
  })
}

export function isPrivateHost(host: string): boolean {
  const normalized = host.toLowerCase()
  if (
    normalized === 'localhost'
    || normalized === '0.0.0.0'
    || normalized === '::1'
    || normalized === '[::1]'
    || normalized.endsWith('.localhost')
  ) {
    return true
  }
  const ipv6 = normalized.replace(/^\[(.*)]$/, '$1')
  if (ipv6.startsWith('fc') || ipv6.startsWith('fd') || ipv6.startsWith('fe80:')) {
    return true
  }

  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(normalized)
  if (!match) return false

  const octets = match.slice(1).map(Number)
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false
  }

  const first = octets[0]!
  const second = octets[1]!
  if (first === 127) return true
  if (first === 10) return true
  if (first === 192 && second === 168) return true
  if (first === 169 && second === 254) return true
  if (first === 172 && second >= 16 && second <= 31) return true
  return false
}

export function assertSafeBaseUrl(baseUrl: string): void {
  let url: URL
  try {
    url = new URL(baseUrl)
  } catch {
    throw badRequest('baseUrl 不是合法 URL')
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw badRequest('仅允许 http/https 协议')
  }
  if (url.username || url.password) {
    throw badRequest('baseUrl 不允许包含用户名/密码')
  }
  if (isPrivateHost(url.hostname)) {
    throw badRequest('baseUrl 不允许指向本地或私有网络地址')
  }
}
