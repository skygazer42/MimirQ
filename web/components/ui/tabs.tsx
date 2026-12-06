'use client'

import * as React from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'

import { cn } from '@/lib/utils'
import type { RadixRef } from '@/lib/radix-utils'
import styles from './tabs.module.css'

const Tabs = TabsPrimitive.Root

const TabsList = React.forwardRef<
  RadixRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & { variant?: 'default' | 'underline' }
>(({ className, variant = 'default', children, ...props }, ref) => {
  const listRef = React.useRef<HTMLDivElement>(null)
  React.useImperativeHandle(ref, () => listRef.current!, [])

  React.useLayoutEffect(() => {
    const list = listRef.current!
    let geometry: string | null = null
    let disposed = false

    const measure = (animate: boolean) => {
      const active = list.querySelector<HTMLElement>(':scope > [role="tab"][data-state="active"]')
      if (!active || active.offsetWidth === 0) {
        delete list.dataset.indicatorReady
        geometry = null
        return
      }
      const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = active
      const nextGeometry = `${x},${y},${width},${height}`
      if (geometry === nextGeometry) return
      list.dataset.indicatorMotion = String(animate && geometry !== null)
      list.style.setProperty('--tabs-indicator-x', `${x}px`)
      list.style.setProperty('--tabs-indicator-y', `${y}px`)
      list.style.setProperty('--tabs-indicator-width', `${width}px`)
      list.style.setProperty('--tabs-indicator-height', `${height}px`)
      list.dataset.indicatorReady = 'true'
      geometry = nextGeometry
    }
    const snap = () => {
      list.dataset.indicatorMotion = 'false'
      measure(false)
    }
    measure(false)
    const resizeObserver = new ResizeObserver(() => measure(false))
    const observeTabs = () => {
      resizeObserver.disconnect()
      resizeObserver.observe(list)
      list.querySelectorAll<HTMLElement>(':scope > [role="tab"]').forEach((tab) => resizeObserver.observe(tab))
    }
    observeTabs()
    const mutationObserver = new MutationObserver((records) => {
      if (records.some((record) => record.type === 'childList')) observeTabs()
      measure(records.some((record) => record.type === 'attributes'))
    })
    mutationObserver.observe(list, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['data-state'],
    })
    window.addEventListener('resize', snap)
    document.fonts?.addEventListener('loadingdone', snap)
    document.fonts?.ready.then(() => {
      if (!disposed) snap()
    })
    return () => {
      disposed = true
      resizeObserver.disconnect()
      mutationObserver.disconnect()
      window.removeEventListener('resize', snap)
      document.fonts?.removeEventListener('loadingdone', snap)
    }
  }, [])

  return (
    <TabsPrimitive.List
      ref={listRef}
      data-variant={variant}
      className={cn(
        styles.list,
        variant === 'underline'
          ? styles.underline
          : 'inline-flex h-10 items-center justify-center rounded-md p-1 gap-0.5 text-muted-foreground',
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" data-tabs-indicator className={styles.indicator} />
      {children}
    </TabsPrimitive.List>
  )
})
TabsList.displayName = TabsPrimitive.List.displayName

const TabsTrigger = React.forwardRef<
  RadixRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      'inline-flex items-center justify-center whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ring-offset-background transition-[background-color,color,box-shadow] duration-150 ease-[var(--ease-snappy)] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 hover:text-foreground hover:bg-foreground/[0.04] data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-[0_1px_2px_hsl(var(--foreground)/0.08)]',
      className,
    )}
    {...props}
  />
))
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName

const TabsContent = React.forwardRef<
  RadixRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      'mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
      className,
    )}
    {...props}
  />
))
TabsContent.displayName = TabsPrimitive.Content.displayName

export { Tabs, TabsList, TabsTrigger, TabsContent }
