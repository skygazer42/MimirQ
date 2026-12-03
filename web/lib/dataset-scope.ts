import { getAuthCacheScope } from '@/lib/auth-storage'
import { readClientStorage, removeClientStorage, writeClientStorage } from '@/lib/client-storage'

function storageKey() {
  return `ragvia.dataset-scope:${getAuthCacheScope()}`
}

export function readStoredDatasetScope(): string | null {
  const raw = readClientStorage(storageKey())
  if (raw === null) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  return typeof value === 'string' && value.trim().length > 0 ? value : null
}

export function writeStoredDatasetScope(datasetId: string | null): void {
  if (datasetId === null) removeClientStorage(storageKey())
  else writeClientStorage(storageKey(), JSON.stringify(datasetId))
}

export function resolveInitialDatasetId({
  urlDatasetId,
  storedDatasetId,
  datasets,
  preferNonEmpty = true,
}: {
  urlDatasetId?: string | null
  storedDatasetId?: string | null
  datasets: readonly {
    id: string
    document_count?: number | null
    ingestion_summary?: { total_documents: number } | null
  }[]
  preferNonEmpty?: boolean
}): string {
  const urlDataset = datasets.find((dataset) => dataset.id === urlDatasetId)
  if (urlDataset) return urlDataset.id
  const storedDataset = datasets.find((dataset) => dataset.id === storedDatasetId)
  if (storedDataset) return storedDataset.id
  if (preferNonEmpty) {
    const nonEmpty = datasets.find(
      (dataset) => (dataset.document_count ?? dataset.ingestion_summary?.total_documents ?? 0) > 0,
    )
    if (nonEmpty) return nonEmpty.id
  }
  return datasets[0]?.id ?? ''
}
