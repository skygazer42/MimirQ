'use client'

import { SettingsNumberInput } from '@/components/settings/settings-number-input'
import { SettingsSwitch } from '@/components/settings/settings-switch'
import { Input } from '@/components/ui/input'
import { settingsLayoutTokens } from '@/components/ui/system-page-tokens'
import type { ReactNode } from 'react'
import type { CacheConfig, ChatConfig, LangGraphConfig, SafetyConfig } from '@/types/settings'
import styles from '../settings.module.css'

type RuntimeControlsSectionProps = {
  chat: ChatConfig
  updateChat: (patch: Partial<ChatConfig>) => void
  cache: CacheConfig
  updateCache: (patch: Partial<CacheConfig>) => void
  safety: SafetyConfig
  updateSafety: (patch: Partial<SafetyConfig>) => void
  langgraph: LangGraphConfig
  updateLangGraph: (patch: Partial<LangGraphConfig>) => void
}

function OptionRow({
  title,
  description,
  checked,
  onCheckedChange,
  label,
}: Readonly<{
  title: string
  description: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label: string
}>) {
  return (
    <div className={styles.operationRow}>
      <div className="min-w-0">
        <h3 className={styles.operationTitle}>{title}</h3>
        <p className={styles.operationDescription}>{description}</p>
      </div>
      <SettingsSwitch checked={checked} onCheckedChange={onCheckedChange} className="shrink-0" aria-label={label} />
    </div>
  )
}

function Field({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <label className={styles.parameterField}>
      <span>{label}</span>
      {children}
    </label>
  )
}

export function RuntimeControlsSection({
  chat,
  updateChat,
  cache,
  updateCache,
  safety,
  updateSafety,
  langgraph,
  updateLangGraph,
}: Readonly<RuntimeControlsSectionProps>) {
  const isChatResponseCacheEnabled = cache.chat_response_cache_enabled
  const isPiiRedactionEnabled = safety.pii_redaction_enabled

  return (
    <section className={styles.runtimeGroups}>
      <p className={styles.impactNotice}>
        高影响配置 · 修改影响对话连接、缓存、脱敏和子图编排。
      </p>
      <div className={styles.operationList}>
        <div className={styles.operationItem}>
          <OptionRow
            title="对话流式稳定性"
            description="心跳保活连接，断连后自动释放资源"
            checked={chat.stream_cancel_on_disconnect}
            onCheckedChange={(checked) => updateChat({ stream_cancel_on_disconnect: checked })}
            label="切换断连自动取消"
          />
          <div className={styles.parameterBand}>
            <Field label="心跳间隔">
              <SettingsNumberInput
                max={120}
                step="any"
                value={chat.stream_heartbeat_sec}
                onValueChange={(value) => updateChat({ stream_heartbeat_sec: value })}
              />
            </Field>
            <span className={styles.parameterUnit}>秒</span>
            <p className={styles.parameterHint}>设为 0 时禁用心跳</p>
          </div>
        </div>

        <div className={styles.operationItem}>
          <OptionRow
            title="上传去重"
            description="同文件指纹和管线配置时复用已有文档"
            checked={cache.upload_dedup_enabled}
            onCheckedChange={(checked) => updateCache({ upload_dedup_enabled: checked })}
            label="切换上传去重"
          />
        </div>

        <div className={styles.operationItem}>
          <OptionRow
            title="对话响应缓存"
            description="相同问题、范围和配置命中后直接返回"
            checked={isChatResponseCacheEnabled}
            onCheckedChange={(checked) => updateCache({ chat_response_cache_enabled: checked })}
            label="切换对话响应缓存"
          />
          {isChatResponseCacheEnabled ? (
            <div className={styles.parameterBand}>
              <Field label="缓存时长（秒）">
                <SettingsNumberInput
                  max={86400}
                  value={cache.chat_response_cache_ttl_sec}
                  onValueChange={(value) => updateCache({ chat_response_cache_ttl_sec: value })}
                />
              </Field>
              <Field label="最大字节">
                <SettingsNumberInput
                  max={5000000}
                  value={cache.chat_response_cache_max_value_bytes}
                  onValueChange={(value) => updateCache({ chat_response_cache_max_value_bytes: value })}
                />
              </Field>
              <div className={styles.parameterToggle}>
                <span>仅无历史</span>
                <SettingsSwitch
                  checked={cache.chat_response_cache_require_empty_history}
                  onCheckedChange={(checked) => updateCache({ chat_response_cache_require_empty_history: checked })}
                  aria-label="切换仅缓存无历史对话"
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className={styles.operationItem}>
          <OptionRow
            title="敏感信息脱敏"
            description="对模型输入、输出和工具调用做敏感信息遮蔽"
            checked={isPiiRedactionEnabled}
            onCheckedChange={(checked) => updateSafety({ pii_redaction_enabled: checked })}
            label="切换敏感信息脱敏"
          />
          {isPiiRedactionEnabled ? (
            <div className={styles.parameterBand}>
              <Field label="脱敏占位符">
                <Input
                  value={safety.pii_redaction_mask}
                  onChange={(event) => updateSafety({ pii_redaction_mask: event.target.value })}
                  className={settingsLayoutTokens.input}
                />
              </Field>
              <Field label="流式缓冲字符">
                <SettingsNumberInput
                  max={4096}
                  value={safety.pii_stream_holdback_chars}
                  onValueChange={(value) => updateSafety({ pii_stream_holdback_chars: value })}
                />
              </Field>
            </div>
          ) : null}
        </div>

        <div className={styles.operationItem}>
          <OptionRow
            title="子图编排"
            description="将复杂流程拆分为可复用的子图"
            checked={langgraph.use_subgraphs}
            onCheckedChange={(checked) => updateLangGraph({ use_subgraphs: checked })}
            label="切换子图编排"
          />
        </div>
      </div>
    </section>
  )
}
