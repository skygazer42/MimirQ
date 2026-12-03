import { getFileTypeMeta } from '@/components/knowledge/file-type'
import { cn } from '@/lib/utils'
import styles from './file-type-icon.module.css'

type FileTypeIconProps = {
  type?: string | null
  filename?: string | null
  className?: string
}

export function FileTypeIcon({ type, filename, className }: Readonly<FileTypeIconProps>) {
  const { icon: Icon } = getFileTypeMeta({ filename, file_type: type })
  return <Icon appearance="color" className={cn('h-4 w-4', className)} aria-hidden="true" />
}

export function FileTypeBadge({ type, filename, className }: Readonly<FileTypeIconProps>) {
  const { icon: Icon, color } = getFileTypeMeta({ filename, file_type: type })
  return (
    <span className={cn('size-7', styles.badge, color, className)} aria-hidden="true">
      <Icon appearance="color" />
    </span>
  )
}
