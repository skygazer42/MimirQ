'use client'

import { useRef, useState } from 'react'
import { ChevronRight } from '@/components/icons'
import { ParserIcon } from '@/components/parser-icon'
import type { ParserBackendIconKey } from '@/lib/parser-options'
import { cn } from '@/lib/utils'
import type {
  DoclingConfig,
  Etl4LlmConfig,
  MagicPDFConfig,
  MarkerConfig,
  MinerUConfig,
  PaddleVLConfig,
  TextInConfig,
} from '@/types/settings'
import { ParserConfigDialog, type ParserId } from './parser-config-dialog'
import styles from '../settings.module.css'

export type ParserServicesSectionProps = {
  mineru: MinerUConfig
  etl4llm: Etl4LlmConfig
  marker: MarkerConfig
  docling: DoclingConfig
  paddleVl: PaddleVLConfig
  textIn: TextInConfig
  magicPdf: MagicPDFConfig
  updateMinerU: (patch: Partial<MinerUConfig>) => void
  updateEtl4Llm: (patch: Partial<Etl4LlmConfig>) => void
  updateMarker: (patch: Partial<MarkerConfig>) => void
  updateDocling: (patch: Partial<DoclingConfig>) => void
  updatePaddleVL: (patch: Partial<PaddleVLConfig>) => void
  updateTextIn: (patch: Partial<TextInConfig>) => void
  updateMagicPDF: (patch: Partial<MagicPDFConfig>) => void
}

export function ParserServicesSection(props: Readonly<ParserServicesSectionProps>) {
  const [selected, setSelected] = useState<ParserId | null>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const { mineru, etl4llm, docling, marker, paddleVl, textIn, magicPdf } = props
  const services: ReadonlyArray<{
    id: ParserId
    name: string
    parserIcon: ParserBackendIconKey
    configured: boolean
    endpoint: string
  }> = [
    {
      id: 'mineru',
      name: 'MinerU',
      parserIcon: 'mineru',
      configured: Boolean(mineru.local_server_url.trim() || (mineru.api_base.trim() && mineru.api_token.trim())),
      endpoint: mineru.local_server_url.trim() || mineru.api_base.trim(),
    },
    {
      id: 'etl4llm',
      name: 'ETL4LLM',
      parserIcon: 'etl4llm',
      configured: Boolean(etl4llm.api_url.trim()),
      endpoint: etl4llm.api_url.trim(),
    },
    {
      id: 'docling',
      name: 'Docling Serve',
      parserIcon: 'docling',
      configured: Boolean(docling.api_url.trim()),
      endpoint: docling.api_url.trim(),
    },
    {
      id: 'marker',
      name: 'Marker',
      parserIcon: 'marker',
      configured: Boolean(marker.api_url.trim()),
      endpoint: marker.api_url.trim(),
    },
    {
      id: 'paddleVl',
      name: 'PaddleOCR-VL',
      parserIcon: 'paddle_vl',
      configured: Boolean(paddleVl.api_url.trim()),
      endpoint: paddleVl.api_url.trim(),
    },
    {
      id: 'textIn',
      name: 'TextIn xParse',
      parserIcon: 'textin',
      configured: Boolean(textIn.api_url.trim() && textIn.app_id.trim() && textIn.secret_code.trim()),
      endpoint: textIn.api_url.trim(),
    },
    {
      id: 'magicPdf',
      name: 'MagicPDF',
      parserIcon: 'magicpdf',
      configured: Boolean(magicPdf.models_dir.trim() || magicPdf.api_url.trim()),
      endpoint: magicPdf.api_url.trim() || magicPdf.models_dir.trim(),
    },
  ]

  return (
    <div className={styles.parserServices}>
      {services.map(({ id, name, parserIcon, configured, endpoint }) => (
        <button
          key={id}
          type="button"
          aria-label={name}
          aria-haspopup="dialog"
          data-parser={id}
          data-configured={configured}
          className={cn(styles.parserServiceRow, 'focus-ring')}
          onClick={(event) => {
            opener.current = event.currentTarget
            setSelected(id)
          }}
        >
          <span className={styles.parserServiceIcon}>
            <ParserIcon parser={parserIcon} className="size-[18px]" />
          </span>
          <span className={styles.parserServiceIdentity}>
            <span className={styles.parserServiceTitle}>
              {name}
              {configured ? (
                <span data-configuration-dot aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-success" />
              ) : null}
            </span>
            {configured ? (
              <span className={styles.parserServiceMeta} title={endpoint}>
                {endpoint}
              </span>
            ) : null}
          </span>
          <span className="sr-only">{configured ? '已配置' : '未配置'}</span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </button>
      ))}
      {selected ? (
        <ParserConfigDialog
          {...props}
          parser={selected}
          onClose={() => setSelected(null)}
          onReturnFocus={() => opener.current?.focus()}
        />
      ) : null}
    </div>
  )
}
