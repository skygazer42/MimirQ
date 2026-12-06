import Image from 'next/image'
import type { ParserBackendIconKey } from '@/lib/parser-options'
import {
  Automation,
  Document,
  FileCode,
  FileJson,
  FileSpreadsheet,
  FileType,
  Presentation,
  type PlatformIcon,
} from '@/components/icons'
import { cn } from '@/lib/utils'

type BrandParserLogoKey =
  | 'deepdoc'
  | 'docling'
  | 'markitdown'
  | 'etl4llm'
  | 'marker'
  | 'paddle_vl'
  | 'textin'
  | 'mineru'
  | 'magicpdf'
  | 'olmocr'
  | 'deepseek_ocr'
  | 'qianfan_ocr'

export const PARSER_LOGO_SRC_BY_KEY: Readonly<Record<BrandParserLogoKey, string>> = {
  deepdoc: '/logos/parsers/deepdoc.svg',
  docling: '/logos/parsers/docling.png',
  markitdown: '/logos/parsers/markitdown.svg',
  etl4llm: '/logos/parsers/etl4llm.png',
  marker: '/logos/parsers/marker.png',
  paddle_vl: '/logos/parsers/paddle_vl.svg',
  textin: '/logos/parsers/textin.png',
  mineru: '/logos/parsers/mineru.png',
  magicpdf: '/logos/parsers/magicpdf.png',
  olmocr: '/logos/parsers/olmocr.png',
  deepseek_ocr: '/logos/lobehub/deepseek.svg',
  qianfan_ocr: '/logos/lobehub/wenxin.svg',
}

// These official marks use dark monochrome geometry and invert cleanly on dark surfaces.
const DARK_MONOCHROME_PARSER_LOGOS = new Set<BrandParserLogoKey>(['marker', 'mineru'])

const SYSTEM_PARSER_ICONS: Readonly<Record<Exclude<ParserBackendIconKey, BrandParserLogoKey>, PlatformIcon>> = {
  auto: Automation,
  basic: Document,
  spreadsheet: FileSpreadsheet,
  json: FileJson,
  code: FileCode,
  word: FileType,
  presentation: Presentation,
}

type ParserIconProps = {
  parser: ParserBackendIconKey
  className?: string
}

export function ParserIcon({ parser, className = 'size-4' }: Readonly<ParserIconProps>) {
  if (Object.hasOwn(PARSER_LOGO_SRC_BY_KEY, parser)) {
    const brandKey = parser as BrandParserLogoKey
    return (
      <Image
        src={PARSER_LOGO_SRC_BY_KEY[brandKey]}
        alt=""
        aria-hidden="true"
        width={24}
        height={24}
        data-parser-icon={brandKey}
        className={cn(
          'shrink-0 object-contain',
          DARK_MONOCHROME_PARSER_LOGOS.has(brandKey) && 'dark:brightness-0 dark:invert',
          className,
        )}
        unoptimized
      />
    )
  }

  const SystemIcon = SYSTEM_PARSER_ICONS[parser as Exclude<ParserBackendIconKey, BrandParserLogoKey>]
  return <SystemIcon aria-hidden="true" data-parser-icon={parser} className={cn('shrink-0', className)} />
}
