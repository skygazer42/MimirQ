import { PageSkeleton, type SkeletonLayout } from '@/components/ui/page-skeleton'

type RouteLoadingProps = Readonly<{
  layout?: SkeletonLayout
  label?: string
  directoryWidth?: number
}>

export function RouteLoading({ layout = 'neutral', label = '页面加载中…', directoryWidth }: RouteLoadingProps) {
  return <PageSkeleton layout={layout} label={label} chrome={layout !== 'neutral'} directoryWidth={directoryWidth} />
}
