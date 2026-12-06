import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'
import type { AuditLogItem } from '@/types/audit'
import {
  createAuditFilterDraft,
  createAuditPurgeParameters,
  formatAuditError,
  getAuditActionLabel,
  getAuditActionTone,
  getAuditDetailsSummary,
  getAuditFilterError,
  getAuditQueryFilters,
  getAuditResourceLabel,
  getAuditResourceTypeLabel,
  parseAuditLocation,
} from './audit-model'

describe('audit filters and operation scopes', () => {
  it('keeps exact identifier filters and restores supported page sizes', () => {
    const scope = parseAuditLocation('?actor_id=acct-a&request_id=req%2Fa%2Bb&page=3&page_size=50&unrelated=x')
    expect(scope).toMatchObject({ page: 3, limit: 50, filters: { actor_id: 'acct-a', request_id: 'req/a+b' } })
    expect(parseAuditLocation('?page=Infinity&page_size=999')).toMatchObject({ page: 1, limit: 20 })
    expect(getAuditQueryFilters({ ...createAuditFilterDraft(), actor_id: '  acct-a  ', request_id: '  ' })).toEqual({
      actor_id: 'acct-a',
    })
  })

  it('rejects a reversed or invalid time range before it becomes an API or purge scope', () => {
    expect(
      getAuditFilterError({
        ...createAuditFilterDraft(),
        since: '2026-10-25T12:00:00Z',
        until: '2026-10-24T12:00:00Z',
      }),
    ).toContain('开始时间')
    expect(getAuditFilterError({ ...createAuditFilterDraft(), since: 'not-a-date' })).toContain('时间')
    expect(getAuditFilterError({ ...createAuditFilterDraft(), request_id: 'r'.repeat(129) })).toContain('请求 ID')
  })

  it('does not silently apply list filters to retention cleanup', () => {
    const params = createAuditPurgeParameters(
      { ...createAuditFilterDraft(), actor_id: 'acct-a', action: 'dataset.update' },
      'retention',
      '90',
      '1000',
      true,
    )
    expect(params).toEqual({ purge_scope: 'retention', retention_days: 90, max_delete: 1000, dry_run: true })
    expect(params).not.toHaveProperty('actor_id')
  })

  it('requires a real exact filter for filtered cleanup and snapshots it', () => {
    expect(() => createAuditPurgeParameters(createAuditFilterDraft(), 'filtered', '90', '1000', true)).toThrow('筛选')
    const filters = { ...createAuditFilterDraft(), request_id: ' req-001 ' }
    const params = createAuditPurgeParameters(filters, 'filtered', '90', '1000', false)
    filters.request_id = 'req-changed'
    expect(params).toMatchObject({ purge_scope: 'filtered', request_id: 'req-001', dry_run: false })
  })

  it('validates cleanup integers using the existing API bounds', () => {
    for (const days of ['', '0', '1.5', '3651'])
      expect(() => createAuditPurgeParameters(createAuditFilterDraft(), 'retention', days, '1000', true)).toThrow(
        '保留天数',
      )
    for (const max of ['', '0', '1000001', '2.5'])
      expect(() => createAuditPurgeParameters(createAuditFilterDraft(), 'retention', '90', max, true)).toThrow(
        '最多清理',
      )
  })

  it('labels actions and resources without inventing actor names or success verdicts', () => {
    expect(getAuditActionLabel('settings.update')).toBe('更新设置')
    expect(getAuditActionLabel('dataset.access.groups.update')).toBe('更新数据集组权限')
    expect(getAuditActionLabel('preview.samples.import')).toBe('导入预览资料')
    expect(getAuditResourceTypeLabel('workspace')).toBe('工作空间')
    expect(getAuditActionLabel('custom.unmapped')).toBe('custom.unmapped')
    expect(getAuditActionTone('dataset.create')).toBe('create')
    expect(getAuditActionTone('audit.logs.purge')).toBe('delete')
    expect(
      getAuditResourceLabel({ resource_type: 'dataset', resource_id: 'ds-a', details: { name: '资料库' } }),
    ).toEqual({
      name: '资料库',
      detail: 'ds-a',
    })
    expect(getAuditResourceLabel({ resource_type: null, resource_id: null, details: {} }).name).toBe('未绑定资源')
  })

  it('reads JSON errors returned as blobs instead of reporting a successful export', async () => {
    const config = { headers: new AxiosHeaders() }
    const error = new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config, undefined, {
      status: 403,
      statusText: 'Forbidden',
      headers: new AxiosHeaders(),
      config,
      data: new Blob([JSON.stringify({ detail: '当前账号不能导出' })], { type: 'application/json' }),
    })
    expect(await formatAuditError(error, '导出失败')).toContain('当前账号不能导出')
  })

  it('keeps resource identifiers concise and omits placeholder UUIDs from the ledger', () => {
    expect(
      getAuditResourceLabel({
        resource_type: 'settings',
        resource_id: '00000000-0000-0000-0000-000000000000',
        details: {},
      }),
    ).toEqual({ name: '系统设置', detail: '' })
    expect(
      getAuditResourceLabel({
        resource_type: 'dataset',
        resource_id: '173475e7-4321-4321-4321-123456789abc',
        details: { name: '机场运行' },
      }),
    ).toEqual({ name: '机场运行', detail: '173475…9abc' })
    expect(getAuditResourceLabel({ resource_type: 'settings', resource_id: 'env', details: {} })).toEqual({
      name: '系统设置',
      detail: 'env',
    })
  })

  it.each([
    ['rbac.member.remove', 'delete'],
    ['tenant.member.disable', 'delete'],
    ['rbac.role.update', 'permission'],
    ['security.policy.update', 'permission'],
    ['auth.login', 'export'],
    ['document.update', 'update'],
    ['document.read', 'neutral'],
  ])('uses the event meaning to color %s', (action, tone) => {
    expect(getAuditActionTone(action)).toBe(tone)
  })
})

