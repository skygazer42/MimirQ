import type { AuditLogFilters, AuditLogItem } from '@/types/audit'
import type { AuditPurgeParameters } from '@/lib/api/audit'
import { dateTimeSchema } from '@/lib/response-schema'

export { formatApiBlobError as formatAuditError } from '@/lib/api-errors'

export const FILTER_KEYS = [
  'actor_id',
  'action',
  'resource_type',
  'resource_id',
  'request_id',
  'since',
  'until',
] as const
type FilterKey = (typeof FILTER_KEYS)[number]
export type AuditFilters = Required<AuditLogFilters>
export type AuditScope = { filters: AuditFilters; page: number; limit: number }

export const FILTER_LABELS: Record<FilterKey, string> = {
  actor_id: '操作者 ID',
  action: '动作代码',
  resource_type: '资源类型',
  resource_id: '资源 ID',
  request_id: '请求 ID',
  since: '开始时间',
  until: '结束时间',
}
export const FILTER_MAX_LENGTH = {
  actor_id: 255,
  action: 128,
  resource_type: 64,
  resource_id: 255,
  request_id: 128,
} as const
export const PAGE_SIZES = [20, 50, 100] as const
const DEFAULT_PAGE_SIZE = PAGE_SIZES[0]
export const QUICK_ACTIONS = [
  { label: '访问审查', value: 'compliance.access_review.daily' },
  { label: '索引审计', value: 'observability.index_audit.daily' },
  { label: '证据策略', value: 'evidence.drift_audit.daily' },
  { label: '访问回溯', value: 'compliance.access_graph.export' },
] as const

export function createAuditFilterDraft(): AuditFilters {
  return { actor_id: '', action: '', resource_type: '', resource_id: '', request_id: '', since: '', until: '' }
}

export function getAuditQueryFilters(filters: AuditLogFilters): AuditLogFilters {
  const applied: AuditLogFilters = {}
  for (const key of FILTER_KEYS) {
    const text = filters[key]?.trim()
    if (text === undefined || text === '') continue
    if (
      (key === 'since' || key === 'until') &&
      dateTimeSchema.safeParse(text).success &&
      !/(Z|[+-]\d{2}:\d{2})$/.test(text)
    ) {
      applied[key] = new Date(text).toISOString()
    } else applied[key] = text
  }
  return applied
}

export function getAuditFilterError(filters: AuditLogFilters): string | undefined {
  for (const key of FILTER_KEYS) {
    if (key === 'since' || key === 'until') continue
    const value = filters[key]
    if (value !== undefined && value.trim().length > FILTER_MAX_LENGTH[key]) {
      return `${FILTER_LABELS[key]}不能超过 ${FILTER_MAX_LENGTH[key]} 个字符`
    }
  }
  const since = filters.since?.trim()
  const until = filters.until?.trim()
  for (const [label, value] of [
    ['开始时间', since],
    ['结束时间', until],
  ]) {
    if (value !== undefined && value.length > 0 && !dateTimeSchema.safeParse(value).success) return `${label}格式无效`
  }
  if (
    since !== undefined &&
    since.length > 0 &&
    until !== undefined &&
    until.length > 0 &&
    new Date(since) > new Date(until)
  ) {
    return '开始时间不能晚于结束时间'
  }
}

export function parseAuditLocation(search: string): AuditScope {
  const params = new URLSearchParams(search)
  const pageValue = params.get('page')
  const sizeValue = params.get('page_size')
  const page = pageValue === null ? 1 : Number(pageValue)
  const size = sizeValue === null ? DEFAULT_PAGE_SIZE : Number(sizeValue)
  const filters = createAuditFilterDraft()
  for (const key of FILTER_KEYS) {
    const value = params.get(key)
    if (value !== null) filters[key] = value.trim()
  }
  return {
    filters,
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    limit: PAGE_SIZES.some((value) => value === size) ? size : DEFAULT_PAGE_SIZE,
  }
}

