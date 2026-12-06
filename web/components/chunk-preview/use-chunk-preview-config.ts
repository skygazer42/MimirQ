'use client'

import { useTranslations } from 'next-intl'

import { usePipelineOptions } from '@/contexts/pipeline-options-context'
import { usePipelineCapabilities } from '@/contexts/pipeline-capabilities-context'
import { clampChunkStrategySettings, resolveChunkStrategyContract } from '@/lib/chunk-strategies'
import { readPipelineOptionsImport } from '@/lib/document-pipeline-options'
import type { JsonObject } from '@/types/common'
import type { DocumentPipelineOptions } from '@/types/processing'

import { useChunkPreview } from './context'
import { isJsonObject } from './utils/metadata'
import { decodeSeparatorInput } from './utils/separators'
import {
  chunkStrategyParamsFromSettings,
  readChunkStrategySettings,
  readConfigInteger,
} from './utils/strategy-settings'

type ConfigImportResult = { ok: true } | { ok: false; error: string }

export function useChunkPreviewConfig(source: 'workbench' | 'preset') {
  const {
    buildChunkPreviewRequestParams,
    separatorCustom,
    chunkStrategy,
    chunkSize,
    chunkOverlap,
    setDatasetId,
    setParserBackend,
    updateSettings,
    updateSeparatorSettings,
    updateParentChildSettings,
  } = useChunkPreview()
  const pipelineContext = usePipelineOptions()
  const { capabilities } = usePipelineCapabilities()
  const t = useTranslations('ChunkPreview')

  function buildConfig(): JsonObject {
    const params = buildChunkPreviewRequestParams()
    const separator =
      params.separator_preset === 'custom' && source === 'workbench' ? separatorCustom : params.separator
    return {
      dataset_id: params.dataset_id ?? null,
      chunk_size: params.chunk_size,
      chunk_overlap: params.chunk_overlap,
      parser_backend: params.parser_backend,
      chunk_strategy: params.chunk_strategy,
      child_ratio: params.child_ratio,
      min_child_size: params.min_child_size,
      separator_preset: params.separator_preset,
      separator,
      keep_separator: params.keep_separator,
      separator_max_chunk_size: params.separator_max_chunk_size,
      pipeline: params.pipeline ?? null,
    }
  }

  function applyConfig(config: unknown): ConfigImportResult {
    if (!isJsonObject(config)) return { ok: false, error: t('topBar.toasts.invalidJsonObject') }

    const pipeline = config.pipeline
    let preparedPipeline: { options: DocumentPipelineOptions; enabled?: boolean } | undefined
    if (pipeline !== undefined && pipeline !== null) {
      if (!isJsonObject(pipeline)) return { ok: false, error: t('topBar.toasts.invalidPipelineConfig') }

      const result = readPipelineOptionsImport(
        source === 'preset' ? pipeline : { enabled: true, options: { ...pipelineContext.options, ...pipeline } },
      )
      if (!result.ok) return result
      preparedPipeline = result
    }

    if (typeof config.dataset_id === 'string') setDatasetId(config.dataset_id)
    else if (config.dataset_id === null) setDatasetId('')

    if (typeof config.parser_backend === 'string') setParserBackend(config.parser_backend)

    const strategy =
      typeof config.chunk_strategy === 'string' && config.chunk_strategy.length > 0
        ? config.chunk_strategy
        : chunkStrategy
    const contract = resolveChunkStrategyContract(strategy, capabilities?.chunk_strategies)
    const settings = clampChunkStrategySettings(
      strategy,
      readConfigInteger(config.chunk_size, contract.size_min, contract.size_max) ??
        preparedPipeline?.options.chunk_size ??
        chunkSize,
      readConfigInteger(config.chunk_overlap, 0, contract.overlap_max) ??
        preparedPipeline?.options.chunk_overlap ??
        chunkOverlap,
      capabilities?.chunk_strategies,
    )
    const strategyParams: JsonObject = {
      ...(preparedPipeline?.options ?? pipelineContext.options).chunk_strategy_params,
    }
    const dedicatedParams: JsonObject = {}
    for (const key of [
      'separator_preset',
      'keep_separator',
      'separator_max_chunk_size',
      'child_ratio',
      'min_child_size',
    ]) {
      if (config[key] !== undefined) dedicatedParams[key] = config[key]
    }
    if (typeof config.separator === 'string') {
      dedicatedParams.separator = source === 'workbench' ? decodeSeparatorInput(config.separator) : config.separator
    }
    Object.assign(strategyParams, chunkStrategyParamsFromSettings(readChunkStrategySettings(dedicatedParams)))
    const dedicated = readChunkStrategySettings(strategyParams)
    updateSettings({ strategy, ...settings })
    updateSeparatorSettings(dedicated)
    updateParentChildSettings(dedicated)
    if (preparedPipeline !== undefined || pipelineContext.enabled) {
      pipelineContext.applyOptions(
        {
          ...(preparedPipeline?.options ?? pipelineContext.options),
          chunk_size: settings.chunkSize,
          chunk_overlap: settings.chunkOverlap,
          chunk_strategy_params: strategyParams,
        },
        pipeline === null ? false : (preparedPipeline?.enabled ?? true),
      )
    } else if (pipeline === null) pipelineContext.setEnabled(false)

    return { ok: true }
  }

  return { buildConfig, applyConfig }
}
