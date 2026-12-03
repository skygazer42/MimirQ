'use client'

import { useState, type ReactNode } from 'react'
import { Eye, EyeOff, Parsing } from '@/components/icons'
import { SettingsNumberInput } from '@/components/settings/settings-number-input'
import { SettingsSwitch } from '@/components/settings/settings-switch'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import type {
  DoclingConfig,
  Etl4LlmConfig,
  MagicPDFConfig,
  MarkerConfig,
  MinerUConfig,
  PaddleVLConfig,
  TextInConfig,
} from '@/types/settings'
import { cn } from '@/lib/utils'
import type { ParserServicesSectionProps } from './parser-services-section'
import styles from '../settings.module.css'

export type ParserId = 'mineru' | 'etl4llm' | 'docling' | 'marker' | 'paddleVl' | 'textIn' | 'magicPdf'
type ParserConfigDialogProps = ParserServicesSectionProps & {
  parser: ParserId
  onClose: () => void
  onReturnFocus: () => void
}

const DENSE_INPUT = styles.parserDialogInput
const DENSE_SELECT = styles.parserDialogSelect

function commitChanges<T extends object>(initial: T, draft: T, update: (patch: Partial<T>) => void) {
  const patch: Partial<T> = {}
  for (const key of Object.keys(draft) as Array<keyof T>) {
    if (draft[key] !== initial[key]) patch[key] = draft[key]
  }
  if (Object.keys(patch).length > 0) update(patch)
}

function ParserSwitchTile({
  label,
  hint,
  checked,
  ariaLabel,
  onChange,
}: Readonly<{
  label: string
  hint: string
  checked: boolean
  ariaLabel: string
  onChange: (checked: boolean) => void
}>) {
  return (
    <div className={styles.parserSwitchCard} data-enabled={checked} title={hint}>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] font-medium leading-[18px] text-foreground">{label}</div>
        <div className="mt-0.5 truncate text-[11.5px] leading-4 text-muted-foreground">{hint}</div>
      </div>
      <SettingsSwitch checked={checked} onCheckedChange={onChange} aria-label={ariaLabel} className="shrink-0" />
    </div>
  )
}

