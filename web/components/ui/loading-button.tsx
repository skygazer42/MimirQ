'use client'

import * as React from 'react'

import { Loader2 } from '@/components/icons'
import { Button, type ButtonProps } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type LoadingButtonProps = Omit<ButtonProps, 'asChild'> & { loading: boolean }

export const LoadingButton = React.forwardRef<HTMLButtonElement, LoadingButtonProps>(
  ({ loading, disabled, className, children, type = 'button', size, ...props }, ref) => {
    const buttonRef = React.useRef<HTMLButtonElement>(null)
    const previousWidth = React.useRef<number | undefined>(undefined)
    const widthAnimation = React.useRef<Animation | undefined>(undefined)
    const restingContent = React.useRef(children)
    if (!loading) restingContent.current = children
    const displayedContent = loading ? restingContent.current : children
    React.useImperativeHandle(ref, () => buttonRef.current!, [])

    React.useLayoutEffect(() => {
      const button = buttonRef.current
      if (button === null) return
      // Press and dialog transforms must not change the measured layout width.
      const fromWidth =
        widthAnimation.current === undefined ? previousWidth.current : Number.parseFloat(getComputedStyle(button).width)
      widthAnimation.current?.cancel()
      widthAnimation.current = undefined
      const toWidth = Number.parseFloat(getComputedStyle(button).width)
      previousWidth.current = toWidth
      if (
        fromWidth !== undefined &&
        Math.abs(toWidth - fromWidth) > 0.5 &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        widthAnimation.current = button.animate([{ width: `${fromWidth}px` }, { width: `${toWidth}px` }], {
          duration: 180,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
        })
      }
    }, [displayedContent, loading, className, size])

    React.useEffect(
      () => () => {
        widthAnimation.current?.cancel()
      },
      [],
    )

    return (
      <Button
        {...props}
        ref={buttonRef}
        asChild={false}
        type={type}
        size={size}
        disabled={disabled || loading}
        aria-busy={loading}
        className={cn('relative', className)}
      >
        <span className={cn('inline-flex items-center gap-[inherit]', loading && 'opacity-0')}>{displayedContent}</span>
        {loading ? (
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
          </span>
        ) : null}
      </Button>
    )
  },
)
LoadingButton.displayName = 'LoadingButton'
