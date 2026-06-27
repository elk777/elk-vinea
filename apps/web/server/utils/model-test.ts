import { generateText } from 'ai'
import { pickProvider, type ProviderConfig } from '@elk/agent-core'

function sanitizeErrorMessage(message: string, apiKey: string): string {
  return apiKey ? message.replaceAll(apiKey, '[redacted]') : message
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
    return { ok: false, error: sanitizeErrorMessage(message, config.apiKey) }
  }
}
