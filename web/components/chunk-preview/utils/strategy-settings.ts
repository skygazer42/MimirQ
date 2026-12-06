import type { JsonObject } from '@/types/common'
import type { ChunkPreviewState } from '../types'
import { decodeSeparatorInput, encodeSeparatorInput } from './separators'

type StrategySettings = Partial<
  Pick<
    ChunkPreviewState,
    | 'separatorPreset'
    | 'separatorCustom'
    | 'keepSeparator'
    | 'separatorMaxChunkSize'
    | 'parentChildRatio'
    | 'parentChildMinChildSize'
  >
>

export function chunkStrategyParamsFromSettings(settings: StrategySettings): JsonObject {
  return Object.fromEntries(
    Object.entries({
      separator_preset: settings.separatorPreset,
      separator: settings.separatorCustom === undefined ? undefined : decodeSeparatorInput(settings.separatorCustom),
      keep_separator: settings.keepSeparator,
      separator_max_chunk_size: settings.separatorMaxChunkSize,
      child_ratio: settings.parentChildRatio,
      min_child_size: settings.parentChildMinChildSize,
    }).filter(([, value]) => value !== undefined),
  )
}

export function readConfigNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string' || value.trim().length === 0) return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

export function readConfigInteger(value: unknown, min: number, max: number): number | undefined {
  const number = readConfigNumber(value)
  return number === undefined ? undefined : Math.max(min, Math.min(max, Math.trunc(number)))
}

export function readChunkStrategySettings(params: JsonObject) {
  const separator = params.separator ?? params.separator_custom
  const ratio = readConfigNumber(params.child_ratio)
  return {
    separatorPreset: typeof params.separator_preset === 'string' ? params.separator_preset : undefined,
    separatorCustom: typeof separator === 'string' ? encodeSeparatorInput(separator) : undefined,
    keepSeparator: typeof params.keep_separator === 'boolean' ? params.keep_separator : undefined,
    separatorMaxChunkSize: readConfigInteger(params.separator_max_chunk_size ?? params.max_chunk_size, 0, 20000),
    parentChildRatio: ratio === undefined ? undefined : Math.max(0.05, Math.min(1, ratio)),
    parentChildMinChildSize: readConfigInteger(params.min_child_size, 50, 4000),
  }
}