function detailsRow(action: string, details: AuditLogItem['details']): AuditLogItem {
  return {
    id: 'audit-summary',
    tenant_id: 'tenant-a',
    actor_id: null,
    action,
    resource_type: null,
    resource_id: null,
    request_id: null,
    ip: null,
    user_agent: null,
    details,
    created_at: '2026-12-03T00:00:00Z',
  }
}

describe('audit change summaries', () => {
  it.each([
    [['CHUNK_SIZE'], '更新：分块大小'],
    [['CHUNK_OVERLAP', 'CHUNK_MIN_CHARS'], '更新 2 项：分块重叠、最小分块长度'],
    [['RETRIEVAL_TOP_K', 'SIMILARITY_THRESHOLD', 'BM25_INDEX_ENABLED'], '更新 3 项：召回 Top K、相似度阈值、BM25 检索'],
    [
      ['DEFAULT_PARSER_BACKEND', 'DEFAULT_CHUNK_STRATEGY', 'ENABLE_RERANKER', 'RERANKER_PROVIDER'],
      '更新 4 项：默认解析器、默认切分策略、重排开关 等',
    ],
    [['RERANKER_PROVIDER', 'RERANKER_TOP_N', 'SHOW_IMAGE_IN_ANSWER'], '更新 3 项：重排服务、重排数量、回答附图'],
    [['IMAGE_APPEND_MAX', 'KG_ENABLED', 'DEEPDOC_ENABLED'], '更新 3 项：最多附图、知识图谱、DeepDoc'],
    [['DOCLING_ENABLED', 'ETL4LLM_ENABLED', 'MARKER_ENABLED'], '更新 3 项：Docling、ETL4LLM、Marker'],
    [['PADDLE_VL_ENABLED', 'TEXTIN_ENABLED', 'MARKITDOWN_ENABLED'], '更新 3 项：PaddleOCR-VL、TextIn、MarkItDown'],
    [['LLAMA_INDEX_ENABLED', 'MINERU_ENABLED', 'MAGIC_PDF_ENABLED'], '更新 3 项：LlamaIndex、MinerU、MagicPDF'],
    [['NAVIGATION_USER_VISIBLE_MODULES'], '更新：导航可见模块'],
    [['CUSTOM_SETTING'], '更新：CUSTOM_SETTING'],
    [['toString'], '更新：toString'],
  ])('translates setting names and keeps a concise preview of %j', (keys, expected) => {
    expect(getAuditDetailsSummary(detailsRow('settings.update', { updated_keys: keys }))).toBe(expected)
  })

  it.each([
    ['DIFY_EXTERNAL_KNOWLEDGE_ENABLED', 'Dify 外部知识库开关'],
    ['DIFY_EXTERNAL_KNOWLEDGE_API_KEYS', 'Dify API 密钥'],
    ['DIFY_EXTERNAL_KNOWLEDGE_TENANT_ID', 'Dify 租户'],
    ['DIFY_EXTERNAL_KNOWLEDGE_ACCOUNT_ID', 'Dify 账号'],
    ['DIFY_EXTERNAL_KNOWLEDGE_MAP_JSON', 'Dify 知识库映射'],
    ['DIFY_EXTERNAL_KNOWLEDGE_TOP_K_MAX', 'Dify 最大召回数量'],
  ])('labels a single Dify configuration field %s without exposing its value', (key, label) => {
    expect(getAuditDetailsSummary(detailsRow('settings.update', { updated_keys: [key] }))).toBe(`更新：${label}`)
  })

  it('collapses Dify-only batches and keeps translated labels distinct in mixed batches', () => {
    expect(
      getAuditDetailsSummary(
        detailsRow('settings.update', {
          updated_keys: [
            'DIFY_EXTERNAL_KNOWLEDGE_ENABLED',
            'DIFY_EXTERNAL_KNOWLEDGE_API_KEYS',
            'DIFY_EXTERNAL_KNOWLEDGE_MAP_JSON',
          ],
        }),
      ),
    ).toBe('更新 3 项：Dify 外部知识库集成配置')
    expect(
      getAuditDetailsSummary(
        detailsRow('settings.update', {
          updated_keys: [
            'CHUNK_SIZE',
            'DIFY_EXTERNAL_KNOWLEDGE_CUSTOM_A',
            'DIFY_EXTERNAL_KNOWLEDGE_CUSTOM_B',
            'KG_ENABLED',
          ],
        }),
      ),
    ).toBe('更新 4 项：分块大小、Dify 外部知识库集成配置、知识图谱 等')
  })

  it.each([{ updated_keys: [] }, { updated_keys: [null, 42, false, ''] }, { updated_keys: 'CHUNK_SIZE' }])(
    'omits empty or unusable setting lists: %j',
    (details) => {
      expect(getAuditDetailsSummary(detailsRow('settings.update', details))).toBeNull()
    },
  )

  it.each(['dataset.create', 'dataset.update'])(
    'summarizes permissions for %s without repeating the resource name',
    (action) => {
      for (const [permission, label] of Object.entries({
        only_me: '仅自己',
        all_team_members: '全员可见',
        partial_members: '指定成员',
        private: '私有',
      })) {
        expect(getAuditDetailsSummary(detailsRow(action, { name: '机场运行', changed: true, permission }))).toBe(
          `权限：${label}`,
        )
      }
      expect(getAuditDetailsSummary(detailsRow(action, { name: '机场运行', changed: false }))).toBeNull()
      expect(
        getAuditDetailsSummary(
          detailsRow(action, { documents: 12, permission: 'only_me', name: '机场运行', changed: true }),
        ),
      ).toBe('权限：仅自己 · documents: 12')
      expect(getAuditDetailsSummary(detailsRow(action, { permission: 'custom' }))).toBe('permission: custom')
    },
  )

  it.each([
    [{ cleared: true, group_count: 0, requested_count: 0 }, '已清空授权分组'],
    [{ cleared: true }, '已清空授权分组'],
    [{ group_count: 3, requested_count: 4 }, '授权分组调整为 3 个'],
    [{ cleared: true, group_count: 2 }, '授权分组调整为 2 个'],
    [{ group_count: 0 }, '授权分组调整为 0 个'],
    [{ group_count: null }, null],
  ])('describes access-group changes from %j', (details, expected) => {
    expect(getAuditDetailsSummary(detailsRow('dataset.access.groups.update', details))).toBe(expected)
  })

  it.each([
    [
      { datasets: 4, documents: 12, chunks: 48, source: '企业预览样例', external_models_called: false },
      '导入 4 个数据集 · 12 份文档 · 48 个分块',
    ],
    [{ documents: 0, chunks: 8 }, '导入 0 份文档 · 8 个分块'],
    [{ source: '企业预览样例' }, '企业预览样例'],
    [{ datasets: '4', source: '企业预览样例' }, '企业预览样例'],
    [{ datasets: null, source: '  ' }, null],
  ])('summarizes import metrics from %j', (details, expected) => {
    expect(getAuditDetailsSummary(detailsRow('preview.samples.import', details))).toBe(expected)
  })

  it('includes at most two safe scalars, retaining zero and false', () => {
    const details = Object.freeze({
      name: '机场运行',
      changed: true,
      api_key: 'private',
      secret: 'private',
      accessToken: 'private',
      password: 'private',
      nested: { count: 2 },
      values: [1],
      missing: null,
      note: 'x'.repeat(41),
      blank: '  ',
      count: 0,
      enabled: false,
      source: '企业预览样例',
    })
    expect(getAuditDetailsSummary(detailsRow('custom.event', details))).toBe('count: 0 · enabled: false')
    expect(getAuditDetailsSummary(detailsRow('custom.event', { note: 'x'.repeat(40), source: '  样例  ' }))).toBe(
      `note: ${'x'.repeat(40)} · source: 样例`,
    )
  })

  it.each([
    {},
    { name: '机场运行', changed: true },
    { token: 'private', data: {}, items: [], empty: null, note: 'x'.repeat(41) },
  ])('omits details without a meaningful safe scalar: %j', (details) => {
    expect(getAuditDetailsSummary(detailsRow('custom.event', details))).toBeNull()
  })
})
