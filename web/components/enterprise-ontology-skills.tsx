'use client'

import type { EnterpriseOntologyDefinitionView as Definition } from '@/types/enterprise-ontology'
import { BarChart3, Box, Braces, ChevronDown, Database, RuleSet } from '@/components/icons'
import { InlineHelp } from '@/components/ui/inline-help'
import styles from './enterprise-ontology-published.module.css'

const aggregates = {
  count: '计数',
  count_distinct: '去重计数',
  sum: '求和',
  avg: '平均值',
  min: '最小值',
  max: '最大值',
}

export type PublishedSkillKind = 'metric' | 'function' | 'rule' | 'object' | 'edo'

export type PublishedSkillItem = {
  id: string
  kind: PublishedSkillKind
  label: string
  detail: string
  prompt: string
}

export type PublishedSkillGroup = {
  id: 'computation' | 'data'
  label: string
  empty: string
  items: PublishedSkillItem[]
}

export function getPublishedCapabilities(definition: Definition): PublishedSkillGroup[] {
  const objectLabel = (id: string) => definition.object_types[id]?.label || id
  return [
    {
      id: 'computation',
      label: '指标与计算',
      empty: '暂无可用指标或函数',
      items: [
        ...Object.entries(definition.metrics ?? {}).map(([id, metric]) => ({
          id: 'metric:' + id,
          kind: 'metric' as const,
          label: metric.label || id,
          detail: [objectLabel(metric.object_type), aggregates[metric.aggregate], metric.unit]
            .filter(Boolean)
            .join(' · '),
          prompt: `查询${objectLabel(metric.object_type)}的${metric.label || id}`,
        })),
        ...Object.entries(definition.functions ?? {}).map(([id, fn]) => {
          const metric = definition.metrics?.[fn.metric]
          const label = fn.label || id
          return {
            id: 'function:' + id,
            kind: 'function' as const,
            label,
            detail: `调用指标 ${metric?.label || fn.metric}`,
            prompt: metric ? `查询${objectLabel(metric.object_type)}的${label}` : `运行${label}`,
          }
        }),
      ],
    },
    {
      id: 'data',
      label: '规则与数据对象',
      empty: '暂无可用规则或数据对象',
      items: [
        ...Object.entries(definition.rules ?? {}).map(([id, rule]) => ({
          id: 'rule:' + id,
          kind: 'rule' as const,
          label: rule.label || id,
          detail: `${objectLabel(rule.object_type)} · ${rule.conditions.length} 个条件`,
          prompt: `有哪些${objectLabel(rule.object_type)}满足${rule.label || id}？`,
        })),
        ...Object.entries(definition.object_types).map(([id, object]) => ({
          id: 'object:' + id,
          kind: 'object' as const,
          label: object.label || id,
          detail: `${Object.keys(object.properties).length} 个属性`,
          prompt: `查询${object.label || id}的数据`,
        })),
        ...definition.bindings
          .map((binding, index) => ({ binding, index }))
          .filter(({ binding }) => Boolean(binding.edo_binding))
          .map(({ binding, index }) => {
            const edo = binding.edo_binding!
            return {
              id: 'edo:' + index,
              kind: 'edo' as const,
              label: `EDO · ${edo.table}`,
              detail: `${objectLabel(binding.object_type)} · EDO 版本 ${edo.working_revision}`,
              prompt: `查询${edo.table}中的${objectLabel(binding.object_type)}数据`,
            }
          }),
      ],
    },
  ]
}

export function getBoundAssetSummary(definition: Definition) {
  const objectLabel = (id: string) => definition.object_types[id]?.label || id
  const localBindings = definition.bindings.filter((binding) => !binding.edo_binding && Boolean(binding.asset_id))
  const uniqueAssets = [
    ...new Set(localBindings.map((binding) => `${objectLabel(binding.object_type)}：${binding.asset_id}`)),
  ]
  return { count: localBindings.length, labels: uniqueAssets }
}

function SkillIcon({ kind }: { kind: PublishedSkillKind }) {
  if (kind === 'metric') return <BarChart3 aria-hidden="true" />
  if (kind === 'function') return <Braces aria-hidden="true" />
  if (kind === 'rule') return <RuleSet aria-hidden="true" />
  if (kind === 'edo') return <Database aria-hidden="true" />
  return <Box aria-hidden="true" />
}

export function PublishedOntologySkills({
  groups,
  boundAssets,
  hasResults,
  onChoose,
}: {
  groups: PublishedSkillGroup[]
  boundAssets: { count: number; labels: string[] }
  hasResults: boolean
  onChoose: (question: string) => void
}) {
  return (
    <details className={styles.skills} open={!hasResults}>
      <summary className={styles.skillsHeading}>
        <ChevronDown aria-hidden="true" className={styles.skillChevron} />
        <span>快捷提问</span>
        {boundAssets.count > 0 && (
          <span
            className={styles.boundMeta}
            onClick={(event) => {
              event.stopPropagation()
            }}
          >
            <span>已绑定 {boundAssets.count} 个数据源</span>
            <InlineHelp label="已绑定数据源说明" align="end" className="ml-0">
              {boundAssets.labels.join('；')}
            </InlineHelp>
          </span>
        )}
      </summary>
      <div className={styles.skillGroups}>
        {groups.map((group) => (
          <section
            className={styles.skillGroup}
            data-layout={group.id === 'computation' ? 'cards' : 'chips'}
            key={group.id}
            aria-label={group.label}
          >
            <h4>
              {group.label}
              {group.items.length > 0 && <small>{group.items.length}</small>}
            </h4>
            {group.items.length ? (
              <ul className={group.id === 'computation' ? styles.skillCardGrid : styles.skillChipList}>
                {group.items.map((skill) => (
                  <li key={skill.id}>
                    <button
                      type="button"
                      data-skill-kind={skill.kind}
                      className={group.id === 'computation' ? styles.skillCard : styles.skillChip}
                      onClick={() => onChoose(skill.prompt)}
                    >
                      <span className={styles.skillTitleRow}>
                        <span className={styles.skillIcon} data-kind={skill.kind}>
                          <SkillIcon kind={skill.kind} />
                        </span>
                        <span className={styles.skillLabel}>{skill.label}</span>
                      </span>
                      <small>{skill.detail}</small>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.skillEmpty}>{group.empty}</p>
            )}
          </section>
        ))}
      </div>
    </details>
  )
}
