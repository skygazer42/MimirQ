// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ROOT_FOLDER_ID, useParsedFiles, type FolderNode } from '@/store/use-parsed-files-store'
import { DocumentFolderTree, type DocumentTreeFileItem } from './folder-tree'
import { buildDocumentDatasetGroups } from './document-tree-model'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))

const cleanups: Array<() => void> = []
const knowledgeFile = (
  id: string,
  datasetId: string,
  extra: Partial<DocumentTreeFileItem> = {},
): DocumentTreeFileItem => ({
  id,
  name: `${id}.md`,
  datasetId,
  datasetName: `知识库 ${datasetId}`,
  source: 'knowledge_base',
  status: 'pending',
  ...extra,
})

async function mount(
  files: DocumentTreeFileItem[],
  folders: FolderNode[] = [],
  props: Partial<React.ComponentProps<typeof DocumentFolderTree>> = {},
) {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  useParsedFiles.setState({ files: [], folders, activeFolderId: ROOT_FOLDER_ID, isLoaded: true, loadError: undefined })
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => root.render(<DocumentFolderTree fileItems={files} showFiles="expanded" {...props} />))
  cleanups.push(() => {
    act(() => root.unmount())
    container.remove()
  })
  return container
}

async function search(container: HTMLElement, value: string) {
  const input = container.querySelector<HTMLInputElement>('input[type="search"]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function click(container: HTMLElement, text: string) {
  const button = [...container.querySelectorAll('button')].find((element) => element.textContent === text)!
  await act(async () => button.click())
}

afterEach(() => {
  cleanups
    .splice(0)
    .reverse()
    .forEach((cleanup) => cleanup())
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('dataset document directory', () => {
  it('keeps dataset IDs distinct, nests real source paths, and keeps upload targets in the workspace', () => {
    const files = [
      knowledgeFile('direct', 'a', { datasetName: '同名知识库', sourcePath: '/direct.md' }),
      knowledgeFile('nested', 'a', { datasetName: '同名知识库', sourcePath: '手册\\设备/nested.md' }),
      knowledgeFile('other', 'b', { datasetName: '同名知识库' }),
      knowledgeFile('local', 'a', { source: 'parsing_workspace' }),
    ]
    const groups = buildDocumentDatasetGroups(files)
    expect(groups.map((group) => group.id)).toEqual(['dataset:a', 'dataset:b'])
    expect(groups[0].root.files.map((file) => file.id)).toEqual(['direct'])
    expect(groups[0].root.children[0].children[0].files[0].id).toBe('nested')
    expect(groups.flatMap((group) => group.files).map((file) => file.id)).not.toContain('local')
  })

  it('shows library names, counts, visible pending states and the selected file without a mixed root', async () => {
    const view = await mount([
      knowledgeFile('采购规则', 'a', { isActive: true }),
      knowledgeFile('服务目录', 'b', { status: 'parsed' }),
    ])
    expect(view.textContent).not.toContain('根目录')
    expect(view.textContent).not.toContain('解析工作区')
    expect(view.querySelectorAll('[data-document-dataset-group]')).toHaveLength(2)
    expect(view.querySelector('[data-document-tree-file-id="采购规则"]')?.getAttribute('aria-selected')).toBe('true')
    expect(view.textContent).toContain('待解析')
    expect(view.textContent).not.toContain('已解析')
    expect(view.querySelector('[aria-label="1 个待解析文档"]')).not.toBeNull()
  })

  it('expands the first two and the active library, and supports expand/collapse all', async () => {
    const view = await mount(
      Array.from({ length: 7 }, (_, index) => knowledgeFile(`doc${index}`, `${index}`, { isActive: index === 6 })),
    )
    expect(view.querySelectorAll('[data-document-tree-file-id]')).toHaveLength(3)
    await click(view, '全部展开')
    expect(view.querySelectorAll('[data-document-tree-file-id]')).toHaveLength(7)
    await click(view, '全部收起')
    expect(view.querySelectorAll('[data-document-tree-file-id]')).toHaveLength(0)
  })

  it('searches filenames and dataset names, expands matches and restores the collapsed state on clear', async () => {
    const view = await mount([knowledgeFile('采购合同', 'a'), knowledgeFile('服务手册', 'b')])
    await click(view, '全部收起')
    await search(view, '  采购  ')
    expect(view.querySelectorAll('[data-document-dataset-group]')).toHaveLength(1)
    expect(view.querySelector('[data-document-tree-file-id="采购合同"]')).not.toBeNull()
    await search(view, '知识库 b')
    expect(view.querySelector('[data-document-tree-file-id="服务手册"]')).not.toBeNull()
    await search(view, 'missing')
    expect(view.textContent).toContain('没有找到匹配')
    await search(view, '')
    expect(view.querySelectorAll('[data-document-dataset-group]')).toHaveLength(2)
    expect(view.querySelectorAll('[data-document-tree-file-id]')).toHaveLength(0)
  })

  it('opens the selected dataset even when it is beyond the initial three', async () => {
    const view = await mount(
      Array.from({ length: 7 }, (_, index) => knowledgeFile(`doc${index}`, `${index}`)),
      [],
      { selectedDatasetId: '6' },
    )
    expect(view.querySelector('[data-document-tree-file-id="doc6"]')).not.toBeNull()
  })

  it('keeps an empty workspace to one upload entry and opens it from the keyboard', async () => {
    const onRequestUpload = vi.fn()
    const view = await mount([knowledgeFile('remote', 'a')], [], { onRequestUpload })
    expect(view.textContent).not.toContain('解析工作区')
    const upload = [...view.querySelectorAll<HTMLElement>('[role="treeitem"]')].find((element) =>
      element.textContent?.startsWith('上传文件'),
    )!
    await act(async () => {
      upload.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })
    expect(onRequestUpload).toHaveBeenCalledWith(ROOT_FOLDER_ID)
  })

  it('preserves local folder selection, file keyboard selection and drag/drop destinations', async () => {
    const onFileDrop = vi.fn()
    const onSelectFile = vi.fn()
    const view = await mount(
      [
        { id: 'local', name: '草稿.txt', folderId: 'drafts', source: 'parsing_workspace' },
        knowledgeFile('remote', 'a'),
      ],
      [{ id: 'drafts', name: '草稿目录', parentId: ROOT_FOLDER_ID, createdAt: '' }],
      { onFileDrop, onSelectFile },
    )
    await search(view, '草稿.txt')
    expect(view.querySelector('[data-document-tree-file-id="local"]')).not.toBeNull()
    await search(view, '')
    await click(view, '草稿目录1')
    expect(useParsedFiles.getState().activeFolderId).toBe('drafts')
    const file = view.querySelector<HTMLElement>('[data-document-tree-file-id="local"]')!
    await act(async () => file.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(onSelectFile).toHaveBeenCalledWith('local')
    const folder = [...view.querySelectorAll('[role="treeitem"]')].find((element) =>
      element.textContent?.includes('草稿目录'),
    )!
    const event = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', {
      value: { getData: (type: string) => (type === 'text/plain' ? 'upload' : '') },
    })
    await act(async () => folder.dispatchEvent(event))
    expect(onFileDrop).toHaveBeenCalledWith('upload', 'drafts')
  })
})
