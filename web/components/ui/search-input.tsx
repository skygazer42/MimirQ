'use client'

import * as React from 'react'
import { Search, X } from '@/components/icons'
import { useTranslations } from 'next-intl'

import { IconButton } from '@/components/ui/icon-button'
import { Input, type InputProps } from '@/components/ui/input'
import { assignRef } from '@/lib/radix-utils'
import { cn } from '@/lib/utils'

type SearchInputProps = Readonly<
  Omit<InputProps, 'type' | 'value' | 'defaultValue' | 'onChange'> & {
    value: string
    onValueChange: (next: string) => void
    containerClassName?: string
    inputClassName?: string
    onClear?: () => void
  }
>

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  {
    value,
    onValueChange,
    className,
    containerClassName,
    inputClassName,
    onClear,
    placeholder,
    disabled,
    readOnly,
    ...props
  },
  forwardedRef,
) {
  const t = useTranslations('CommonUi')
  const inputRef = React.useRef<HTMLInputElement | null>(null)
  const resolvedPlaceholder = placeholder ?? t('searchInput.placeholder')

  const setRefs = React.useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node
      const cleanup = assignRef(forwardedRef, node)
      if (typeof cleanup !== 'function') return
      return () => {
        inputRef.current = null
        cleanup()
      }
    },
    [forwardedRef],
  )

  return (
    <div className={cn('relative [&:has(input:focus-visible)_svg]:text-accent', containerClassName)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/70" />
      <Input
        ref={setRefs}
        type="search"
        value={value}
        disabled={disabled}
        readOnly={readOnly}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={resolvedPlaceholder}
        className={cn(
          'pl-9 pr-9 max-sm:pr-12 [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none',
          className,
          inputClassName,
        )}
        {...props}
      />
      {value !== '' ? (
        <IconButton
          label={t('searchInput.clearLabel')}
          type="button"
          disabled={disabled || readOnly}
          variant="ghost"
          size="iconSm"
          className="absolute inset-y-0 right-0 my-auto text-muted-foreground sm:right-1 sm:size-7 hover:text-foreground hover:bg-muted/60"
          onClick={() => {
            onValueChange('')
            onClear?.()
            inputRef.current?.focus()
          }}
        >
          <X className="size-4" />
        </IconButton>
      ) : null}
    </div>
  )
})

SearchInput.displayName = 'SearchInput'