export function buildAuditLocation(href: string, scope: AuditScope): URL {
  const url = new URL(href)
  for (const key of FILTER_KEYS) {
    const value = scope.filters[key].trim()
    if (value.length > 0) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
  if (scope.page === 1) url.searchParams.delete('page')
  else url.searchParams.set('page', String(scope.page))
  if (scope.limit === DEFAULT_PAGE_SIZE) url.searchParams.delete('page_size')
  else url.searchParams.set('page_size', String(scope.limit))
  return url
}

export function formatAuditLocalDateTime(iso: string) {
  if (iso.length === 0) return iso
  if (!dateTimeSchema.safeParse(iso).success) return iso
  const date = new Date(iso)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, -1)
}

export function parseAuditLocalDateTime(local: string) {
  if (local.length === 0) return local
  if (!dateTimeSchema.safeParse(local).success) throw new Error('时间格式无效')
  return new Date(local).toISOString()
}

export function formatAuditTimestamp(value: string) {
  const date = new Date(value)
  return {
    date: date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }),
    time: date.toLocaleTimeString('zh-CN', { hour12: false }),
  }
}

export function formatAuditPeriod(filters: AuditFilters) {
  const applied = getAuditQueryFilters({ since: filters.since, until: filters.until })
  if (applied.since === undefined && applied.until === undefined) return '全部时间'
  if (getAuditFilterError(applied) !== undefined) return '时间范围无效'
  const since = applied.since === undefined ? '不限开始' : formatAuditTimestamp(applied.since).date
  const until = applied.until === undefined ? '不限结束' : formatAuditTimestamp(applied.until).date
  return `${since} — ${until}`
}

export function createAuditPurgeParameters(
  filters: AuditFilters,
  scope: 'retention' | 'filtered',
  days: string,
  maximum: string,
  dryRun: boolean,
): AuditPurgeParameters {
  const max = Number(maximum)
  if (!/^\d+$/.test(maximum) || !Number.isSafeInteger(max) || max < 1 || max > 1_000_000) {
    throw new Error('最多清理须为 1–1,000,000 的整数')
  }
  if (scope === 'retention') {
    const retention = Number(days)
    if (!/^\d+$/.test(days) || !Number.isSafeInteger(retention) || retention < 1 || retention > 3650) {
      throw new Error('保留天数须为 1–3,650 的整数')
    }
    return { purge_scope: 'retention', retention_days: retention, max_delete: max, dry_run: dryRun }
  }
  const applied = getAuditQueryFilters(filters)
  const error = getAuditFilterError(applied)
  if (error !== undefined) throw new Error(error)
  if (Object.keys(applied).length === 0) throw new Error('按当前筛选清理至少需要一个筛选条件')
  return { ...applied, purge_scope: 'filtered', max_delete: max, dry_run: dryRun }
}

