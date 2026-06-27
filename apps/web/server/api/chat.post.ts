import { serverSupabaseClient } from '#supabase/server'
import { streamText } from 'ai'
import {
  chatRequestSchema,
  projectSchema,
} from '@elk/shared-schema'
import {
  buildContextBlock,
  buildMessages,
  buildSystemPrompt,
  decideMode,
  pickProvider,
  toolDefinitions,
  type HistoryMessage,
} from '@elk/agent-core'
import { loadAndDecryptModelConfig } from '~~/server/utils/model-config'
import { checkRateLimit } from '~~/server/utils/rate-limit'
import { requireUser } from '~~/server/utils/supabase'

interface SupabaseError {
  message: string
}

interface ProjectSelectFilters {
  eq(column: 'id' | 'owner_id', value: string): ProjectSelectFilters
  single(): Promise<{ data: unknown; error: SupabaseError | null }>
}

interface ProjectsTable {
  select(columns: '*'): ProjectSelectFilters
}

interface ConversationRow {
  role: HistoryMessage['role']
  content_json: unknown
}

interface ConversationSelectFilters {
  eq(column: 'project_id', value: string): ConversationSelectFilters
  order(column: 'created_at', options: { ascending: boolean }): ConversationSelectFilters
  limit(count: number): Promise<{ data: ConversationRow[] | null; error: SupabaseError | null }>
}

interface ConversationInsertPayload {
  project_id: string
  role: HistoryMessage['role']
  content_json: unknown
  model_provider?: string
  model_name?: string
  tokens_input?: number | null
  tokens_output?: number | null
}

interface ConversationsTable {
  select(columns: 'role,content_json'): ConversationSelectFilters
  insert(payload: ConversationInsertPayload): Promise<{ error: SupabaseError | null }>
}

function extractConversationText(content: unknown): string {
  if (typeof content === 'string') return content
  if (content && typeof content === 'object' && 'text' in content) {
    const text = (content as { text?: unknown }).text
    return typeof text === 'string' ? text : ''
  }
  return ''
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const rateLimit = checkRateLimit(user.id, 30, 60_000)
  if (!rateLimit.ok) {
    throw createError({
      statusCode: 429,
      statusMessage: `请求过于频繁，请 ${Math.ceil(rateLimit.retryAfterMs / 1000)}s 后重试`,
    })
  }

  const body = await readValidatedBody(event, (value) => chatRequestSchema.parse(value))
  const client = await serverSupabaseClient(event)
  const projectsTable = client.from('projects') as unknown as ProjectsTable
  const conversationsTable = client.from('conversations') as unknown as ConversationsTable

  const { data: projectRow, error } = await projectsTable
    .select('*')
    .eq('id', body.projectId)
    .eq('owner_id', user.id)
    .single()
  if (error || !projectRow) throw createError({ statusCode: 404, statusMessage: '项目不存在' })

  const project = projectSchema.parse(projectRow)
  const mode = decideMode({
    currentVersion: project.current_version,
    userMessage: body.userMessage,
  })

  const providerConfig = await loadAndDecryptModelConfig(client, user.id, body.modelConfigId)
  const model = pickProvider(providerConfig)
  const { data: rows } = await conversationsTable
    .select('role,content_json')
    .eq('project_id', body.projectId)
    .order('created_at', { ascending: true })
    .limit(50)
  const history: HistoryMessage[] = (rows ?? []).map((row) => ({
    role: row.role,
    content: extractConversationText(row.content_json),
  }))
  const context = buildContextBlock({
    fileTree: [],
    devLogTail: '',
    activeModel: providerConfig.model,
  })

  await conversationsTable.insert({
    project_id: body.projectId,
    role: 'user',
    content_json: { text: body.userMessage },
  })

  const messages = buildMessages({
    history,
    context,
    userMessage: body.userMessage,
  })

  if (mode === 'A') {
    const result = streamText({
      model,
      system: buildSystemPrompt('A'),
      messages,
      onFinish: async ({ text, usage }) => {
        await conversationsTable.insert({
          project_id: body.projectId,
          role: 'assistant',
          content_json: { text },
          model_provider: providerConfig.kind,
          model_name: providerConfig.model,
          tokens_input: usage.promptTokens,
          tokens_output: usage.completionTokens,
        })
      },
    })

    return result.toTextStreamResponse()
  }

  const result = streamText({
    model,
    system: buildSystemPrompt('B'),
    messages,
    tools: toolDefinitions,
    maxSteps: 12,
    onStepFinish: async ({ text, toolCalls, usage }) => {
      if (!text && toolCalls.length === 0) return
      await conversationsTable.insert({
        project_id: body.projectId,
        role: 'assistant',
        content_json: { text, toolCalls },
        model_provider: providerConfig.kind,
        model_name: providerConfig.model,
        tokens_input: usage.promptTokens,
        tokens_output: usage.completionTokens,
      })
    },
  })

  return result.toDataStreamResponse()
})
