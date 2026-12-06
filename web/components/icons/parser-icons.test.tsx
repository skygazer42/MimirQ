// @vitest-environment jsdom

import fs from 'node:fs'
import path from 'node:path'
import { type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { FeatureFlagsSection } from '@/app/settings/_sections/feature-flags-section'
import { ParserServicesSection } from '@/app/settings/_sections/parser-services-section'
import { PARSER_LOGO_SRC_BY_KEY, ParserIcon } from '@/components/parser-icon'
import { PARSER_BACKEND_OPTIONS } from '@/lib/parser-options'

function renderToDom(element: ReactElement): HTMLDivElement {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(element)
  return host
}

function getRenderedVisualId(container: Element | null): string {
  if (!container) return ''
  const img = container.querySelector('img[data-parser-icon]')
  if (img) return `img:${img.getAttribute('src') ?? ''}`
  const svg = container.querySelector('svg[data-platform-icon]')
  if (svg) return `svg:${svg.getAttribute('data-platform-icon') ?? ''}`
  return ''
}

describe('parser backend brand icons', () => {
  it('ships an existing static logo asset for every branded parser', () => {
    const publicDir = path.resolve(__dirname, '../../public')
    const srcs = Object.values(PARSER_LOGO_SRC_BY_KEY)
    expect(new Set(srcs).size).toBe(srcs.length)
    for (const src of srcs) {
      const fullPath = path.join(publicDir, src.replace(/^\//, ''))
      expect(fs.existsSync(fullPath), `Missing parser logo asset: ${src}`).toBe(true)
    }
  })

  it('assigns a distinct rendered visual to every primary parser backend option', () => {
    const visuals = PARSER_BACKEND_OPTIONS.map((option) => {
      const host = renderToDom(<ParserIcon parser={option.icon} />)
      return getRenderedVisualId(host)
    })

    expect(visuals.every((id) => id.length > 0)).toBe(true)
    expect(new Set(visuals).size).toBe(PARSER_BACKEND_OPTIONS.length)
  })

  it('keeps all 9 feature-flag parsers distinct and aligned with parser service rows', () => {
    const flagsHost = renderToDom(
      <FeatureFlagsSection
        getFeatureValue={() => false}
        toggleFeature={vi.fn()}
        bm25Enabled={true}
        onToggleBm25={vi.fn()}
      />,
    )

    const allFlagButtons = Array.from(flagsHost.querySelectorAll('button'))
    const flagVisualByName = new Map<string, string>()
    for (const button of allFlagButtons) {
      const label = button.querySelector('span > span')?.textContent?.trim() ?? ''
      flagVisualByName.set(label, getRenderedVisualId(button))
    }

    expect(allFlagButtons.length).toBe(12)
    expect(new Set(flagVisualByName.values()).size).toBe(allFlagButtons.length)

    const noop = vi.fn()
    const servicesHost = renderToDom(
      <ParserServicesSection
        mineru={{
          api_token: '',
          api_base: '',
          backend: 'pipeline',
          model_version: 'vlm',
          local_server_url: '',
          vl_server: '',
        }}
        etl4llm={{
          api_url: '',
          timeout_sec: 120,
          mode: 'partition',
          force_ocr: false,
          enable_formula: true,
          extract_images: true,
          filter_page_header_footer: false,
        }}
        marker={{ api_url: '', timeout_sec: 600 }}
        docling={{
          api_url: '',
          api_key: '',
          request_timeout_sec: 600,
          health_timeout_sec: 5,
          http_trust_env: false,
          ocr_enabled: true,
        }}
        paddleVl={{ api_url: '', timeout_sec: 600, pipeline_version: 'v1.5', mode: 'doc_parser' }}
        textIn={{
          api_url: '',
          app_id: '',
          secret_code: '',
          timeout_sec: 180,
          parse_mode: 'auto',
          table_flavor: 'html',
          apply_document_tree: true,
          markdown_details: true,
          get_image: 'none',
          dpi: 144,
          page_count: 0,
        }}
        magicPdf={{
          api_url: '',
          request_timeout_sec: 600,
          max_concurrent_jobs: 1,
          cli: 'magic-pdf',
          method: 'auto',
          lang: '',
          debug: false,
          timeout_sec: 600,
          models_dir: '',
          device_mode: 'cpu',
          keep_artifacts: false,
        }}
        updateMinerU={noop}
        updateEtl4Llm={noop}
        updateMarker={noop}
        updateDocling={noop}
        updatePaddleVL={noop}
        updateTextIn={noop}
        updateMagicPDF={noop}
      />,
    )

    const serviceChecks: ReadonlyArray<[string, string]> = [
      ['mineru', 'MinerU'],
      ['etl4llm', 'ETL4LLM'],
      ['docling', 'Docling'],
      ['marker', 'Marker'],
      ['paddleVl', 'PaddleOCR-VL'],
      ['textIn', 'TextIn xParse'],
      ['magicPdf', 'MagicPDF'],
    ]

    const serviceVisuals: string[] = []
    for (const [parserId, flagName] of serviceChecks) {
      const row = servicesHost.querySelector(`button[data-parser="${parserId}"]`)
      const visual = getRenderedVisualId(row)
      expect(visual).toBe(flagVisualByName.get(flagName))
      serviceVisuals.push(visual)
    }

    expect(new Set(serviceVisuals).size).toBe(serviceChecks.length)
  })
})
