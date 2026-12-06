'use client'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Minus, Plus } from '@/components/icons'
import { randomBase36Id } from '@/lib/secure-random'

export type SelectOption = {
  value: string
  label: string
  kind?: string
  count?: number
}

export type CollectionSelection = {
  rowId: string
  collectionId: string
}

export const similarityFieldClass =
  'h-9 w-full max-sm:h-11 rounded-md border border-input bg-background px-3 text-[13px] text-foreground outline-none max-sm:text-base focus-visible:ring-2 focus-visible:ring-ring'
const similarityIconControlClass =
  'size-9 shrink-0 max-sm:size-11 rounded-md border-border bg-background text-muted-foreground hover:text-foreground'

export function isEmptyCollectionOption(option: SelectOption) {
  return typeof option.count === 'number' && option.count <= 0
}

function collectionOptionLabel(option: SelectOption) {
  if (typeof option.count !== 'number') return option.label
  if (option.count <= 0) return `${option.label}（无数据）`
  return `${option.label}（${option.count} 项）`
}

export function CollectionSelectorBlock({
  label,
  showLabel = true,
  selections,
  onChange,
  options,
}: Readonly<{
  label: string
  showLabel?: boolean
  selections: readonly CollectionSelection[]
  onChange: (next: CollectionSelection[]) => void
  options: SelectOption[]
}>) {
  return (
    <div className="space-y-1.5">
      {showLabel ? <div className="text-[13px] font-medium text-foreground">{label}</div> : null}
      <div className="space-y-1.5">
        {selections.map(({ collectionId, rowId }, index) => (
          <div key={rowId} className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Select
                value={collectionId || '__empty__'}
                onValueChange={(nextValue) => {
                  const collectionId = nextValue === '__empty__' ? '' : nextValue
                  onChange(
                    selections.map((selection) => (selection.rowId === rowId ? { rowId, collectionId } : selection)),
                  )
                }}
              >
                <SelectTrigger className="min-w-0" aria-label={`${label} ${index + 1}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={'__empty__'}>请选择...</SelectItem>
                  {options.map((opt) => (
                    <SelectItem key={opt.value} disabled={isEmptyCollectionOption(opt)} value={opt.value}>
                      {collectionOptionLabel(opt)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {index === 0 ? (
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="添加"
                aria-label={`为${label}添加一个 Collection 选择器`}
                className={similarityIconControlClass}
                onClick={() => onChange([...selections, { rowId: randomBase36Id(10), collectionId: '' }])}
              >
                <Plus className="size-4" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="icon"
                title="删除"
                aria-label={`删除第 ${index + 1} 个${label}选择器`}
                className={similarityIconControlClass}
                onClick={() => onChange(selections.filter((selection) => selection.rowId !== rowId))}
              >
                <Minus className="size-4" />
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: Readonly<{
  label: string
  value: string
  onChange: (next: string) => void
  min: number
  max: number
}>) {
  return (
    <div className="space-y-1.5 block">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[13px] font-medium text-foreground">{label}</div>
        <div className="text-xs text-muted-foreground">
          {min}-{max}
        </div>
      </div>
      <input
        aria-label={label}
        className={similarityFieldClass}
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </div>
  )
}
