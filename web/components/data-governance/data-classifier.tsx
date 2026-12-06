'use client'

import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, FileText, Folder, FolderTree, Loader2, Plus, X } from '@/components/icons'
import styles from './governance-inbox.module.css'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { getTagDomainTone } from '@/lib/dataset-domain-tone'
import { pipelineApi } from '@/lib/api/pipeline'
import { reportClientWarning } from '@/lib/client-logging'
import type { AutoDocumentTag } from '@/types/processing'

type DataClassifierProps = {
  content: string
  initialCategory?: string | null
  initialTags?: string[]
  onClassify: (category: string, tags: string[]) => void
}

const EMPTY_TAGS: string[] = []

type CategoryId = 'technical' | 'product' | 'business' | 'legal' | 'hr' | 'finance' | 'other'

const PRESET_CATEGORY_CONFIGS: Array<{
  id: CategoryId
  icon: typeof FileText
  tone: 'info' | 'success' | 'primary' | 'destructive' | 'warning' | 'neutral'
}> = [
  { id: 'technical', icon: FileText, tone: 'info' },
  { id: 'product', icon: FileText, tone: 'success' },
  { id: 'business', icon: Folder, tone: 'primary' },
  { id: 'legal', icon: Folder, tone: 'destructive' },
  { id: 'hr', icon: Folder, tone: 'warning' },
  { id: 'finance', icon: Folder, tone: 'warning' },
  { id: 'other', icon: Folder, tone: 'neutral' },
]

function dedupeStrings(values: string[]): string[] {
  const unique = new Set<string>()
  for (const value of values) {
    const normalized = value.trim()
    if (normalized !== '') unique.add(normalized)
  }
  return [...unique]
}

function getTagText(tag: AutoDocumentTag): string {
  return tag.value.trim()
}

function isLongTag(tag: string): boolean {
  return tag.length > 32 || /[\r\n]/.test(tag)
}

const SENSITIVITY_LABELS: Readonly<Record<string, string>> = {
  internal: '内部',
  public: '公开',
  restricted: '受限',
  confidential: '机密',
}

function displayTag(tag: string): string {
  return Object.hasOwn(SENSITIVITY_LABELS, tag) ? SENSITIVITY_LABELS[tag] : tag
}

function selectCategoryTag(tags: AutoDocumentTag[]): AutoDocumentTag | undefined {
  const preferredTypes: AutoDocumentTag['type'][] = ['category', 'domain', 'industry', 'doc_type', 'topic']
  for (const type of preferredTypes) {
    const match = tags.find((tag) => tag.type === type && getTagText(tag) && !isLongTag(getTagText(tag)))
    if (match) return match
  }
  return undefined
}

