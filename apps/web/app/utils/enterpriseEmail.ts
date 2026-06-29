const PERSONAL_EMAIL_DOMAINS = new Set([
  'qq.com',
  'vip.qq.com',
  'foxmail.com',
  'gmail.com',
  'googlemail.com',
  '163.com',
  '126.com',
  'yeah.net',
  'sina.com',
  'sina.cn',
  'sohu.com',
  'tom.com',
  'aliyun.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'yahoo.com.cn',
  'icloud.com',
  'me.com',
  'mac.com',
  'proton.me',
  'protonmail.com',
  'aol.com',
  '139.com',
  '189.cn',
  'wo.cn',
  '21cn.com',
])

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  '10minutemail.com',
  '20minutemail.com',
  '33mail.com',
  'dispostable.com',
  'fakeinbox.com',
  'guerrillamail.com',
  'guerrillamail.net',
  'maildrop.cc',
  'mailinator.com',
  'moakt.com',
  'sharklasers.com',
  'tempmail.com',
  'tempmail.net',
  'temp-mail.org',
  'throwawaymail.com',
  'trashmail.com',
  'yopmail.com',
])

function isBlockedEmailDomain(domain: string, blockedDomains: Set<string>): boolean {
  return blockedDomains.has(domain) || Array.from(blockedDomains).some((blockedDomain) => domain.endsWith(`.${blockedDomain}`))
}

export function enterpriseEmailValidationError(value: string): string {
  const email = value.trim().toLowerCase()
  if (!email) return '请先填写企业邮箱'
  if (email.length > 254) return '邮箱地址过长，请使用有效的企业邮箱'

  const parts = email.split('@')
  if (parts.length !== 2) return '请输入有效的企业邮箱地址'

  const [localPart, domain] = parts
  if (!localPart || !domain || localPart.length > 64) return '请输入有效的企业邮箱地址'
  if (localPart.startsWith('.') || localPart.endsWith('.') || localPart.includes('..')) {
    return '请输入有效的企业邮箱地址'
  }
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(localPart)) return '请输入有效的企业邮箱地址'

  const labels = domain.split('.')
  const tld = labels.at(-1) ?? ''
  const hasInvalidDomain = labels.length < 2
    || labels.some((label) => (
      !label
      || label.length > 63
      || label.startsWith('-')
      || label.endsWith('-')
      || !/^[a-z0-9-]+$/.test(label)
    ))
    || !/^[a-z]{2,24}$/.test(tld)

  if (hasInvalidDomain) return '请输入有效的企业邮箱地址'
  if (isBlockedEmailDomain(domain, PERSONAL_EMAIL_DOMAINS)) return '请使用企业邮箱，QQ、163、Gmail 等个人邮箱暂不支持'
  if (isBlockedEmailDomain(domain, DISPOSABLE_EMAIL_DOMAINS)) return '请使用企业邮箱，临时邮箱暂不支持'

  return ''
}
