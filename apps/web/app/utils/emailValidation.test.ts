import { describe, expect, it } from 'vitest'
import { emailFormatValidationError } from './emailValidation'

describe('emailFormatValidationError', () => {
  it('允许常见个人邮箱和公司邮箱', () => {
    expect(emailFormatValidationError('118@qq.com')).toBe('')
    expect(emailFormatValidationError('user@gmail.com')).toBe('')
    expect(emailFormatValidationError('user@163.com')).toBe('')
    expect(emailFormatValidationError('elk@company.com')).toBe('')
    expect(emailFormatValidationError('elk.ops@sub.company.co')).toBe('')
    expect(emailFormatValidationError('ELK@Company.COM')).toBe('')
  })

  it('允许可接收验证码的普通邮箱域名', () => {
    expect(emailFormatValidationError('user@mail.qq.com')).toBe('')
    expect(emailFormatValidationError('user@mailinator.com')).toBe('')
  })

  it('拦截明显异常的邮箱格式', () => {
    expect(emailFormatValidationError('')).toBe('请先填写邮箱')
    expect(emailFormatValidationError('elk')).toBe('请输入有效的邮箱地址')
    expect(emailFormatValidationError('elk@@company.com')).toBe('请输入有效的邮箱地址')
    expect(emailFormatValidationError('elk@company')).toBe('请输入有效的邮箱地址')
    expect(emailFormatValidationError('elk..ops@company.com')).toBe('请输入有效的邮箱地址')
    expect(emailFormatValidationError('.elk@company.com')).toBe('请输入有效的邮箱地址')
    expect(emailFormatValidationError('elk.@company.com')).toBe('请输入有效的邮箱地址')
    expect(emailFormatValidationError('elk@bad_domain.com')).toBe('请输入有效的邮箱地址')
  })

  it('拦截过长邮箱地址', () => {
    expect(emailFormatValidationError(`${'a'.repeat(65)}@company.com`)).toBe('请输入有效的邮箱地址')
    expect(emailFormatValidationError(`${'a'.repeat(245)}@company.com`)).toBe('邮箱地址过长，请使用有效的邮箱地址')
  })
})
