'use client'

import { useId, useState, type AriaAttributes, type ReactNode } from 'react'
import { Check, ChevronDown } from '@/components/icons'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  selectTriggerClassName,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

export type SearchableSelectOption = Readonly<{
  value: string
  label: string
  content?: ReactNode
}>

type SearchableSelectProps = Readonly<{
  id?: string
  value: string
  onValueChange: (value: string) => void
  options: readonly SearchableSelectOption[]
  'aria-label'?: string
  'aria-invalid'?: AriaAttributes['aria-invalid']
  placeholder?: string
  disabled?: boolean
  triggerClassName?: string
  contentClassName?: string
  searchPlaceholder?: string
  emptyMessage?: ReactNode
  searchThreshold?: number
}>

export function SearchableSelect({
  id,
  value,
  onValueChange,
  options,
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid,
  placeholder,
  disabled,
  triggerClassName,
  contentClassName,
  searchPlaceholder = '搜索选项',
  emptyMessage,
  searchThreshold = 20,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false)
  const contentId = useId()
  const [search, setSearch] = useState('')
  const selected = options.find((option) => option.value === value)
  const query = search.trim().toLocaleLowerCase()
  const filteredOptions = options.flatMap((option, index) =>
    option.label.toLocaleLowerCase().includes(query) ? [{ option, internalValue: `${index}:${option.value}` }] : [],
  )

  if (options.length < searchThreshold) {
    return (
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger id={id} aria-label={ariaLabel} aria-invalid={ariaInvalid} className={triggerClassName}>
          <SelectValue placeholder={placeholder}>{selected?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent className={contentClassName}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.content ?? option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (!nextOpen) setSearch('')
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          aria-controls={contentId}
          aria-expanded={open}
          disabled={disabled}
          className={cn(selectTriggerClassName, triggerClassName)}
        >
          <span className={cn('min-w-0 flex-1 text-left', !selected && 'text-muted-foreground')}>
            {selected?.label ?? placeholder}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="ml-2 size-4 shrink-0 opacity-50 transition-transform duration-180 ease-[var(--ease-snappy)] group-data-[state=open]:rotate-180 motion-reduce:transition-none"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent
        id={contentId}
        align="start"
        collisionPadding={16}
        className={cn('w-80 min-w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0', contentClassName)}
      >
        <Command className="h-auto bg-popover" shouldFilter={false}>
          <CommandInput
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {emptyMessage ?? (search.trim() === '' ? '暂无选项' : `未找到与“${search.trim()}”匹配的选项`)}
            </CommandEmpty>
            <CommandGroup>
              {filteredOptions.map(({ option, internalValue }) => (
                <CommandItem
                  key={internalValue}
                  value={internalValue}
                  keywords={[option.label]}
                  aria-selected={value === option.value}
                  className="min-h-8 rounded-[var(--radius-chip)] data-[selected=true]:bg-foreground/[0.05] aria-selected:font-medium"
                  onSelect={() => {
                    onValueChange(option.value)
                    setOpen(false)
                    setSearch('')
                  }}
                >
                  <span className="min-w-0 flex-1" title={option.label}>
                    {option.content ?? option.label}
                  </span>
                  <Check
                    aria-hidden="true"
                    className={cn('ml-2 size-4 shrink-0', value === option.value ? 'opacity-100' : 'opacity-0')}
                  />
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