const ACTION_NAMES: Readonly<Record<string, string>> = {
  'settings.update': '更新设置',
  'dataset.create': '创建数据集',
  'dataset.update': '更新数据集',
  'dataset.config.import': '导入数据集配置',
  'dataset.clone': '复制数据集',
  'dataset.purge': '清理数据集',
  'dataset.retrieval_audit.put': '更新检索审计',
  'dataset.access.groups.update': '更新数据集组权限',
  'dataset.documents.export': '导出数据集文档',
  'dataset.export_bundle': '导出数据集资料包',
  'preview.samples.import': '导入预览资料',
  'chat.ask': '知识问答',
  'chat.stream': '流式知识问答',
  'chat.conversation.update': '更新会话',
  'chat.conversation.export': '导出会话',
  'external_conversation.ingest': '导入外部会话',
  'document.access.update': '更新文档权限',
  'document.lifecycle_metadata.patch': '更新文档生命周期',
  'document.pipeline.patch': '更新文档处理配置',
  'document.metadata.user.patch': '更新文档元数据',
  'document.delete': '删除文档',
  'document.disable': '停用文档',
  'document.enable': '启用文档',
  'document.archive': '归档文档',
  'document.unarchive': '取消归档文档',
  'document.retry.skipped': '跳过文档重试',
  'document.qa.generate': '生成文档问答',
  'document.version.activate': '启用文档版本',
  'document.version.delete': '删除文档版本',
  'document.chunk.create': '创建文档切片',
  'document.chunk.update': '更新文档切片',
  'document.chunk.delete': '删除文档切片',
  'document.chunk.enable': '启用文档切片',
  'document.chunk.disable': '停用文档切片',
  'document.chunk.reembed': '重新嵌入文档切片',
  'group.create': '创建组',
  'group.update': '更新组',
  'group.delete': '删除组',
  'group.members.add': '添加组成员',
  'group.members.remove': '移除组成员',
  'table.query': '查询表格',
  'fls.redaction_applied': '应用字段脱敏',
  'db_catalog.sync.completed': '完成数据库目录同步',
  'db_catalog.sync.failed': '数据库目录同步失败',
  'connectors.reconcile.apply': '应用连接器核对结果',
  'connectors.reconcile.dry_run': '预览连接器核对结果',
  'connectors.stale_report.daily': '连接器过期检查',
  'index_audit.reconcile.request': '申请索引核对',
  'observability.embedding_drift.daily': '嵌入漂移检查',
  'regression.case.create_from_feedback': '从反馈创建回归用例',
  'evidence.item.create_from_feedback': '从反馈创建证据条目',
  'evidence.reference_sources.repair': '修复证据来源',
  'evidence.reference_sources.repair.enqueue': '提交证据来源修复',
  'evaluations.regression_runs.purge': '清理评测运行',
  'ingestion.run.export_json': '导出入库记录 JSON',
  'ingestion.run.export_html': '导出入库记录 HTML',
  'ingestion.run.compare': '对比入库记录',
  'ingestion.run.replay': '重放入库任务',
  'kg.entity.alias.create': '创建实体别名',
  'kg.entity.alias.delete': '删除实体别名',
  'kg.entity.merge': '合并实体',
  'kg.entity.split': '拆分实体',
  'kg.entity.merge.undo': '撤销实体合并',
  'kg.entity.split.undo': '撤销实体拆分',
  'kg.ontology.predicate.upsert': '保存关系谓词',
  'kg.ontology.predicate.update': '更新关系谓词',
  'kg.ontology.predicate.delete': '删除关系谓词',
  'kg.document.delete': '删除文档图谱',
  'kg.document.extract': '抽取文档图谱',
  'kg.document.extract.enqueue': '提交图谱抽取',
  'privacy.rtbf.cascade': '删除主体关联数据',
  'rbac.member.remove': '移除租户成员',
  'audit.logs.purge': '清理审计日志',
  'audit.logs.delete': '删除审计日志',
  'audit.logs.bulk_delete': '批量删除审计日志',
  'audit.logs.retention': '审计保留清理',
  'compliance.access_graph.export': '访问回溯导出',
  'compliance.access_graph.summary': '访问回溯统计',
  'compliance.access_review.daily': '访问审查',
  'observability.index_audit.daily': '索引审计',
  'evidence.drift_audit.daily': '证据策略检查',
  'dataset.retention.sweep': '数据集保留清理',
  'document.version.retention_delete': '清理文档版本',
  'evaluations.regression_runs.retention': '评测运行保留清理',
  'knowledge.assets.retention': '知识资产保留清理',
}
const RESOURCE_NAMES: Readonly<Record<string, string>> = {
  workspace: '工作空间',
  conversation: '会话',
  tenant_group: '组',
  connector_config: '连接器配置',
  connector_run: '连接器运行',
  dataset_table: '数据集表格',
  db_catalog_table: '数据库目录表',
  ingestion_run: '入库记录',
  regression_case: '回归用例',
  ragas_regression_runs: '评测运行',
  documents: '文档',
  evidence_item: '证据条目',
  evidence_suite: '证据集',
  index_audit_report: '索引审计报告',
  embedding_drift_report: '嵌入漂移报告',
  evidence_drift_report: '证据漂移报告',
  access_review_summary: '访问审查摘要',
  kg_entity: '图谱实体',
  kg_predicate_ontology: '关系谓词',
  kg_entity_resolution_action: '实体合并与拆分记录',
  subject: '数据主体',
  dataset: '数据集',
  document: '文档',
  document_version: '文档版本',
  audit_logs: '审计日志',
  tenant: '租户',
  tenant_member: '租户成员',
  settings: '系统设置',
  knowledge_asset: '知识资产',
  regression_run: '评测运行',
  stale_report: '过期报告',
  dataset_member_permission: '数据集成员权限',
  dataset_group_permission: '数据集组权限',
  document_member_permission: '文档成员权限',
  document_group_permission: '文档组权限',
}
const SETTING_NAMES: Readonly<Record<string, string>> = {
  CHUNK_SIZE: '分块大小',
  CHUNK_OVERLAP: '分块重叠',
  CHUNK_MIN_CHARS: '最小分块长度',
  RETRIEVAL_TOP_K: '召回 Top K',
  SIMILARITY_THRESHOLD: '相似度阈值',
  DEFAULT_PARSER_BACKEND: '默认解析器',
  DEFAULT_CHUNK_STRATEGY: '默认切分策略',
  BM25_INDEX_ENABLED: 'BM25 检索',
  ENABLE_RERANKER: '重排开关',
  RERANKER_PROVIDER: '重排服务',
  RERANKER_TOP_N: '重排数量',
  SHOW_IMAGE_IN_ANSWER: '回答附图',
  IMAGE_APPEND_MAX: '最多附图',
  KG_ENABLED: '知识图谱',
  DEEPDOC_ENABLED: 'DeepDoc',
  DOCLING_ENABLED: 'Docling',
  ETL4LLM_ENABLED: 'ETL4LLM',
  MARKER_ENABLED: 'Marker',
  PADDLE_VL_ENABLED: 'PaddleOCR-VL',
  TEXTIN_ENABLED: 'TextIn',
  MARKITDOWN_ENABLED: 'MarkItDown',
  LLAMA_INDEX_ENABLED: 'LlamaIndex',
  MINERU_ENABLED: 'MinerU',
  MAGIC_PDF_ENABLED: 'MagicPDF',
  NAVIGATION_USER_VISIBLE_MODULES: '导航可见模块',
  DIFY_EXTERNAL_KNOWLEDGE_ENABLED: 'Dify 外部知识库开关',
  DIFY_EXTERNAL_KNOWLEDGE_API_KEYS: 'Dify API 密钥',
  DIFY_EXTERNAL_KNOWLEDGE_TENANT_ID: 'Dify 租户',
  DIFY_EXTERNAL_KNOWLEDGE_ACCOUNT_ID: 'Dify 账号',
  DIFY_EXTERNAL_KNOWLEDGE_MAP_JSON: 'Dify 知识库映射',
  DIFY_EXTERNAL_KNOWLEDGE_TOP_K_MAX: 'Dify 最大召回数量',
}
const PERMISSION_NAMES: Readonly<Record<string, string>> = {
  only_me: '仅自己',
  all_team_members: '全员可见',
  partial_members: '指定成员',
  private: '私有',
}

