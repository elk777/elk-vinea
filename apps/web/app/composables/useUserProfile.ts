interface MetadataRecord {
  [key: string]: unknown
}

function asMetadataRecord(value: unknown): MetadataRecord {
  return value && typeof value === 'object' ? value as MetadataRecord : {}
}

function readString(record: MetadataRecord, keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }

  return ''
}

function titleProvider(value: string): string {
  const normalized = value.trim().toLowerCase()
  if (normalized === 'github') return 'GitHub'
  if (normalized === 'google') return 'Google'
  if (normalized === 'email') return '邮箱'
  return value.trim()
}

function createInitials(name: string, email: string): string {
  const source = name || email || 'Vinea'
  const parts = source
    .split(/[\s._-]+/)
    .map((part) => part.trim())
    .filter(Boolean)

  if (parts.length >= 2) {
    return parts
      .slice(0, 2)
      .map((part) => Array.from(part)[0] ?? '')
      .join('')
      .toUpperCase()
  }

  return Array.from(source.trim()).slice(0, 2).join('').toUpperCase() || 'V'
}

export function useUserProfile() {
  const user = useSupabaseUser()

  const userMetadata = computed(() => asMetadataRecord(user.value?.user_metadata))
  const appMetadata = computed(() => asMetadataRecord(user.value?.app_metadata))
  const email = computed(() => user.value?.email ?? '')
  const displayName = computed(() => {
    const profileName = readString(userMetadata.value, ['full_name', 'name', 'display_name'])
    if (profileName) return profileName

    const localPart = email.value.split('@')[0]
    return localPart || 'Vinea 用户'
  })
  const avatarUrl = computed(() => readString(userMetadata.value, ['avatar_url', 'picture']))
  const initials = computed(() => createInitials(displayName.value, email.value))
  const providerLabel = computed(() => {
    const providers = appMetadata.value.providers
    if (Array.isArray(providers)) {
      const names = providers
        .filter((provider): provider is string => typeof provider === 'string' && provider.trim().length > 0)
        .map(titleProvider)

      if (names.length > 0) return names.join(' / ')
    }

    const provider = appMetadata.value.provider
    return typeof provider === 'string' && provider.trim() ? titleProvider(provider) : '邮箱'
  })
  const userId = computed(() => user.value?.id ?? '')
  const createdAt = computed(() => user.value?.created_at ?? null)
  const lastSignInAt = computed(() => user.value?.last_sign_in_at ?? null)
  const emailConfirmedAt = computed(() => user.value?.email_confirmed_at ?? null)

  return {
    user,
    email,
    displayName,
    avatarUrl,
    initials,
    providerLabel,
    userId,
    createdAt,
    lastSignInAt,
    emailConfirmedAt,
  }
}
