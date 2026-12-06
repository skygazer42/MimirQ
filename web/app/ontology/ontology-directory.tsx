'use client'

import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { useState } from 'react'
import {
  Box,
  Link2,
  Database,
  BarChart3,
  RuleSet,
  KnowledgeBase,
  Braces,
  Zap,
  Workflow,
  Document,
  ClipboardList,
  Search,
  ChevronDown,
  Plus,
} from '@/components/icons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { assetCategories, getAssets } from './ontology-model'
import { NewOntologyObjectDialog } from './ontology-objects'
import type { OntologyController } from './use-ontology-workspace'
import styles from './ontology.module.css'

const icons = {
  object_types: Box,
  relations: Link2,
  bindings: Database,
  metrics: BarChart3,
  rules: RuleSet,
  functions: Braces,
  actions: Zap,
  action_workflows: Workflow,
  document_metadata: ClipboardList,
  concepts: KnowledgeBase,
  document_templates: Document,
}

export function OntologyDirectory({ controller: c }: { controller: OntologyController }) {
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const createDisabled = Boolean(c.busy) || c.unappliedDefinition
  const needle = query.trim().toLocaleLowerCase()
  return (
    <aside className={styles.directory} aria-label="资产目录">
      <div className={styles.mobileDirectory}>
        <label className={styles.field}>
          资产目录
          <Select
            value={c.category}
            onValueChange={(value) => c.chooseAsset(assetCategories.find((item) => item.id === value)!.id)}
          >
            <SelectTrigger controlSize="sm" aria-label="切换资产类型">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {assetCategories.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.label} · {getAssets(c.definition, item.id).length}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        {c.category === 'object_types' && (
          <label className={styles.field}>
            当前对象
            <Select
              value={c.selected || '__empty__'}
              onValueChange={(value) => c.chooseAsset('object_types', value === '__empty__' ? '' : value)}
            >
              <SelectTrigger controlSize="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {!c.objectIds.length && <SelectItem value="__empty__">尚未定义对象</SelectItem>}
                {c.objectIds.map((id) => (
                  <SelectItem value={id} key={id}>
                    {c.definition.object_types[id].label || id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        )}
        {c.category === 'object_types' && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={styles.mobileCreate}
            aria-label="新建对象"
            title="新建对象"
            disabled={createDisabled}
            onClick={() => setCreating(true)}
          >
            <Plus aria-hidden="true" className="size-4" />
            新建对象
          </Button>
        )}
      </div>
      <div className={styles.directoryHeading}>
        <h2>资产目录</h2>
        <span>
          {assetCategories.reduce((sum, category) => sum + getAssets(c.definition, category.id).length, 0)} 项
        </span>
      </div>
      <div className={styles.directorySearch}>
        <Search aria-hidden="true" />
        <Input
          type="search"
          aria-label="搜索资产名称或标识"
          placeholder="搜索资产名称或标识"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <nav className={styles.categoryList} aria-label="本体资产类型">
        {assetCategories.map((category) => {
          const all = getAssets(c.definition, category.id)
          const filtered = all.filter((item) =>
            [item.id, item.label, item.detail ?? ''].some((value) => value.toLocaleLowerCase().includes(needle)),
          )
          const expanded = c.category === category.id || Boolean(needle)
          const Icon = icons[category.id]
          return (
            <div key={category.id} className={styles.category}>
              <div className={styles.categoryHeader}>
                <button
                  aria-label={category.label}
                  aria-expanded={expanded}
                  data-current={c.category === category.id}
                  data-asset={category.id}
                  className={styles.categoryButton}
                  onClick={() => c.chooseAsset(category.id)}
                >
                  <ChevronDown
                    aria-hidden="true"
                    className={expanded ? styles.expandedChevron : styles.collapsedChevron}
                  />
                  <span className={styles.iconTray} aria-hidden="true">
                    <Icon appearance="color" />
                  </span>
                  <span>{category.label}</span>
                  <small data-populated={all.length > 0} aria-label={all.length + ' 项'}>
                    {all.length}
                  </small>
                </button>
                {category.id === 'object_types' && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="iconSm"
                    className={styles.categoryCreate}
                    aria-label="新建对象"
                    title="新建对象"
                    disabled={createDisabled}
                    onClick={() => setCreating(true)}
                  >
                    <Plus aria-hidden="true" className="size-4" />
                  </Button>
                )}
              </div>
              {expanded && (
                <ul className={styles.assetList}>
                  {filtered.map((asset) => (
                    <li key={asset.id}>
                      <button
                        aria-current={
                          (category.id === 'object_types' ? c.selected === asset.id : c.selectedAsset === asset.id) &&
                          c.category === category.id
                            ? 'true'
                            : undefined
                        }
                        title={asset.label + ' · ' + asset.id}
                        onClick={() => c.chooseAsset(category.id, asset.id)}
                      >
                        <span>{asset.label}</span>
                        <small>{asset.detail || asset.id}</small>
                      </button>
                    </li>
                  ))}
                  {!filtered.length && <li className={styles.directoryEmpty}>{needle ? '无匹配资产' : '尚未配置'}</li>}
                </ul>
              )}
            </div>
          )
        })}
      </nav>
      <NewOntologyObjectDialog controller={c} open={creating} onOpenChange={setCreating} />
    </aside>
  )
}
