export function emailFormatValidationError(value: string): string {
  const email = value.trim().toLowerCase()
  if (!email) return '请先填写邮箱'
  if (email.length > 254) return '邮箱地址过长，请使用有效的邮箱地址'

  const parts = email.split('@')
  if (parts.length !== 2) return '请输入有效的邮箱地址'

  const [localPart, domain] = parts
  if (!localPart || !domain || localPart.length > 64) return '请输入有效的邮箱地址'
  if (localPart.startsWith('.') || localPart.endsWith('.') || localPart.includes('..')) {
    return '请输入有效的邮箱地址'
  }
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(localPart)) return '请输入有效的邮箱地址'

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

  if (hasInvalidDomain) return '请输入有效的邮箱地址'

  return ''
}
