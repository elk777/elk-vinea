import { generateText } from 'ai'
import { pickProvider, type ProviderConfig } from '@elk/agent-core'

function sanitizeErrorMessage(message: string, apiKey: string): string {
  return apiKey ? message.replaceAll(apiKey, '[redacted]') : message
}

export function explainModelTestError(message: string): string {
  if (/key\s+not\s+found/i.test(message)) {
    return '上游返回 key Not Found：当前 Key、Base URL、认证字段或所选模型在生成接口下不匹配。请换成可用于文本生成的模型，或切换正确的 API 格式/认证字段后再试。'
  }
  if (/model.*not.*found|not.*found.*model/i.test(message)) {
    return '上游返回模型不存在：请确认所选模型 ID 在当前 Base URL 和 Key 下可用于文本生成。'
  }
  return message
}

export async function testModelConfig(
  config: ProviderConfig,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    await generateText({
      model: pickProvider(config),
      prompt: 'ping',
      maxTokens: 1,
    })
    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : '测试调用失败'
    return { ok: false, error: explainModelTestError(sanitizeErrorMessage(message, config.apiKey)) }
  }
}
