'use client'

import { useTranslations } from 'next-intl'

import { Retrieval, RetrievalAblation, KnowledgeGraph, DataGovernance, ArrowRight } from '@/components/icons'

const STARTER_PROMPTS = [
  {
    key: 'summary',
    Icon: Retrieval,
  },
  {
    key: 'compare',
    Icon: RetrievalAblation,
  },
  {
    key: 'relationships',
    Icon: KnowledgeGraph,
  },
  {
    key: 'citations',
    Icon: DataGovernance,
  },
] as const

export function StarterPrompts({ onSelect }: Readonly<{ onSelect: (prompt: string) => void }>) {
  const t = useTranslations('Chat')

  return (
    <section aria-label={t('starters.label')} className="mt-4 grid grid-cols-1 gap-3 @min-[32rem]:grid-cols-2">
      {STARTER_PROMPTS.map(({ key, Icon }) => (
        <button
          key={key}
          type="button"
          onClick={() => onSelect(t(`starters.${key}.prompt`))}
          className="group flex min-h-11 items-center gap-2.5 rounded-[var(--radius)] border border-border/90 bg-card px-4 py-3 text-left shadow-subtle transition-[border-color,box-shadow,transform,background-color] duration-150 ease-[var(--ease-snappy)] hover:border-foreground/30 hover:bg-card hover:shadow-soft active:translate-y-[0.5px] active:scale-[0.995] active:shadow-subtle focus-ring motion-reduce:transition-none motion-reduce:active:translate-y-0 motion-reduce:active:scale-100"
        >
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-[hsl(var(--surface-2))]">
            <Icon appearance="color" className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-sm font-normal text-foreground">{t(`starters.${key}.title`)}</span>
            <span className="sr-only">{t(`starters.${key}.description`)}</span>
          </span>
          <ArrowRight
            className="size-3.5 shrink-0 text-muted-foreground/60 transition-[color,transform,translate] duration-150 ease-[var(--ease-snappy)] group-hover:translate-x-[3px] group-focus-visible:translate-x-[3px] group-hover:text-accent group-focus-visible:text-accent motion-reduce:transition-none motion-reduce:group-hover:translate-x-0 motion-reduce:group-focus-visible:translate-x-0"
            aria-hidden="true"
          />
        </button>
      ))}
    </section>
  )
}
