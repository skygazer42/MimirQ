import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { FileTypeBadge } from '@/components/ui/file-type-icon'
import { getFileTypeMeta } from './file-type'

describe('document format identity', () => {
  it.each([
    ['notes.MD', 'MD', 'process'],
    ['notes.markdown', 'MD', 'process'],
    ['notes.txt', 'TXT', 'neutral'],
    ['report.pdf', 'PDF', 'pdf'],
    ['report.docx', 'DOCX', 'word'],
    ['table.xlsx', 'XLSX', 'sheet'],
    ['deck.pptx', 'PPTX', 'slides'],
    ['data.json', 'JSON', 'code'],
  ])('keeps %s distinguishable by label and semantic ink', (filename, label, tone) => {
    const meta = getFileTypeMeta({ filename })
    expect(meta).toMatchObject({
      label,
      color: `icon-ink-${tone}`,
      bg: `icon-surface-${tone}`,
      border: `icon-border-${tone}`,
    })
    const markup = renderToStaticMarkup(<FileTypeBadge filename={filename} />)
    expect(markup).toContain('data-icon-appearance="color"')
    expect(markup).toContain(`data-icon-tone="${tone}"`)
  })
})
