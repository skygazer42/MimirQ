'use client'

import { ChevronRight } from '@/components/icons'
import { ProviderIcon } from '@/components/provider-icon'
import { cn } from '@/lib/utils'
import type { ModelProvider } from '@/types/models'

type ModelProviderCardProps = {
  provider: ModelProvider
  onConfigure: (provider: ModelProvider) => void
}

export function ModelProviderCard({ provider, onConfigure }: Readonly<ModelProviderCardProps>) {
  const modelName = provider.config?.model

  return (
    <button
      type="button"
      onClick={() => onConfigure(provider)}
      title={provider.description}
      data-configured={provider.isConfigured}
      className={cn(
        'group flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors focus-ring motion-reduce:transition-none',
        provider.isConfigured
          ? 'border-foreground/20 bg-surface-2/55 hover:border-foreground/30 hover:bg-surface-2/80'
          : 'border-border/75 bg-card hover:border-foreground/20 hover:bg-surface-2/45',
      )}
    >
      <ProviderIcon providerId={provider.id} className="size-5 shrink-0 object-contain" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-medium leading-[18px] text-foreground">{provider.name}</span>
          {provider.isConfigured ? (
            <span className="size-1.5 shrink-0 rounded-sm border border-muted-foreground" aria-hidden="true" />
          ) : null}
        </span>
        {provider.isConfigured ? (
          <span className="mt-0.5 block truncate font-mono text-[11.5px] leading-4 text-foreground/75">
            已配置{modelName ? ` · ${modelName}` : ''}
          </span>
        ) : null}
      </span>
      {!provider.isConfigured ? <span className="sr-only">未配置</span> : null}
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/60 transition-all group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none" />
    </button>
  )
}
