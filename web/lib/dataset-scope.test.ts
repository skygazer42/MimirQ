// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readStoredDatasetScope, resolveInitialDatasetId, writeStoredDatasetScope } from './dataset-scope'

const auth = vi.hoisted(() => ({ scope: 'tenant-a:user-a' }))
vi.mock('@/lib/auth-storage', () => ({ getAuthCacheScope: () => auth.scope }))
const datasets = [
  { id: 'empty', document_count: 0 },
  { id: 'core', document_count: 1000 },
  { id: 'other', document_count: 7 },
]

beforeEach(() => {
  localStorage.clear()
  auth.scope = 'tenant-a:user-a'
})

describe('initial dataset scope', () => {
  it('prioritizes a valid URL, including an explicitly empty dataset', () => {
    expect(resolveInitialDatasetId({ urlDatasetId: 'empty', storedDatasetId: 'core', datasets })).toBe('empty')
  })
  it('uses a valid stored scope after an absent or inaccessible URL', () => {
    expect(resolveInitialDatasetId({ urlDatasetId: 'deleted', storedDatasetId: 'other', datasets })).toBe('other')
  })
  it('prefers the first dataset with documents when neither choice is available', () => {
    expect(resolveInitialDatasetId({ storedDatasetId: 'deleted', datasets })).toBe('core')
    expect(resolveInitialDatasetId({ datasets, preferNonEmpty: false })).toBe('empty')
  })
  it('keeps genuinely empty datasets and an empty collection honest', () => {
    expect(resolveInitialDatasetId({ datasets: [{ id: 'empty', document_count: 0 }] })).toBe('empty')
    expect(resolveInitialDatasetId({ datasets: [] })).toBe('')
  })
  it('reads the document count exposed by the current dataset API', () => {
    expect(
      resolveInitialDatasetId({
        datasets: [{ id: 'empty' }, { id: 'core', ingestion_summary: { total_documents: 1000 } }],
      }),
    ).toBe('core')
  })
})

describe('stored dataset scope', () => {
  it('persists and clears the current scope', () => {
    writeStoredDatasetScope('core')
    expect(readStoredDatasetScope()).toBe('core')
    writeStoredDatasetScope(null)
    expect(readStoredDatasetScope()).toBeNull()
  })
  it('isolates both accounts and tenants', () => {
    writeStoredDatasetScope('core')
    auth.scope = 'tenant-a:user-b'
    expect(readStoredDatasetScope()).toBeNull()
    writeStoredDatasetScope('other')
    auth.scope = 'tenant-b:user-a'
    expect(readStoredDatasetScope()).toBeNull()
    auth.scope = 'tenant-a:user-a'
    expect(readStoredDatasetScope()).toBe('core')
  })
  it.each(['broken', 'null', '123', '{}', '[]', '""', '"   "'])('rejects an invalid stored value %s', (raw) => {
    localStorage.setItem('ragvia.dataset-scope:tenant-a:user-a', raw)
    expect(readStoredDatasetScope()).toBeNull()
  })
  it('is safe during SSR', () => {
    vi.stubGlobal('window', undefined)
    expect(readStoredDatasetScope()).toBeNull()
    expect(() => writeStoredDatasetScope('core')).not.toThrow()
    vi.unstubAllGlobals()
  })
})
