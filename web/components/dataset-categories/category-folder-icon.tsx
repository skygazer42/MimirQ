import { cn } from '@/lib/utils'

export type CategoryFolderVariant =
  | 'industrial'
  | 'operations'
  | 'security'
  | 'docs'
  | 'engineering'
  | 'analytics'
  | 'graph'
  | 'default'

const FOLDER_BODY_PATH =
  'M2.5 6.2A2 2 0 0 1 4.5 4.2h4.6l2 2h8.4a2 2 0 0 1 2 2v3.3a5.8 5.8 0 0 0-9.6 6.2c.2.6.5 1.2.9 1.7H4.5a2 2 0 0 1-2-2V6.2Z'

export function resolveCategoryFolderVariant(name: string): CategoryFolderVariant {
  const normalized = name.trim().toLowerCase()
  if (/(工业|控制|制造|设备|产线|plc|scada|iot|硬件|工艺|机械|电力|能源|传感|车间|工厂)/i.test(normalized)) {
    return 'industrial'
  }
  if (/(运维|sop|部署|监控|日志|故障|应急|巡检|发布|变更|脚本|ops|sre|维护)/i.test(normalized)) {
    return 'operations'
  }
  if (/(安全|合规|治理|质检|制度|法律|法务|合同|政策|监管|审核|风控|保密|标准|隐私|权限|审计)/i.test(normalized)) {
    return 'security'
  }
  if (/(图谱|本体|实体|关系|graph|\bkg\b|ontology)/i.test(normalized)) {
    return 'graph'
  }
  if (/(研发|技术|接口|\bapi\b|架构|代码|工程|开发|前端|后端|算法|数据库|sdk|模型|解析)/i.test(normalized)) {
    return 'engineering'
  }
  if (/(评测|测试|分析|指标|报表|统计|画像|数据|资产|采集|golden|eval|benchmark|质量)/i.test(normalized)) {
    return 'analytics'
  }
  if (/(产品|文档|手册|知识|问答|客服|培训|\bfaq\b|工单|运营|市场|售后|指南|教程|说明|资料)/i.test(normalized)) {
    return 'docs'
  }
  return 'default'
}

function renderVariantBadge(variant: CategoryFolderVariant) {
  switch (variant) {
    case 'industrial':
      return (
        <>
          <circle cx="17.5" cy="16.5" r="4.6" fill="#C85A32" />
          <circle cx="17.5" cy="16.5" r="1.4" fill="#FFFFFF" />
          <path
            d="M17.5 13.1v1.2m0 4.4v1.2m-3.4-3.4h1.2m4.4 0h1.2m-5.8-2.4.85.85m3.1 3.1.85.85m0-4.8-.85.85m-3.1 3.1-.85.85"
            stroke="#FFFFFF"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </>
      )
    case 'operations':
      return (
        <>
          <rect x="12.8" y="12" width="9.4" height="8.6" rx="2.2" fill="#2563EB" />
          <path
            d="m15 15 1.6 1.4L15 17.8m2.8 0h2.2"
            stroke="#FFFFFF"
            strokeWidth="1.35"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )
    case 'security':
      return (
        <>
          <path
            d="M17.5 11.4 21.8 13v3.1c0 2.5-1.7 4.4-4.3 5.2-2.6-.8-4.3-2.7-4.3-5.2V13l4.3-1.6Z"
            fill="#1F8A5B"
          />
          <path
            d="m15.7 16.3 1.2 1.2 2.5-2.6"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )
    case 'docs':
      return (
        <>
          <rect x="13.2" y="11.8" width="8.6" height="9.2" rx="1.8" fill="#D97706" />
          <path d="M15.3 14.8h4.4m-4.4 2.6h3" stroke="#FFFFFF" strokeWidth="1.35" strokeLinecap="round" />
        </>
      )
    case 'engineering':
      return (
        <>
          <rect x="12.6" y="12" width="9.6" height="8.6" rx="2" fill="#4F46E5" />
          <path
            d="m15.5 14.8-1.4 1.5 1.4 1.5m3.8-3 1.4 1.5-1.4 1.5"
            stroke="#FFFFFF"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )
    case 'analytics':
      return (
        <>
          <rect x="13" y="11.8" width="9" height="9" rx="2" fill="#0D9488" />
          <path
            d="M15.4 18.4v-2.4m2.1 2.4v-4.2m2.1 4.2v-3.2"
            stroke="#FFFFFF"
            strokeWidth="1.45"
            strokeLinecap="round"
          />
        </>
      )
    case 'graph':
      return (
        <>
          <circle cx="17.5" cy="16.4" r="4.6" fill="#7C3AED" />
          <circle cx="15.7" cy="15.3" r="1.1" fill="#FFFFFF" />
          <circle cx="19.3" cy="15.3" r="1.1" fill="#FFFFFF" />
          <circle cx="17.5" cy="18.3" r="1.1" fill="#FFFFFF" />
          <path d="m16.2 15.8 1.3 2.2 1.3-2.2" stroke="#FFFFFF" strokeWidth="0.9" />
        </>
      )
    case 'default':
    default:
      return (
        <>
          <rect x="13" y="12.2" width="9" height="8.4" rx="2" fill="#64748B" />
          <path d="M15.2 14.7h4.6m-3.6 2.6h2.6" stroke="#FFFFFF" strokeWidth="1.35" strokeLinecap="round" />
        </>
      )
  }
}

type CategoryFolderIconProps = {
  name: string
  className?: string
  variant?: CategoryFolderVariant
}

export function CategoryFolderIcon({ name, className = 'size-4', variant }: Readonly<CategoryFolderIconProps>) {
  const resolvedVariant = variant ?? resolveCategoryFolderVariant(name)

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      data-category-folder-variant={resolvedVariant}
      className={cn('shrink-0 text-foreground/75', className)}
    >
      <path d={FOLDER_BODY_PATH} fill="currentColor" />
      {renderVariantBadge(resolvedVariant)}
    </svg>
  )
}
