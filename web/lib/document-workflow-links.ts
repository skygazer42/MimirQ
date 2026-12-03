type QueryParams = Pick<URLSearchParams, 'get'>

export function readDocumentWorkflowContext(params: QueryParams) {
  return {
    datasetId: params.get('dataset_id') || params.get('dataset') || params.get('datasetId') || null,
    documentId: params.get('document_id') || params.get('doc') || params.get('docId') || null,
  }
}

export function buildDocumentWorkflowHref(path: string, datasetId?: string | null, documentId?: string | null) {
  const params = new URLSearchParams()
  if (datasetId) params.set('dataset_id', datasetId)
  if (documentId) params.set('document_id', documentId)
  return params.size ? `${path}?${params}` : path
}
