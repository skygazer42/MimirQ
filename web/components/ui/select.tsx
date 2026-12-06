'use client'

import * as React from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'
import { Check, ChevronDown, ChevronUp } from '@/components/icons'

import { controlClassName, controlSizeClasses, type ControlSize } from './control-styles'
import { cn } from '@/lib/utils'
import type { RadixRef } from '@/lib/radix-utils'

const Select = SelectPrimitive.Root

export const selectTriggerClassName = cn(
  controlClassName,
  controlSizeClasses.default,
  'group flex w-full items-center justify-between focus:outline-none data-[state=open]:border-accent/70 data-[state=open]:ring-[3px] data-[state=open]:ring-ring/14 aria-[invalid=true]:data-[state=open]:border-destructive/75 aria-[invalid=true]:data-[state=open]:ring-destructive/18 [&>span]:line-clamp-1',
)

const SelectGroup = SelectPrimitive.Group

const SelectValue = SelectPrimitive.Value

const SelectTrigger = React.forwardRef<
  RadixRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> & { controlSize?: ControlSize }
>(({ className, children, controlSize = 'default', ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(selectTriggerClassName, controlSizeClasses[controlSize], className)}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown className="h-4 w-4 opacity-50 transition-transform duration-180 ease-[var(--ease-snappy)] group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
))
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName

const SelectScrollUpButton = React.forwardRef<
  RadixRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn('flex cursor-default items-center justify-center py-1 animate-fade-in', className)}
    {...props}
  >
    <ChevronUp className="h-4 w-4" />
  </SelectPrimitive.ScrollUpButton>
))
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName

const SelectScrollDownButton = React.forwardRef<
  RadixRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn('flex cursor-default items-center justify-center py-1 animate-fade-in', className)}
    {...props}
  >
    <ChevronDown className="h-4 w-4" />
  </SelectPrimitive.ScrollDownButton>
))
SelectScrollDownButton.displayName = SelectPrimitive.ScrollDownButton.displayName

const SelectContent = React.forwardRef<
  RadixRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = 'popper', ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      className={cn(
        'relative z-50 max-h-[min(24rem,var(--radix-select-content-available-height))] min-w-[8rem] origin-[var(--radix-select-content-transform-origin)] overflow-hidden rounded-[var(--radius)] border border-foreground/15 bg-popover text-popover-foreground shadow-strong [--select-enter-x:0px] [--select-enter-y:-4px] [--select-exit-x:0px] [--select-exit-y:-4px] data-[state=open]:animate-select-content-in data-[state=closed]:animate-select-content-out data-[side=top]:[--select-enter-y:4px] data-[side=top]:[--select-exit-y:4px] data-[side=left]:[--select-enter-x:4px] data-[side=left]:[--select-exit-x:4px] data-[side=left]:[--select-enter-y:0px] data-[side=left]:[--select-exit-y:0px] data-[side=right]:[--select-enter-x:-4px] data-[side=right]:[--select-exit-x:-4px] data-[side=right]:[--select-enter-y:0px] data-[side=right]:[--select-exit-y:0px] data-[state=open]:motion-reduce:animate-none data-[state=closed]:motion-reduce:animate-none motion-reduce:transition-none',
        className,
      )}
      position={position}
      {...props}
    >
      <SelectScrollUpButton />
      <SelectPrimitive.Viewport
        className={cn(
          'max-h-[min(24rem,var(--radix-select-content-available-height))] p-1',
          position === 'popper' && 'w-full min-w-[var(--radix-select-trigger-width)]',
        )}
      >
        {children}
      </SelectPrimitive.Viewport>
      <SelectScrollDownButton />
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
))
SelectContent.displayName = SelectPrimitive.Content.displayName

const SelectLabel = React.forwardRef<
  RadixRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Label ref={ref} className={cn('py-1.5 pl-8 pr-2 text-sm font-semibold', className)} {...props} />
))
SelectLabel.displayName = SelectPrimitive.Label.displayName

const SelectItem = React.forwardRef<
  RadixRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      'relative flex min-h-11 w-full cursor-pointer select-none items-center rounded-[var(--radius-chip)] py-1.5 pl-8 pr-2 text-sm outline-none transition-colors duration-150 ease-[var(--ease-snappy)] focus:bg-foreground/[0.05] focus:text-foreground data-[highlighted]:bg-foreground/[0.05] data-[state=checked]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-50 sm:min-h-8 motion-reduce:transition-none',
      className,
    )}
    {...props}
  >
    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="h-4 w-4" />
      </SelectPrimitive.ItemIndicator>
    </span>

    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
))
SelectItem.displayName = SelectPrimitive.Item.displayName

export { Select, SelectGroup, SelectValue, SelectTrigger, SelectContent, SelectLabel, SelectItem }
