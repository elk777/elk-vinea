const FILE_BUCKET = 'project-content'
const SNAPSHOT_BUCKET = 'project-snapshots'

interface SupabaseError {
  message: string
}

interface StorageFile {
  name: string
}

interface StorageBucket {
  upload(
    path: string,
    bytes: Uint8Array,
    options: { contentType: string; upsert: boolean },
  ): Promise<{ error: SupabaseError | null }>
  download(path: string): Promise<{
    data: { arrayBuffer(): Promise<ArrayBuffer> } | ArrayBuffer | null
    error: SupabaseError | null
  }>
  list(prefix: string): Promise<{ data: StorageFile[] | null; error: SupabaseError | null }>
}

interface SupabaseStorageClientLike {
  storage: {
    from(bucket: typeof FILE_BUCKET | typeof SNAPSHOT_BUCKET): StorageBucket
  }
}

function isAlreadyExistsError(error: { message?: string } | null): boolean {
  const message = error?.message?.toLowerCase() ?? ''
  return message.includes('already') || message.includes('exists') || message.includes('duplicate')
}

export async function uploadFileContent(
  client: SupabaseStorageClientLike,
  userId: string,
  hash: string,
  bytes: Uint8Array,
): Promise<{ storageKey: string; uploaded: boolean }> {
  const storageKey = `${userId}/${hash}`
  const bucket = client.storage.from(FILE_BUCKET)
  const { error } = await bucket.upload(storageKey, bytes, {
    contentType: 'application/octet-stream',
    upsert: false,
  })

  if (error && isAlreadyExistsError(error)) return { storageKey, uploaded: false }
  if (error) throw new Error(`uploadFileContent: ${error.message}`)
  return { storageKey, uploaded: true }
}

export async function uploadTarball(
  client: SupabaseStorageClientLike,
  userId: string,
  projectId: string,
  version: number,
  bytes: Uint8Array,
): Promise<{ storageKey: string }> {
  const storageKey = `${userId}/${projectId}/v${version}.tar.gz`
  const bucket = client.storage.from(SNAPSHOT_BUCKET)
  const { error } = await bucket.upload(storageKey, bytes, {
    contentType: 'application/gzip',
    upsert: true,
  })

  if (error) throw new Error(`uploadTarball: ${error.message}`)
  return { storageKey }
}

export async function downloadTarball(
  client: SupabaseStorageClientLike,
  userId: string,
  projectId: string,
  version: number,
): Promise<Uint8Array> {
  const storageKey = `${userId}/${projectId}/v${version}.tar.gz`
  const bucket = client.storage.from(SNAPSHOT_BUCKET)
  const { data, error } = await bucket.download(storageKey)

  if (error || !data) throw new Error(`downloadTarball: ${error?.message ?? 'no data'}`)
  const buffer = data instanceof ArrayBuffer ? data : await data.arrayBuffer()
  return new Uint8Array(buffer)
}

export async function listSnapshots(
  client: SupabaseStorageClientLike,
  userId: string,
  projectId: string,
): Promise<number[]> {
  const prefix = `${userId}/${projectId}`
  const bucket = client.storage.from(SNAPSHOT_BUCKET)
  const { data, error } = await bucket.list(prefix)

  if (error) throw new Error(`listSnapshots: ${error.message}`)

  return (data ?? [])
    .map((file: StorageFile) => file.name.split('/').pop() ?? file.name)
    .map((name: string) => /^v(\d+)\.tar\.gz$/.exec(name)?.[1])
    .filter((version): version is string => version != null)
    .map((version: string) => Number(version))
}
