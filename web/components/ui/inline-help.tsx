'use client'

import type { ReactNode } from 'react'
import { Portal as TooltipPortal } from '@radix-ui/react-tooltip'
import { HelpCircle } from '@/components/icons'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

type InlineHelpProps = {
  label: string
  children: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
  delayDuration?: number
  className?: string
  triggerClassName?: string
}

export function InlineHelp({
  label,
  children,
  side = 'bottom',
  align = 'center',
  delayDuration = 150,
  className,
  triggerClassName,
}: Readonly<InlineHelpProps>) {
  const buttonClassName = cn(
    'inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full p-0 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 motion-reduce:transition-none [@media(hover:hover)]:size-4',
    triggerClassName,
  )
  const trigger = (
    <button type="button" aria-label={label} className={buttonClassName}>
      <HelpCircle className="size-3.5" aria-hidden="true" />
    </button>
  )

  return (
    <span className={cn('ml-1 inline-flex shrink-0 items-center align-middle', className)}>
      <span className="hidden [@media(hover:hover)]:inline-flex">
        <TooltipProvider delayDuration={delayDuration} skipDelayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>{trigger}</TooltipTrigger>
            <TooltipPortal>
              <TooltipContent
                side={side}
                align={align}
                sideOffset={8}
                collisionPadding={16}
                className="w-max max-w-[min(16rem,calc(100vw-2rem))] whitespace-normal rounded-md px-3 py-2 font-normal leading-relaxed [overflow-wrap:anywhere]"
              >
                {children}
              </TooltipContent>
            </TooltipPortal>
          </Tooltip>
        </TooltipProvider>
      </span>
      <span className="inline-flex [@media(hover:hover)]:hidden">
        <Popover>
          <PopoverTrigger asChild>{trigger}</PopoverTrigger>
          <PopoverContent
            side={side}
            align={align}
            sideOffset={8}
            collisionPadding={16}
            className="w-64 max-w-[calc(100vw-2rem)] p-3 text-xs font-normal leading-relaxed [overflow-wrap:anywhere]"
          >
            {children}
          </PopoverContent>
        </Popover>
      </span>
    </span>
  )
}
