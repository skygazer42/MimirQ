'use client'

import { SettingsNumberInput } from '@/components/settings/settings-number-input'
import { SettingsSwitch } from '@/components/settings/settings-switch'
import type { ObservabilityConfig } from '@/types/settings'
import styles from '../settings.module.css'

type ObservabilitySectionProps = {
  observability: ObservabilityConfig
  updateObservability: (patch: Partial<ObservabilityConfig>) => void
}

const MAX_PREVIEW_CHARACTERS = 5000

function PreviewCharacterLimit({
  label,
  value,
  onChange,
}: Readonly<{ label: string; value: number; onChange: (value: number) => void }>) {
  return (
    <label className={styles.parameterField}>
      <span>{label}</span>
      <SettingsNumberInput
        max={MAX_PREVIEW_CHARACTERS}
        value={value}
        className="tabular-nums"
        onValueChange={onChange}
      />
    </label>
  )
}

export function ObservabilitySection({ observability, updateObservability }: Readonly<ObservabilitySectionProps>) {
  const isToolCallLogEnabled = observability.tool_call_log_enabled
  const isAgentLogEnabled = observability.agent_log_enabled
  const isMetricsLogEnabled = observability.metrics_log_enabled

  return (
    <section className={styles.operationList}>
      <div className={styles.operationItem}>
        <div className={styles.operationRow}>
          <div>
            <h3 className={styles.operationTitle}>工具调用记录</h3>
            <div className={styles.operationDescription}>
              记录调用耗时、执行结果和入参字段名，可附带截断后的结果摘要。
            </div>
          </div>
          <SettingsSwitch
            checked={isToolCallLogEnabled}
            onCheckedChange={(checked) => updateObservability({ tool_call_log_enabled: checked })}
            className="shrink-0"
            aria-label="切换工具调用记录"
          />
        </div>

        {isToolCallLogEnabled ? (
          <div className={styles.parameterBand}>
            <div className={styles.parameterToggle}>
              <span>记录结果摘要</span>
              <SettingsSwitch
                checked={observability.tool_call_log_include_preview}
                onCheckedChange={(checked) => updateObservability({ tool_call_log_include_preview: checked })}
                aria-label="切换工具调用结果摘要记录"
              />
            </div>
            <PreviewCharacterLimit
              label="结果摘要最大字符数"
              value={observability.tool_call_log_max_preview_chars}
              onChange={(length) => updateObservability({ tool_call_log_max_preview_chars: length })}
            />
          </div>
        ) : null}
      </div>

      <div className={styles.operationItem}>
        <div className={styles.operationRow}>
          <div>
            <h3 className={styles.operationTitle}>工作流运行记录</h3>
            <div className={styles.operationDescription}>记录任务耗时、步骤节点和执行结果，可附带完整运行路径。</div>
          </div>
          <SettingsSwitch
            checked={isAgentLogEnabled}
            onCheckedChange={(checked) => updateObservability({ agent_log_enabled: checked })}
            className="shrink-0"
            aria-label="切换工作流运行记录"
          />
        </div>

        {isAgentLogEnabled ? (
          <div className={styles.parameterBand}>
            <div className={styles.parameterToggle}>
              <span>记录步骤路径</span>
              <SettingsSwitch
                checked={observability.agent_log_include_execution_path}
                onCheckedChange={(checked) => updateObservability({ agent_log_include_execution_path: checked })}
                aria-label="切换工作流步骤路径记录"
              />
            </div>
            <PreviewCharacterLimit
              label="错误摘要最大字符数"
              value={observability.agent_log_max_preview_chars}
              onChange={(length) => updateObservability({ agent_log_max_preview_chars: length })}
            />
          </div>
        ) : null}
      </div>

      <div className={styles.operationItem}>
        <div className={styles.operationRow}>
          <div>
            <h3 className={styles.operationTitle}>RAG 过程指标</h3>
            <div className={styles.operationDescription}>记录每次问答的检索与生成指标，用于趋势分析和问题复盘。</div>
          </div>
          <SettingsSwitch
            checked={isMetricsLogEnabled}
            onCheckedChange={(checked) => updateObservability({ metrics_log_enabled: checked })}
            className="shrink-0"
            aria-label="切换 RAG 过程指标记录"
          />
        </div>

        {isMetricsLogEnabled ? (
          <div className={styles.parameterBand}>
            <div className={styles.parameterToggle}>
              <span>写入问题与答案原文</span>
              <SettingsSwitch
                checked={observability.metrics_log_include_text}
                onCheckedChange={(checked) => updateObservability({ metrics_log_include_text: checked })}
                aria-label="切换 RAG 指标原文写入"
              />
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
