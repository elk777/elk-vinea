import { describe, expect, it } from 'vitest'
import { enterpriseEmailValidationError } from './enterpriseEmail'

describe('enterpriseEmailValidationError', () => {
  it('拦截个人邮箱域名', () => {
    expect(enterpriseEmailValidationError('118@qq.com')).toBe('请使用企业邮箱，QQ、163、Gmail 等个人邮箱暂不支持')
    expect(enterpriseEmailValidationError('user@gmail.com')).toBe('请使用企业邮箱，QQ、163、Gmail 等个人邮箱暂不支持')
    expect(enterpriseEmailValidationError('user@163.com')).toBe('请使用企业邮箱，QQ、163、Gmail 等个人邮箱暂不支持')
  })

  it('拦截个人邮箱子域名和临时邮箱', () => {
    expect(enterpriseEmailValidationError('user@mail.qq.com')).toBe('请使用企业邮箱，QQ、163、Gmail 等个人邮箱暂不支持')
    expect(enterpriseEmailValidationError('user@mailinator.com')).toBe('请使用企业邮箱，临时邮箱暂不支持')
  })

  it('拦截明显异常的邮箱格式', () => {
    expect(enterpriseEmailValidationError('')).toBe('请先填写企业邮箱')
    expect(enterpriseEmailValidationError('elk')).toBe('请输入有效的企业邮箱地址')
    expect(enterpriseEmailValidationError('elk@company')).toBe('请输入有效的企业邮箱地址')
    expect(enterpriseEmailValidationError('elk..ops@company.com')).toBe('请输入有效的企业邮箱地址')
    expect(enterpriseEmailValidationError('elk@bad_domain.com')).toBe('请输入有效的企业邮箱地址')
  })

  it('允许正常企业域名邮箱', () => {
    expect(enterpriseEmailValidationError('elk@company.com')).toBe('')
    expect(enterpriseEmailValidationError('elk.ops@sub.company.co')).toBe('')
    expect(enterpriseEmailValidationError('ELK@Company.COM')).toBe('')
  })
})
