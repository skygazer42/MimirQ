import { describe, expect, it } from 'vitest'
import {
  buildChunkStrategyCatalog,
  getChunkStrategyLabel,
  getChunkStrategyOption,
  isRetiredChunkStrategy,
  resolveChunkStrategyContract,
} from './chunk-strategies'

const retiredStrategies = ['agentic_chunker', 'late_chunking', 'late_chunking_jina', 'raptor']

describe('chunk parameter contracts', () => {
  it.each([
    undefined,
    '',
    '   ',
    'langchain_recursive',
    'langchain_token',
    'semantic_sentence',
    'sentence_window',
    'parent_child',
    'markdown_aware',
    'code',
    'csv_rows',
    'jsonl_records',
    'diff_patch',
    'kv_config',
    'makefile',
    'dockerfile',
    'maven_pom',
    'llama_index',
    'llama_index_hierarchical',
    'qa_pairs',
    'pdf_layout',
    'transcript',
    'email_thread',
    'markdown_table',
    ' LANGCHAIN_RECURSIVE ',
  ])('treats %j as a primary overlap parameter', (value) => {
    expect(resolveChunkStrategyContract(value).overlap_role).toBe('primary')
  })

  it.each(['separator', ' SEPARATOR ', 'markdown_hierarchy', 'text_hierarchy', 'proposition', 'integrated_naive'])(
    'ignores overlap and disables auto-tune for %j',
    (value) => {
      expect(resolveChunkStrategyContract(value)).toMatchObject({ overlap_role: 'ignored', supports_auto_tune: false })
    },
  )

  it.each([
    'laws_structured',
    'outline',
    'paper',
    'book_structured',
    'markdown_header',
    'json',
    'markdown',
    'smart_code',
    'policy_manual_structured',
    ' LAWS_STRUCTURED ',
  ])('reserves overlap for oversized-section fallback in %j', (value) => {
    expect(resolveChunkStrategyContract(value)).toMatchObject({ size_role: 'threshold', overlap_role: 'fallback' })
  })

  it.each(['auto', 'manuscript'])('keeps dynamic parameter roles for %s', (value) => {
    expect(resolveChunkStrategyContract(value)).toMatchObject({ size_role: 'dynamic', overlap_role: 'dynamic' })
  })

  it('matches the token size and overlap limits', () => {
    expect(resolveChunkStrategyContract('langchain_token')).toMatchObject({
      unit: 'tokens',
      size_min: 50,
      size_max: 4000,
      overlap_max: 1000,
    })
  })

  it('uses every live capability field, including false flags and null notes', () => {
    const contract = resolveChunkStrategyContract(' JSON ', [
      {
        name: 'json',
        available: true,
        size_role: 'cap',
        overlap_role: 'dynamic',
        unit: 'tokens',
        size_min: 50,
        size_max: 2400,
        overlap_max: 70,
        supports_by_sha: false,
        supports_auto_tune: false,
        size_note: null,
        overlap_note: '服务端重叠含义',
      },
    ])

    expect(contract).toMatchObject({
      size_role: 'cap',
      overlap_role: 'dynamic',
      unit: 'tokens',
      size_min: 50,
      size_max: 2400,
      overlap_max: 70,
      supports_by_sha: false,
      supports_auto_tune: false,
      size_note: null,
      overlap_note: '服务端重叠含义',
    })
  })

  it('uses named pre-fetch fallbacks only before the capability list arrives', () => {
    expect(resolveChunkStrategyContract('json', null).overlap_role).toBe('fallback')
    expect(resolveChunkStrategyContract('json', [{ name: 'json', available: true }]).overlap_role).toBe('primary')
    expect(resolveChunkStrategyContract('separator', []).overlap_role).toBe('primary')
  })

  it.each(['markdown', 'markdown_hierarchy', 'text_hierarchy', 'proposition', 'policy_manual_structured'])(
    'keeps %s recognizable in labels and dropdowns',
    (value) => {
      const option = getChunkStrategyOption(value)
      const catalogItem = buildChunkStrategyCatalog([{ name: value, available: true }]).find(
        (item) => item.value === value,
      )

      expect(option.label).toMatch(/[\u4e00-\u9fff]/)
      expect(option.description).toMatch(/[\u4e00-\u9fff]/)
      expect(option.badge).toBeTruthy()
      expect(getChunkStrategyLabel(value)).toBe(option.label)
      expect(catalogItem?.label).toBe(option.label)
    },
  )
})

describe('retired chunk strategies', () => {
  it('uses the default for an empty selection and preserves a strategy missing from the catalog', () => {
    expect(getChunkStrategyOption().value).toBe('langchain_recursive')
    expect(getChunkStrategyOption('external_strategy').value).toBe('external_strategy')
  })

  it('excludes retired entries from cached capability choices while retaining real strategies', () => {
    const supported = ['semantic_sentence', 'proposition', 'llama_index', 'text_hierarchy', 'markdown_hierarchy']
    const catalog = buildChunkStrategyCatalog(
      [...retiredStrategies, ...supported].map((name) => ({ name, available: true })),
    )
    const choices = catalog.map((item) => item.value)
    for (const name of retiredStrategies) expect(choices).not.toContain(name)
    for (const name of supported) expect(choices).toContain(name)
  })

  it.each(retiredStrategies)('keeps saved %s visible as removed without displaying a replacement', (name) => {
    expect(isRetiredChunkStrategy(` ${name.toUpperCase()} `)).toBe(true)
    expect(getChunkStrategyLabel(name)).toBe(name)
    expect(getChunkStrategyOption(name)).toMatchObject({
      value: name,
      label: name,
      badge: '已移除',
      disabled: true,
    })
  })
})
