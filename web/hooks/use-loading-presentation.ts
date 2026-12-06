'use client'

import { useEffect, useRef, useState } from 'react'

/** Keep loading semantics immediate, and hold a revealed skeleton long enough to read. */
export function useLoadingPresentation(pending: boolean): boolean {
  const [visible, setVisible] = useState(false)
  const shownAt = useRef(0)

  useEffect(() => {
    if (pending && !visible) {
      const timer = window.setTimeout(() => {
        shownAt.current = Date.now()
        setVisible(true)
      }, 300)
      return () => window.clearTimeout(timer)
    }
    if (!pending && visible) {
      const timer = window.setTimeout(() => setVisible(false), Math.max(0, 500 - (Date.now() - shownAt.current)))
      return () => window.clearTimeout(timer)
    }
  }, [pending, visible])

  return pending || visible
}
