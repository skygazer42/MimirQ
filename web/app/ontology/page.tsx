'use client'

import { Suspense, useSyncExternalStore } from 'react'
import { useSearchParams } from 'next/navigation'
import { AppFrame } from '@/components/app-frame'
import { getAuthSessionKey, subscribeAuthSession } from '@/lib/auth-storage'
import { OntologyWorkspace } from './ontology-workspace'

function OntologyEntry() {
  const sessionKey = useSyncExternalStore(subscribeAuthSession, getAuthSessionKey, getAuthSessionKey)
  const params = useSearchParams()
  const datasetId = params.get('generateForDataset') ?? ''
  const targetOntologyId = params.get('ontologyId') ?? ''
  const stage = params.get('stage')
  const pendingBindDataset = datasetId ? { id: datasetId, name: params.get('datasetName')?.trim() || datasetId } : null
  return (
    <OntologyWorkspace
      key={JSON.stringify([sessionKey, targetOntologyId, stage, pendingBindDataset])}
      sessionKey={sessionKey}
      pendingBindDataset={pendingBindDataset}
      targetOntologyId={targetOntologyId}
      startInRuntime={stage === 'runtime'}
    />
  )
}

export default function OntologyPage() {
  return (
    <AppFrame>
      <Suspense fallback={<p role="status">正在读取企业本体…</p>}>
        <OntologyEntry />
      </Suspense>
    </AppFrame>
  )
}
