// @vitest-environment jsdom

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  CategoryFolderIcon,
  resolveCategoryFolderVariant,
  type CategoryFolderVariant,
} from './category-folder-icon'

describe('CategoryFolderIcon', () => {
  it('maps enterprise category names to distinct VS Code-style folder variants', () => {
    const cases: ReadonlyArray<[string, CategoryFolderVariant]> = [
      ['工业控制', 'industrial'],
      ['运维规范', 'operations'],
      ['安全合规', 'security'],
      ['产品文档', 'docs'],
      ['技术研发', 'engineering'],
      ['评测分析', 'analytics'],
      ['知识图谱', 'graph'],
      ['其他归档', 'default'],
    ]

    const renderedSvgs: string[] = []
    for (const [name, expected] of cases) {
      expect(resolveCategoryFolderVariant(name)).toBe(expected)
      const markup = renderToStaticMarkup(<CategoryFolderIcon name={name} />)
      expect(markup).toContain(`data-category-folder-variant="${expected}"`)
      renderedSvgs.push(markup)
    }

    expect(new Set(renderedSvgs).size).toBe(cases.length)
  })
})