export function DataClassifier({
  content,
  initialCategory = null,
  initialTags = EMPTY_TAGS,
  onClassify,
}: Readonly<DataClassifierProps>) {
  const t = useTranslations('DataClassifier')
  const categories = useMemo(
    () =>
      PRESET_CATEGORY_CONFIGS.map(({ id, icon, tone }) => ({
        id,
        icon,
        tone,
        label: t(`categories.${id}.label`),
      })),
    [t],
  )
  const suggestedTagLabels = t.raw('suggestedTags') as string[]
  const [selectedCategory, setSelectedCategory] = useState<string | null>(initialCategory)
  const [tags, setTags] = useState<string[]>(initialTags)
  const [newTag, setNewTag] = useState('')
  const [isAutoClassifying, setIsAutoClassifying] = useState(false)
  const [suggestedTags, setSuggestedTags] = useState<string[]>([])
  const shortTags = tags.filter((tag) => !isLongTag(tag))
  const longTags = tags.filter(isLongTag)
  const selectedTagLabels = new Set(tags.map(displayTag))
  const availableSuggestions = dedupeStrings([...suggestedTags, ...suggestedTagLabels]).filter(
    (tag) => !selectedTagLabels.has(displayTag(tag)) && !isLongTag(tag),
  )
  const activeClassificationRef = useRef<symbol | null>(null)
  const onClassifyRef = useRef(onClassify)

  useEffect(() => {
    onClassifyRef.current = onClassify
  }, [onClassify])

  useEffect(() => {
    activeClassificationRef.current = null
    setIsAutoClassifying(false)
    setSelectedCategory(initialCategory)
    setTags(initialTags)
  }, [content, initialCategory, initialTags])

  useEffect(() => {
    setSuggestedTags([])
    setNewTag('')
    return () => {
      activeClassificationRef.current = null
    }
  }, [content])

  const handleAutoClassify = useCallback(async () => {
    if (activeClassificationRef.current !== null) return
    if (content.trim() === '') {
      toast.warning(t('auto.empty'))
      return
    }

    const classification = Symbol()
    activeClassificationRef.current = classification
    setIsAutoClassifying(true)
    try {
      const response = await pipelineApi.autoAnnotations({
        text: content,
        mode: 'document_focus',
        providers: ['cpu'],
        enable_keywords: true,
        enable_entities: true,
        enable_sensitive: false,
        keyword_provider: 'simple',
        keyword_top_k: 12,
        max_annotations: 60,
      })
      if (activeClassificationRef.current !== classification) return
      const documentTags = response.document_tags
      const backendSuggestedTags = dedupeStrings(documentTags.map(getTagText))
      setSuggestedTags(backendSuggestedTags)
      if (backendSuggestedTags.length === 0) {
        toast.info(t('auto.noTags'))
        return
      }

      const categoryTag = selectCategoryTag(documentTags)
      const nextCategory = categoryTag === undefined ? selectedCategory : getTagText(categoryTag)
      const nextTags = dedupeStrings([...tags, ...backendSuggestedTags])

      setSelectedCategory(nextCategory)
      setTags(nextTags)
      onClassifyRef.current(nextCategory ?? '', nextTags)
      toast.success(t('auto.success', { count: backendSuggestedTags.length }))
    } catch (error) {
      if (activeClassificationRef.current !== classification) return
      reportClientWarning('Backend auto classification failed', error)
      toast.error(t('auto.failed'))
    } finally {
      if (activeClassificationRef.current === classification) {
        activeClassificationRef.current = null
        setIsAutoClassifying(false)
      }
    }
  }, [content, selectedCategory, t, tags])

  const handleAddTag = useCallback(
    (tag: string) => {
      if (tag && !tags.includes(tag)) {
        activeClassificationRef.current = null
        setIsAutoClassifying(false)
        const updated = [...tags, tag]
        setTags(updated)
        onClassifyRef.current(selectedCategory ?? '', updated)
      }

      setNewTag('')
    },
    [selectedCategory, tags],
  )

  const handleRemoveTag = useCallback(
    (tag: string) => {
      activeClassificationRef.current = null
      setIsAutoClassifying(false)
      const updated = tags.filter((item) => item !== tag)
      setTags(updated)
      onClassifyRef.current(selectedCategory ?? '', updated)
    },
    [selectedCategory, tags],
  )

  return (
    <>
      <div className={styles.toolLine}>
        <div className={styles.toolMetaRow}>
          <span>{tags.length} 个标签</span>
        </div>
        <div className={styles.toolActions}>
          <Button
            className={styles.primaryAction}
            onClick={() => void handleAutoClassify()}
            disabled={isAutoClassifying || !content.trim()}
          >
            {isAutoClassifying ? <Loader2 className={styles.spinner} /> : <FolderTree className="size-3.5" />}
            {isAutoClassifying ? '正在分类…' : '自动分类'}
          </Button>
        </div>
      </div>
      <div className={styles.toolBody}>
        <div className={styles.classifierSection}>
          <div className={styles.classifierForm}>
            <div className={styles.classifierCategory}>
              <label htmlFor="governance-category" className={styles.fieldLabel}>
                文档分类
              </label>
              <Select
                value={selectedCategory || '__empty__'}
                onValueChange={(value) => {
                  const nextValue = value === '__empty__' ? '' : value
                  activeClassificationRef.current = null
                  setIsAutoClassifying(false)
                  setSelectedCategory(nextValue)
                  onClassifyRef.current(nextValue, tags)
                }}
              >
                <SelectTrigger className={styles.fieldControl} id="governance-category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__empty__">未分类</SelectItem>
                  {selectedCategory && !categories.some((category) => category.label === selectedCategory) && (
                    <SelectItem value={selectedCategory}>{selectedCategory}</SelectItem>
                  )}
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.label}>
                      {category.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <form
              className={styles.classifierTagForm}
              onSubmit={(event) => {
                event.preventDefault()
                if (newTag.trim()) handleAddTag(newTag.trim())
              }}
            >
              <label htmlFor="governance-new-tag" className={styles.fieldLabel}>
                文档标签
              </label>
              <div className={styles.classifierTagEntry}>
                <input
                  className={styles.fieldControl}
                  id="governance-new-tag"
                  value={newTag}
                  onChange={(event) => setNewTag(event.target.value)}
                  placeholder="输入标签名称"
                />
                <Button variant="outline" type="submit" disabled={!newTag.trim()}>
                  <Plus className="size-3.5" />
                  添加
                </Button>
              </div>
            </form>
          </div>
          {shortTags.length > 0 && (
            <ul className={`${styles.tags} ${styles.classifierTags}`} aria-label="已添加标签">
              {shortTags.map((tag) => (
                <li className={styles.tag} key={tag} data-value={tag} data-domain-tone={getTagDomainTone(tag)}>
                  <span title={displayTag(tag) !== tag ? tag : undefined}>{displayTag(tag)}</span>
                  <button type="button" aria-label={'删除标签 ' + tag} onClick={() => handleRemoveTag(tag)}>
                    <X />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        {longTags.length > 0 || availableSuggestions.length > 0 ? (
          <div className={`${styles.annotationDetails} ${styles.classifierDetails}`}>
            {longTags.length > 0 && (
              <details className={styles.annotationDisclosure}>
                <summary>
                  <ChevronRight aria-hidden="true" />
                  <span>长文本标签</span>
                  <span className={styles.annotationCount}>{longTags.length}</span>
                </summary>
                <ul className={styles.classifierLongTags} aria-label="长文本标签">
                  {longTags.map((tag) => (
                    <li key={tag}>
                      <p>{tag}</p>
                      <Button
                        size="icon"
                        variant="ghost"
                        className={styles.annotationDelete}
                        aria-label={'删除标签 ' + tag}
                        onClick={() => handleRemoveTag(tag)}
                      >
                        <X className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {availableSuggestions.length > 0 && (
              <details className={styles.annotationDisclosure}>
                <summary>
                  <ChevronRight aria-hidden="true" />
                  <span>推荐标签</span>
                  <span className={styles.annotationCount}>{availableSuggestions.length}</span>
                </summary>
                <ul className={styles.classifierSuggestions} aria-label="推荐标签">
                  {availableSuggestions.map((tag) => (
                    <li key={tag}>
                      <button type="button" aria-label={'添加推荐标签 ' + tag} onClick={() => handleAddTag(tag)}>
                        <Plus aria-hidden="true" />
                        {displayTag(tag)}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ) : null}
      </div>
    </>
  )
}
