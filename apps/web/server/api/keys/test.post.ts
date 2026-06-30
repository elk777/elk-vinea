import { modelConfigTestRequestSchema } from '@elk/shared-schema'
import { isCompatibleProvider } from '~~/server/utils/model-provider'
import { validateModelConfig } from '~~/server/utils/model-validation'
import { assertSafeBaseUrl } from '~~/server/utils/ssrf'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const body = await readValidatedBody(event, (value) =>
    modelConfigTestRequestSchema.parse(value))

  const baseUrl = isCompatibleProvider(body.provider) ? body.base_url : undefined
  if (baseUrl) assertSafeBaseUrl(baseUrl)

  const result = await validateModelConfig({
    provider: body.provider,
    apiKey: body.api_key,
    model: body.default_model,
    baseUrl,
    authMethod: body.auth_method,
  })
  if (!result.ok) {
    const message = `模型测试失败：${result.error}`
    throw createError({
      statusCode: 400,
      statusMessage: 'Model test failed',
      data: { message },
    })
  }

  return {
    ok: true,
    provider: result.provider,
    auth_method: result.authMethod,
  }
})