export function ParserConfigDialog(props: Readonly<ParserConfigDialogProps>) {
  const { parser, onClose, onReturnFocus } = props
  const [initial] = useState(props)
  const [mineru, setMineru] = useState(props.mineru)
  const updateMinerU = (patch: Partial<MinerUConfig>) => setMineru((previous) => ({ ...previous, ...patch }))
  const [etl4llm, setEtl4llm] = useState(props.etl4llm)
  const updateEtl4Llm = (patch: Partial<Etl4LlmConfig>) => setEtl4llm((previous) => ({ ...previous, ...patch }))
  const [docling, setDocling] = useState(props.docling)
  const updateDocling = (patch: Partial<DoclingConfig>) => setDocling((previous) => ({ ...previous, ...patch }))
  const [marker, setMarker] = useState(props.marker)
  const updateMarker = (patch: Partial<MarkerConfig>) => setMarker((previous) => ({ ...previous, ...patch }))
  const [paddleVl, setPaddleVl] = useState(props.paddleVl)
  const updatePaddleVL = (patch: Partial<PaddleVLConfig>) => setPaddleVl((previous) => ({ ...previous, ...patch }))
  const [textIn, setTextIn] = useState(props.textIn)
  const updateTextIn = (patch: Partial<TextInConfig>) => setTextIn((previous) => ({ ...previous, ...patch }))
  const [magicPdf, setMagicPdf] = useState(props.magicPdf)
  const updateMagicPDF = (patch: Partial<MagicPDFConfig>) => setMagicPdf((previous) => ({ ...previous, ...patch }))
  const [mineruMode, setMineruMode] = useState<'local' | 'online'>(
    mineru.local_server_url.trim() || !mineru.api_token.trim() ? 'local' : 'online',
  )
  const [showToken, setShowToken] = useState(false)
  const metadata = {
    mineru: { name: 'MinerU', description: '配置本地服务或在线 API 的连接方式与参数。' },
    etl4llm: { name: 'ETL4LLM', description: '配置版面、表格与公式解析服务。' },
    docling: { name: 'Docling Serve', description: '配置结构化文档转换、OCR 与请求选项。' },
    marker: { name: 'Marker', description: '配置 PDF 转 Markdown 服务。' },
    paddleVl: { name: 'PaddleOCR-VL', description: '配置扫描件 OCR 与版面识别服务。' },
    textIn: { name: 'TextIn xParse', description: '配置多格式文档解析 API 与输出选项。' },
    magicPdf: { name: 'MagicPDF', description: '配置本地解析方法、设备与模型目录。' },
  }[parser]
  const save = () => {
    const commits = {
      mineru: () => commitChanges(initial.mineru, mineru, props.updateMinerU),
      etl4llm: () => commitChanges(initial.etl4llm, etl4llm, props.updateEtl4Llm),
      docling: () => commitChanges(initial.docling, docling, props.updateDocling),
      marker: () => commitChanges(initial.marker, marker, props.updateMarker),
      paddleVl: () => commitChanges(initial.paddleVl, paddleVl, props.updatePaddleVL),
      textIn: () => commitChanges(initial.textIn, textIn, props.updateTextIn),
      magicPdf: () => commitChanges(initial.magicPdf, magicPdf, props.updateMagicPDF),
    }
    commits[parser]()
    onClose()
  }
  const fields: Record<ParserId, ReactNode> = {
    mineru: (
      <>
        <div>
          <div role="group" aria-label="MinerU 连接方式" className={styles.parserModeTabs}>
            <button
              type="button"
              aria-pressed={mineruMode === 'local'}
              onClick={() => setMineruMode('local')}
              className="focus-ring"
            >
              本地服务
            </button>
            <button
              type="button"
              aria-pressed={mineruMode === 'online'}
              onClick={() => setMineruMode('online')}
              className="focus-ring"
            >
              在线 API
            </button>
          </div>
          <p className={styles.parserModeHint}>填写本地地址时优先使用本地 ZIP 模式；留空则使用在线 API。</p>
          <div className={styles.parserFieldGrid}>
            {mineruMode === 'local' ? (
              <>
                <label className={styles.parserFieldLabel}>
                  <span className={styles.parserFieldTitle}>本地 MinerU API 地址</span>
                  <Input
                    className={DENSE_INPUT}
                    value={mineru.local_server_url}
                    onChange={(event) => updateMinerU({ local_server_url: event.target.value })}
                    placeholder="http://localhost:30001"
                  />
                </label>
                <label className={styles.parserFieldLabel}>
                  <span className={styles.parserFieldTitle}>本地后端模式</span>
                  <select
                    value={mineru.backend}
                    onChange={(event) => updateMinerU({ backend: event.target.value })}
                    className={DENSE_SELECT}
                  >
                    <option value="pipeline">Pipeline</option>
                    <option value="vlm-http-client">VLM HTTP</option>
                  </select>
                </label>
                {mineru.backend === 'vlm-http-client' ? (
                  <label className={cn(styles.parserFieldLabel, styles.parserFieldSpan2)}>
                    <span className={styles.parserFieldTitle}>VLM 模型服务地址</span>
                    <Input
                      className={DENSE_INPUT}
                      value={mineru.vl_server}
                      onChange={(event) => updateMinerU({ vl_server: event.target.value })}
                      placeholder="http://localhost:30002"
                    />
                  </label>
                ) : null}
              </>
            ) : (
              <>
                <label className={styles.parserFieldLabel}>
                  <span className={styles.parserFieldTitle}>在线 API 地址</span>
                  <Input
                    className={DENSE_INPUT}
                    value={mineru.api_base}
                    onChange={(event) => updateMinerU({ api_base: event.target.value })}
                    placeholder="https://mineru.net/api/v4"
                  />
                </label>
                <label className={styles.parserFieldLabel}>
                  <span className={styles.parserFieldTitle}>模型版本</span>
                  <select
                    value={mineru.model_version}
                    onChange={(event) => updateMinerU({ model_version: event.target.value })}
                    className={DENSE_SELECT}
                  >
                    <option value="vlm">VLM</option>
                    <option value="pipeline">Pipeline</option>
                  </select>
                </label>
                <div className={cn(styles.parserField, styles.parserFieldSpan2)}>
                  <label className={styles.parserFieldLabel} htmlFor="mineru-api-token">
                    <span className={styles.parserFieldTitle}>在线 API 令牌</span>
                  </label>
                  <div className={styles.parserSecret}>
                    <Input
                      id="mineru-api-token"
                      className={DENSE_INPUT}
                      type={showToken ? 'text' : 'password'}
                      autoComplete="new-password"
                      spellCheck={false}
                      data-lpignore="true"
                      data-1p-ignore="true"
                      data-bwignore="true"
                      value={mineru.api_token}
                      onChange={(event) => updateMinerU({ api_token: event.target.value })}
                      placeholder="输入在线 API 令牌"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={showToken ? '隐藏在线 API 令牌' : '显示在线 API 令牌'}
                      onClick={() => setShowToken(!showToken)}
                    >
                      {showToken ? (
                        <EyeOff aria-hidden="true" className="size-4" />
                      ) : (
                        <Eye aria-hidden="true" className="size-4" />
                      )}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </>
    ),
    etl4llm: (
      <>
        <div className={styles.parserFieldGrid}>
          <div className={cn(styles.parserField, styles.parserFieldSpan2)}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>服务地址</span>
              <Input
                className={DENSE_INPUT}
                value={etl4llm.api_url}
                onChange={(event) => updateEtl4Llm({ api_url: event.target.value })}
                placeholder="http://localhost:10001/v1/etl4llm/predict"
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>解析模式</span>
              <select
                value={etl4llm.mode}
                onChange={(event) => updateEtl4Llm({ mode: event.target.value })}
                className={DENSE_SELECT}
              >
                <option value="partition">版面结构</option>
                <option value="text">纯文本</option>
              </select>
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>超时（秒）</span>
              <SettingsNumberInput
                className={DENSE_INPUT}
                min={10}
                value={etl4llm.timeout_sec}
                onValueChange={(seconds) => updateEtl4Llm({ timeout_sec: seconds })}
              />
            </label>
          </div>
        </div>

        <div className={styles.switchGrid}>
          <ParserSwitchTile
            label="强制 OCR"
            hint="识别扫描件或图片型 PDF"
            checked={etl4llm.force_ocr}
            ariaLabel="切换强制 OCR"
            onChange={(checked) => updateEtl4Llm({ force_ocr: checked })}
          />
          <ParserSwitchTile
            label="提取图片"
            hint="输出图片引用用于预览与入库"
            checked={etl4llm.extract_images}
            ariaLabel="切换提取图片"
            onChange={(checked) => updateEtl4Llm({ extract_images: checked })}
          />
          <ParserSwitchTile
            label="公式识别"
            hint="尽量保留公式与 LaTeX 输出"
            checked={etl4llm.enable_formula}
            ariaLabel="切换公式识别"
            onChange={(checked) => updateEtl4Llm({ enable_formula: checked })}
          />
          <ParserSwitchTile
            label="过滤页眉页脚"
            hint="过滤页眉页脚等噪音"
            checked={etl4llm.filter_page_header_footer}
            ariaLabel="切换过滤页眉页脚"
            onChange={(checked) => updateEtl4Llm({ filter_page_header_footer: checked })}
          />
        </div>
      </>
    ),
    docling: (
      <>
        <div className={styles.parserFieldGrid}>
          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>服务基础地址</span>
              <Input
                className={DENSE_INPUT}
                value={docling.api_url}
                onChange={(event) => updateDocling({ api_url: event.target.value })}
                placeholder="http://mimirq-docling:5001"
              />
            </label>
            <div className={styles.parserFieldHint}>可填基础地址或 /v1/convert/file 完整地址</div>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>API Key（可选）</span>
              <Input
                className={DENSE_INPUT}
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                value={docling.api_key}
                onChange={(event) => updateDocling({ api_key: event.target.value })}
                placeholder="未启用鉴权时留空"
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>转换超时（秒）</span>
              <SettingsNumberInput
                className={DENSE_INPUT}
                min={1}
                max={86_400}
                value={docling.request_timeout_sec}
                onValueChange={(seconds) => updateDocling({ request_timeout_sec: seconds })}
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>健康检查超时（秒）</span>
              <SettingsNumberInput
                className={DENSE_INPUT}
                min={1}
                max={120}
                value={docling.health_timeout_sec}
                onValueChange={(seconds) => updateDocling({ health_timeout_sec: seconds })}
              />
            </label>
          </div>
        </div>

        <div className={styles.switchGrid}>
          <ParserSwitchTile
            label="启用 OCR"
            hint="扫描件开启，数字原生 PDF 可关闭提速"
            checked={docling.ocr_enabled}
            ariaLabel="切换 Docling OCR"
            onChange={(checked) => updateDocling({ ocr_enabled: checked })}
          />
          <ParserSwitchTile
            label="继承系统代理"
            hint="内网容器保持关闭，远程服务按需开启"
            checked={docling.http_trust_env}
            ariaLabel="切换 Docling 系统代理"
            onChange={(checked) => updateDocling({ http_trust_env: checked })}
          />
        </div>
      </>
    ),
    marker: (
      <>
        <div className={styles.parserFieldGrid}>
          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>服务地址</span>
              <Input
                className={DENSE_INPUT}
                value={marker.api_url}
                onChange={(event) => updateMarker({ api_url: event.target.value })}
                placeholder="http://localhost:2080/convert"
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>超时（秒）</span>
              <SettingsNumberInput
                className={DENSE_INPUT}
                min={30}
                value={marker.timeout_sec}
                onValueChange={(seconds) => updateMarker({ timeout_sec: seconds })}
              />
            </label>
          </div>
        </div>
      </>
    ),
    paddleVl: (
      <>
        <div className={styles.parserFieldGrid}>
          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>服务地址</span>
              <Input
                className={DENSE_INPUT}
                value={paddleVl.api_url}
                onChange={(event) => updatePaddleVL({ api_url: event.target.value })}
                placeholder="http://localhost:9030/convert"
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>超时（秒）</span>
              <SettingsNumberInput
                className={DENSE_INPUT}
                min={30}
                value={paddleVl.timeout_sec}
                onValueChange={(seconds) => updatePaddleVL({ timeout_sec: seconds })}
              />
            </label>
          </div>
        </div>
      </>
    ),
    textIn: (
      <>
        <div className={styles.parserFieldGrid}>
          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>API 地址</span>
              <Input
                className={DENSE_INPUT}
                value={textIn.api_url}
                onChange={(event) => updateTextIn({ api_url: event.target.value })}
                placeholder="https://api.textin.com/ai/service/v1/pdf_to_markdown"
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>超时（秒）</span>
              <SettingsNumberInput
                className={DENSE_INPUT}
                min={10}
                value={textIn.timeout_sec}
                onValueChange={(seconds) => updateTextIn({ timeout_sec: seconds })}
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>APP ID</span>
              <Input
                className={DENSE_INPUT}
                value={textIn.app_id}
                onChange={(event) => updateTextIn({ app_id: event.target.value })}
                placeholder="TextIn APP ID"
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>Secret Code</span>
              <Input
                className={DENSE_INPUT}
                type="password"
                autoComplete="new-password"
                spellCheck={false}
                data-lpignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                value={textIn.secret_code}
                onChange={(event) => updateTextIn({ secret_code: event.target.value })}
                placeholder="TextIn Secret Code"
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>解析模式</span>
              <select
                value={textIn.parse_mode}
                onChange={(event) => updateTextIn({ parse_mode: event.target.value })}
                className={DENSE_SELECT}
              >
                <option value="auto">auto</option>
                <option value="scan">scan</option>
                <option value="parse">parse</option>
                <option value="lite">lite</option>
                <option value="vlm">vlm</option>
              </select>
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>表格输出</span>
              <select
                value={textIn.table_flavor}
                onChange={(event) => updateTextIn({ table_flavor: event.target.value })}
                className={DENSE_SELECT}
              >
                <option value="html">html</option>
                <option value="markdown">markdown</option>
              </select>
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>DPI</span>
              <SettingsNumberInput
                className={DENSE_INPUT}
                min={72}
                value={textIn.dpi}
                onValueChange={(dpi) => updateTextIn({ dpi })}
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>页数限制（0=全部）</span>
              <SettingsNumberInput
                className={DENSE_INPUT}
                min={0}
                value={textIn.page_count}
                onValueChange={(pageCount) => updateTextIn({ page_count: pageCount })}
              />
            </label>
          </div>
        </div>

        <div className={styles.switchGrid}>
          <ParserSwitchTile
            label="应用文档树"
            hint="保留标题层级与文档结构"
            checked={textIn.apply_document_tree}
            ariaLabel="切换应用文档树"
            onChange={(checked) => updateTextIn({ apply_document_tree: checked })}
          />
          <ParserSwitchTile
            label="Markdown 细节增强"
            hint="返回更丰富的 Markdown 结构"
            checked={textIn.markdown_details}
            ariaLabel="切换 Markdown 细节增强"
            onChange={(checked) => updateTextIn({ markdown_details: checked })}
          />
        </div>
      </>
    ),
    magicPdf: (
      <>
        <div className={styles.parserFieldGrid}>
          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>解析方法</span>
              <select
                value={magicPdf.method}
                onChange={(event) => updateMagicPDF({ method: event.target.value })}
                className={DENSE_SELECT}
              >
                <option value="auto">自动</option>
                <option value="txt">文本优先</option>
                <option value="ocr">OCR 优先</option>
              </select>
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>文档语言</span>
              <Input
                className={DENSE_INPUT}
                value={magicPdf.lang}
                onChange={(event) => updateMagicPDF({ lang: event.target.value })}
                placeholder='例如 "ch"'
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>超时（秒）</span>
              <SettingsNumberInput
                className={DENSE_INPUT}
                min={30}
                value={magicPdf.timeout_sec}
                onValueChange={(seconds) => updateMagicPDF({ timeout_sec: seconds })}
              />
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>设备模式</span>
              <select
                className={DENSE_SELECT}
                value={magicPdf.device_mode}
                onChange={(event) => updateMagicPDF({ device_mode: event.target.value })}
              >
                <option value="">使用默认设备</option>
                <option value="cpu">CPU</option>
                <option value="cuda">CUDA / GPU</option>
              </select>
            </label>
          </div>

          <div className={cn(styles.parserField, styles.parserFieldSpan2)}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>模型目录</span>
              <Input
                className={DENSE_INPUT}
                value={magicPdf.models_dir}
                onChange={(event) => updateMagicPDF({ models_dir: event.target.value })}
                placeholder="/opt/mimirq-model-cache/.../PDF-Extract-Kit-1.0/.../models"
              />
            </label>
            <div className={styles.parserFieldHint}>留空时自动查找模型缓存</div>
          </div>
        </div>

        <ParserSwitchTile
          label="保留解析产物"
          hint="默认入库完成后自动清理 .magicpdf/ 目录"
          checked={magicPdf.keep_artifacts}
          ariaLabel="切换保留解析产物"
          onChange={(checked) => updateMagicPDF({ keep_artifacts: checked })}
        />
      </>
    ),
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        className={styles.parserDialog}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onReturnFocus()
        }}
      >
        <header className={styles.parserDialogHeader}>
          <span className={styles.parserDialogIcon}>
            <Parsing aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <DialogTitle className={styles.parserDialogTitle}>{metadata.name} 解析服务配置</DialogTitle>
            <DialogDescription className={styles.parserDialogDescription}>{metadata.description}</DialogDescription>
          </div>
        </header>
        <form
          autoComplete="off"
          onSubmit={(event) => event.preventDefault()}
          className={styles.parserDialogBody}
        >
          {fields[parser]}
        </form>
        <DialogFooter className={styles.parserDialogFooter}>
          <Button type="button" variant="outline" onClick={onClose}>
            取消
          </Button>
          <Button type="button" className="bg-accent text-accent-foreground hover:bg-accent/90" onClick={save}>
            保存配置
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
