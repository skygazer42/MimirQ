import { expect, it } from 'vitest'
import { buildDocumentWorkflowHref, readDocumentWorkflowContext } from './document-workflow-links'

it.each(['dataset_id=core&document_id=file', 'dataset=core&doc=file', 'datasetId=core&docId=file'])(
  'restores both identifiers from %s',
  (search) => {
    expect(readDocumentWorkflowContext(new URLSearchParams(search))).toEqual({ datasetId: 'core', documentId: 'file' })
  },
)
it.each(['/knowledge', '/parsing', '/data-governance', '/chunk-preview'])(
  'retains the same scope and document through %s',
  (path) => {
    const href = buildDocumentWorkflowHref(path, 'core/a', 'doc b')
    expect(readDocumentWorkflowContext(new URL(href, 'http://localhost').searchParams)).toEqual({
      datasetId: 'core/a',
      documentId: 'doc b',
    })
  },
)
it('keeps an unscoped workspace unscoped', () => {
  expect(buildDocumentWorkflowHref('/knowledge')).toBe('/knowledge')
  expect(readDocumentWorkflowContext(new URLSearchParams())).toEqual({ datasetId: null, documentId: null })
})
