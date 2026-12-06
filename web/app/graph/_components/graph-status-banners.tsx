'use client'

import type { ReactNode } from 'react'

import { Lightbulb, Route, X, Link as LinkIcon } from '@/components/icons'

import { IconButton } from '@/components/ui/icon-button'
import { TabularValue } from '@/components/ui/tabular-value'

type GraphStatusBannersProps = Readonly<{
  isPathMode: boolean
  hasPathStart: boolean
  hasPathEnd: boolean
  isConnectMode: boolean
  connectSourceLabel: string | null
  isExplainMode: boolean
  currentStepIndex: number
  explainStepCount: number
  onExitPathMode: () => void
  onExitConnectMode: () => void
  onExitExplainMode: () => void
}>

type GraphModeBannerProps = Readonly<{
  toneClassName: string
  dismissLabel: string
  onDismiss: () => void
  children: ReactNode
}>

function GraphModeBanner({ toneClassName, dismissLabel, onDismiss, children }: GraphModeBannerProps) {
  return (
    <div
      className={`flex w-fit max-w-full flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2 shadow-sm animate-in fade-in duration-150 motion-reduce:animate-none ${toneClassName}`}
    >
      {children}
      <IconButton label={dismissLabel} onClick={onDismiss} className="ml-2 h-7 w-7 rounded-full hover:bg-current/10">
        <X className="w-4 h-4" />
      </IconButton>
    </div>
  )
}

export function GraphStatusBanners({
  isPathMode,
  hasPathStart,
  hasPathEnd,
  isConnectMode,
  connectSourceLabel,
  isExplainMode,
  currentStepIndex,
  explainStepCount,
  onExitPathMode,
  onExitConnectMode,
  onExitExplainMode,
}: GraphStatusBannersProps) {
  const pathMessage = hasPathEnd ? '路径分析完成' : hasPathStart ? '请点击选择【终点】' : '请点击选择【起点】'

  return (
    <>
      {isPathMode ? (
        <GraphModeBanner
          toneClassName="bg-background/95 text-foreground"
          dismissLabel="退出路径分析"
          onDismiss={onExitPathMode}
        >
          <Route className="w-4 h-4" />
          <span className="text-sm font-medium">{pathMessage}</span>
        </GraphModeBanner>
      ) : null}

      {isConnectMode ? (
        <GraphModeBanner
          toneClassName="bg-background/95 text-foreground"
          dismissLabel="退出连接模式"
          onDismiss={onExitConnectMode}
        >
          <LinkIcon className="w-4 h-4" />
          <span className="text-sm font-medium">正在连接: {connectSourceLabel} ... 请点击目标节点</span>
        </GraphModeBanner>
      ) : null}

      {isExplainMode ? (
        <GraphModeBanner
          toneClassName="bg-background/95 text-foreground"
          dismissLabel="退出路径回放"
          onDismiss={onExitExplainMode}
        >
          <Lightbulb className="w-4 h-4" />
          <span className="text-sm font-medium">
            路径回放中… (
            <TabularValue reserveCharacters={Math.max(1, String(explainStepCount).length)}>
              {currentStepIndex + 1}
            </TabularValue>
            /
            <TabularValue reserveCharacters={Math.max(1, String(explainStepCount).length)}>
              {explainStepCount}
            </TabularValue>
            )
          </span>
        </GraphModeBanner>
      ) : null}
    </>
  )
}
