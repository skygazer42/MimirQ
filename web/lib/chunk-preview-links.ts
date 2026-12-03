import { buildDocumentWorkflowHref } from '@/lib/document-workflow-links'

export function buildChunkPreviewDocumentHref(documentId: string, datasetId?: string | null): string {
  return buildDocumentWorkflowHref('/chunk-preview', datasetId, documentId)
}
