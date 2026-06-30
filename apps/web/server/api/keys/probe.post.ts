import { modelProbeRequestSchema, modelProbeResponseSchema } from '@elk/shared-schema'
import { probeModelEndpoint } from '~~/server/utils/model-probe'
import { assertSafeBaseUrl } from '~~/server/utils/ssrf'
import { requireUser } from '~~/server/utils/supabase'

export default defineEventHandler(async (event) => {
  await requireUser(event)
  const body = await readValidatedBody(event, (value) =>
    modelProbeRequestSchema.parse(value))

  if (body.base_url) assertSafeBaseUrl(body.base_url)

  const result = await probeModelEndpoint({
    providerHint: body.provider_hint,
    apiKey: body.api_key,
    baseUrl: body.base_url,
    authMethod: body.auth_method,
    probeModel: body.probe_model,
  })

  return modelProbeResponseSchema.parse(result)
})
