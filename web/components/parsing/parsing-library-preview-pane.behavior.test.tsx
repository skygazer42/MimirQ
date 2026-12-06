// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ParsedFileData } from '@/store/use-parsed-files-store'
import { ParsingLibraryPreviewPane } from './parsing-library-preview-pane'

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))
vi.mock('@/components/markdown/markdown-renderer', () => ({ MarkdownRenderer: () => <div>Parsed body</div> }))
vi.mock('./parsing-right-panel', () => ({ ParsingRightPanel: () => null }))
vi.mock('./parsing-quality-notice', () => ({ ParsingQualityNotice: () => null }))
let root: ReturnType<typeof createRoot> | undefined
beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  if (root) act(() => root!.unmount())
  root = undefined
  document.body.replaceChildren()
})

it.each(['missing', 'available', 'unknown'] as const)(
  'distinguishes saved parsed text from an unrestored source: %s',
  (sourceStatus) => {
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    const file = {
      id: 'doc',
      filename: 'manual.md',
      fileType: 'md',
      status: 'parsed',
      source: 'knowledge_base',
      markdownContent: 'Saved text',
    } as ParsedFileData
    act(() =>
      root!.render(
        <ParsingLibraryPreviewPane
          file={file}
          activeMarkdown="Saved text"
          hasContent
          isContentLoading={false}
          contentFeedback={null}
          sourceFeedback={null}
          sourceStatus={sourceStatus}
          isSourceChecking={false}
          qualityGate={undefined}
          pdfQuality={undefined}
          defaultParserBackend="auto"
          parserPicker={null}
          onReprocessKnowledgeFile={vi.fn()}
          onRestoreSource={vi.fn()}
          onRequestRebind={vi.fn()}
        />,
      ),
    )
    expect(container.textContent).toContain('已有解析正文，恢复原文件后可并排核对')
    expect(container.querySelector('button[aria-label="已有解析正文，恢复原文件后可并排核对。"]')).not.toBeNull()
    expect(container.textContent).not.toContain('等待解析结果')
    expect(Array.from(container.querySelectorAll('h2'), (heading) => heading.textContent)).toContain('Markdown')
  },
)