export function getAuditActionLabel(action: string) {
  if (action.length === 0) return '""'
  return Object.hasOwn(ACTION_NAMES, action) ? ACTION_NAMES[action] : action
}

export function getAuditResourceTypeLabel(type: string | null) {
  if (type === null) return '未绑定资源'
  if (type.length === 0) return '""'
  return Object.hasOwn(RESOURCE_NAMES, type) ? RESOURCE_NAMES[type] : type
}

export function getAuditResourceLabel(row: Pick<AuditLogItem, 'resource_type' | 'resource_id' | 'details'>) {
  const type = getAuditResourceTypeLabel(row.resource_type)
  const name = typeof row.details.name === 'string' ? row.details.name : type
  const detail =
    row.resource_id === null || row.resource_id === '00000000-0000-0000-0000-000000000000'
      ? ''
      : abbreviateAuditIdentifier(row.resource_id)
  return {
    name: name.length === 0 ? '""' : name,
    detail,
  }
}

export function getAuditDetailsSummary(row: AuditLogItem): string | null {
  const { action, details } = row
  if (action === 'settings.update' && Array.isArray(details.updated_keys)) {
    const keys = details.updated_keys.filter((key): key is string => typeof key === 'string' && key.length > 0)
    if (keys.length === 0) return null
    if (keys.length > 1 && keys.every((key) => key.startsWith('DIFY_EXTERNAL_KNOWLEDGE_'))) {
      return `更新 ${keys.length} 项：Dify 外部知识库集成配置`
    }
    const labels = [
      ...new Set(
        keys.map((key) =>
          Object.hasOwn(SETTING_NAMES, key)
            ? SETTING_NAMES[key]
            : key.startsWith('DIFY_EXTERNAL_KNOWLEDGE_')
              ? 'Dify 外部知识库集成配置'
              : key,
        ),
      ),
    ]
    if (keys.length === 1) return `更新：${labels[0]}`
    return `更新 ${keys.length} 项：${labels.slice(0, 3).join('、')}${keys.length > 3 ? ' 等' : ''}`
  }
  if (action === 'dataset.access.groups.update') {
    if (details.cleared === true && (details.group_count === 0 || details.group_count === undefined)) {
      return '已清空授权分组'
    }
    return typeof details.group_count === 'number' ? `授权分组调整为 ${details.group_count} 个` : null
  }
  if (action === 'preview.samples.import') {
    const metrics = (
      [
        ['datasets', '个数据集'],
        ['documents', '份文档'],
        ['chunks', '个分块'],
      ] as const
    ).flatMap(([key, unit]) => (typeof details[key] === 'number' ? [`${details[key]} ${unit}`] : []))
    if (metrics.length > 0) return `导入 ${metrics.join(' · ')}`
    return typeof details.source === 'string' && details.source.trim().length > 0 ? details.source.trim() : null
  }
  const permission =
    (action === 'dataset.create' || action === 'dataset.update') &&
    typeof details.permission === 'string' &&
    Object.hasOwn(PERMISSION_NAMES, details.permission)
      ? PERMISSION_NAMES[details.permission]
      : null
  const summary = permission === null ? [] : [`权限：${permission}`]
  for (const [key, value] of Object.entries(details)) {
    if (
      key === 'name' ||
      key === 'changed' ||
      /secret|token|password|key/i.test(key) ||
      (key === 'permission' && permission !== null)
    )
      continue
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') continue
    const text = String(value).trim()
    if (text.length === 0 || text.length > 40) continue
    summary.push(`${key}: ${text}`)
    if (summary.length === 2) break
  }
  return summary.length > 0 ? summary.join(' · ') : null
}

export function getAuditActionTone(action: string) {
  if (/delete|purge|remove|destroy|revoke|retention|disable/.test(action)) return 'delete'
  if (/rbac|permission|role|security|access_review/.test(action)) return 'permission'
  if (/quarantine|block|deny|fail|drift|stale|violation/.test(action)) return 'warning'
  if (/create|add|import|upload|restore|approve|publish/.test(action)) return 'create'
  if (/export|download|snapshot|backup|login|logout|auth/.test(action)) return 'export'
  if (/audit|review/.test(action)) return 'audit'
  if (/update|set|change/.test(action)) return 'update'
  return 'neutral'
}

export function abbreviateAuditIdentifier(value: string | null) {
  if (value === null) return '—'
  if (value.length === 0) return '""'
  return value.length > 23 ? `${value.slice(0, 6)}…${value.slice(-4)}` : value
}

export function formatAuditJson(value: unknown): string {
  const text = JSON.stringify(value, null, 2)
  if (text === undefined) throw new TypeError('审计数据未提供，无法序列化 JSON')
  return text
}
