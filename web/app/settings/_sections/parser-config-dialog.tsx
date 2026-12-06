'use client'

import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { useRef, useState, type ReactNode } from 'react'
import { Eye, EyeOff, Parsing } from '@/components/icons'
import { SettingsNumberInput } from '@/components/settings/settings-number-input'
import { SettingsSwitch } from '@/components/settings/settings-switch'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { FormField, focusFirstInvalidField } from '@/components/ui/form-field'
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
  const formRef = useRef<HTMLFormElement>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const metadata = {
    mineru: { name: 'MinerU', description: '配置本地服务或在线 API 的连接方式与参数。' },
    etl4llm: { name: 'ETL4LLM', description: '配置版面、表格与公式解析服务。' },
    docling: { name: 'Docling Serve', description: '配置结构化文档转换、OCR 与请求选项。' },
    marker: { name: 'Marker', description: '配置 PDF 转 Markdown 服务。' },
    paddleVl: { name: 'PaddleOCR-VL', description: '配置扫描件 OCR 与版面识别服务。' },
    textIn: { name: 'TextIn xParse', description: '配置多格式文档解析 API 与输出选项。' },
    magicPdf: { name: 'MagicPDF', description: '配置本地解析方法、设备与模型目录。' },
  }[parser]
  const validateFields = () => {
    const invalid = Array.from(formRef.current!.querySelectorAll<HTMLInputElement>('input')).filter((input) => !input.validity.valid)
    setFieldErrors(Object.fromEntries(invalid.map((input) => [input.id, input.validationMessage])))
    if (invalid.length > 0) {
      requestAnimationFrame(() => focusFirstInvalidField(formRef.current))
      return false
    }
    return true
  }
  const save = () => {
    if (!validateFields()) return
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
                <FormField
                  htmlFor="parser-mineru-local-server-url"
                  label={<span className={styles.parserFieldTitle}>本地 MinerU API 地址</span>}
                >
                  <Input
                    id="parser-mineru-local-server-url"
                    aria-describedby="parser-mineru-local-server-url-message"
                    className={DENSE_INPUT}
                    value={mineru.local_server_url}
                    onChange={(event) => updateMinerU({ local_server_url: event.target.value })}
                    placeholder="http://localhost:30001"
                  />
                </FormField>
                <label className={styles.parserFieldLabel}>
                  <span className={styles.parserFieldTitle}>本地后端模式</span>
                  <Select
                    key="mineru-backend"
                    value={mineru.backend}
                    onValueChange={(value) => updateMinerU({ backend: value })}
                  >
                    <SelectTrigger className={DENSE_SELECT}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pipeline">Pipeline</SelectItem>
                      <SelectItem value="vlm-http-client">VLM HTTP</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                {mineru.backend === 'vlm-http-client' ? (
                  <FormField
                    htmlFor="parser-mineru-vl-server"
                    label={<span className={styles.parserFieldTitle}>VLM 模型服务地址</span>}
                    className={styles.parserFieldSpan2}
                  >
                    <Input
                      id="parser-mineru-vl-server"
                      aria-describedby="parser-mineru-vl-server-message"
                      className={DENSE_INPUT}
                      value={mineru.vl_server}
                      onChange={(event) => updateMinerU({ vl_server: event.target.value })}
                      placeholder="http://localhost:30002"
                    />
                  </FormField>
                ) : null}
              </>
            ) : (
              <>
                <FormField
                  htmlFor="parser-mineru-api-base"
                  label={<span className={styles.parserFieldTitle}>在线 API 地址</span>}
                >
                  <Input
                    id="parser-mineru-api-base"
                    aria-describedby="parser-mineru-api-base-message"
                    className={DENSE_INPUT}
                    value={mineru.api_base}
                    onChange={(event) => updateMinerU({ api_base: event.target.value })}
                    placeholder="https://mineru.net/api/v4"
                  />
                </FormField>
                <label className={styles.parserFieldLabel}>
                  <span className={styles.parserFieldTitle}>模型版本</span>
                  <Select
                    key="mineru-model-version"
                    value={mineru.model_version}
                    onValueChange={(value) => updateMinerU({ model_version: value })}
                  >
                    <SelectTrigger className={DENSE_SELECT}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="vlm">VLM</SelectItem>
                      <SelectItem value="pipeline">Pipeline</SelectItem>
                    </SelectContent>
                  </Select>
                </label>
                <FormField
                  className={styles.parserFieldSpan2}
                  htmlFor="mineru-api-token"
                  label={<span className={styles.parserFieldTitle}>在线 API 令牌</span>}
                >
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
                </FormField>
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
            <FormField
              htmlFor="parser-etl4llm-api-url"
              label={<span className={styles.parserFieldTitle}>服务地址</span>}
            >
              <Input
                id="parser-etl4llm-api-url"
                aria-describedby="parser-etl4llm-api-url-message"
                className={DENSE_INPUT}
                value={etl4llm.api_url}
                onChange={(event) => updateEtl4Llm({ api_url: event.target.value })}
                placeholder="http://localhost:10001/v1/etl4llm/predict"
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>解析模式</span>
              <Select value={etl4llm.mode} onValueChange={(value) => updateEtl4Llm({ mode: value })}>
                <SelectTrigger className={DENSE_SELECT}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="partition">版面结构</SelectItem>
                  <SelectItem value="text">纯文本</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-etl4llm-timeout-sec"
              label={<span className={styles.parserFieldTitle}>超时（秒）</span>}
              required
              error={fieldErrors['parser-etl4llm-timeout-sec']}
            >
              <SettingsNumberInput
                preserveInvalidDraft
                id="parser-etl4llm-timeout-sec"
                aria-describedby="parser-etl4llm-timeout-sec-message"
                required
                aria-invalid={Boolean(fieldErrors['parser-etl4llm-timeout-sec'])}
                className={DENSE_INPUT}
                min={10}
                value={etl4llm.timeout_sec}
                onValueChange={(seconds) => updateEtl4Llm({ timeout_sec: seconds })}
              />
            </FormField>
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
            <FormField
              htmlFor="parser-docling-api-url"
              label={<span className={styles.parserFieldTitle}>服务基础地址</span>}
            >
              <Input
                id="parser-docling-api-url"
                aria-describedby="parser-docling-api-url-message"
                className={DENSE_INPUT}
                value={docling.api_url}
                onChange={(event) => updateDocling({ api_url: event.target.value })}
                placeholder="http://mimirq-docling:5001"
              />
            </FormField>
            <div className={styles.parserFieldHint}>可填基础地址或 /v1/convert/file 完整地址</div>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-docling-api-key"
              label={<span className={styles.parserFieldTitle}>API Key（可选）</span>}
            >
              <Input
                id="parser-docling-api-key"
                aria-describedby="parser-docling-api-key-message"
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
            </FormField>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-docling-request-timeout-sec"
              label={<span className={styles.parserFieldTitle}>转换超时（秒）</span>}
              required
              error={fieldErrors['parser-docling-request-timeout-sec']}
            >
              <SettingsNumberInput
                preserveInvalidDraft
                id="parser-docling-request-timeout-sec"
                aria-describedby="parser-docling-request-timeout-sec-message"
                required
                aria-invalid={Boolean(fieldErrors['parser-docling-request-timeout-sec'])}
                className={DENSE_INPUT}
                min={1}
                max={86_400}
                value={docling.request_timeout_sec}
                onValueChange={(seconds) => updateDocling({ request_timeout_sec: seconds })}
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-docling-health-timeout-sec"
              label={<span className={styles.parserFieldTitle}>健康检查超时（秒）</span>}
              required
              error={fieldErrors['parser-docling-health-timeout-sec']}
            >
              <SettingsNumberInput
                preserveInvalidDraft
                id="parser-docling-health-timeout-sec"
                aria-describedby="parser-docling-health-timeout-sec-message"
                required
                aria-invalid={Boolean(fieldErrors['parser-docling-health-timeout-sec'])}
                className={DENSE_INPUT}
                min={1}
                max={120}
                value={docling.health_timeout_sec}
                onValueChange={(seconds) => updateDocling({ health_timeout_sec: seconds })}
              />
            </FormField>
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
            <FormField
              htmlFor="parser-marker-api-url"
              label={<span className={styles.parserFieldTitle}>服务地址</span>}
            >
              <Input
                id="parser-marker-api-url"
                aria-describedby="parser-marker-api-url-message"
                className={DENSE_INPUT}
                value={marker.api_url}
                onChange={(event) => updateMarker({ api_url: event.target.value })}
                placeholder="http://localhost:2080/convert"
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-marker-timeout-sec"
              label={<span className={styles.parserFieldTitle}>超时（秒）</span>}
              required
              error={fieldErrors['parser-marker-timeout-sec']}
            >
              <SettingsNumberInput
                preserveInvalidDraft
                id="parser-marker-timeout-sec"
                aria-describedby="parser-marker-timeout-sec-message"
                required
                aria-invalid={Boolean(fieldErrors['parser-marker-timeout-sec'])}
                className={DENSE_INPUT}
                min={30}
                value={marker.timeout_sec}
                onValueChange={(seconds) => updateMarker({ timeout_sec: seconds })}
              />
            </FormField>
          </div>
        </div>
      </>
    ),
    paddleVl: (
      <>
        <div className={styles.parserFieldGrid}>
          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-paddleVl-api-url"
              label={<span className={styles.parserFieldTitle}>服务地址</span>}
            >
              <Input
                id="parser-paddleVl-api-url"
                aria-describedby="parser-paddleVl-api-url-message"
                className={DENSE_INPUT}
                value={paddleVl.api_url}
                onChange={(event) => updatePaddleVL({ api_url: event.target.value })}
                placeholder="http://localhost:9030/convert"
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-paddleVl-timeout-sec"
              label={<span className={styles.parserFieldTitle}>超时（秒）</span>}
              required
              error={fieldErrors['parser-paddleVl-timeout-sec']}
            >
              <SettingsNumberInput
                preserveInvalidDraft
                id="parser-paddleVl-timeout-sec"
                aria-describedby="parser-paddleVl-timeout-sec-message"
                required
                aria-invalid={Boolean(fieldErrors['parser-paddleVl-timeout-sec'])}
                className={DENSE_INPUT}
                min={30}
                value={paddleVl.timeout_sec}
                onValueChange={(seconds) => updatePaddleVL({ timeout_sec: seconds })}
              />
            </FormField>
          </div>
        </div>
      </>
    ),
    textIn: (
      <>
        <div className={styles.parserFieldGrid}>
          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-textIn-api-url"
              label={<span className={styles.parserFieldTitle}>API 地址</span>}
            >
              <Input
                id="parser-textIn-api-url"
                aria-describedby="parser-textIn-api-url-message"
                className={DENSE_INPUT}
                value={textIn.api_url}
                onChange={(event) => updateTextIn({ api_url: event.target.value })}
                placeholder="https://api.textin.com/ai/service/v1/pdf_to_markdown"
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-textIn-timeout-sec"
              label={<span className={styles.parserFieldTitle}>超时（秒）</span>}
              required
              error={fieldErrors['parser-textIn-timeout-sec']}
            >
              <SettingsNumberInput
                preserveInvalidDraft
                id="parser-textIn-timeout-sec"
                aria-describedby="parser-textIn-timeout-sec-message"
                required
                aria-invalid={Boolean(fieldErrors['parser-textIn-timeout-sec'])}
                className={DENSE_INPUT}
                min={10}
                value={textIn.timeout_sec}
                onValueChange={(seconds) => updateTextIn({ timeout_sec: seconds })}
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <FormField htmlFor="parser-textIn-app-id" label={<span className={styles.parserFieldTitle}>APP ID</span>}>
              <Input
                id="parser-textIn-app-id"
                aria-describedby="parser-textIn-app-id-message"
                className={DENSE_INPUT}
                value={textIn.app_id}
                onChange={(event) => updateTextIn({ app_id: event.target.value })}
                placeholder="TextIn APP ID"
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-textIn-secret-code"
              label={<span className={styles.parserFieldTitle}>Secret Code</span>}
            >
              <Input
                id="parser-textIn-secret-code"
                aria-describedby="parser-textIn-secret-code-message"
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
            </FormField>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>解析模式</span>
              <Select value={textIn.parse_mode} onValueChange={(value) => updateTextIn({ parse_mode: value })}>
                <SelectTrigger className={DENSE_SELECT}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">auto</SelectItem>
                  <SelectItem value="scan">scan</SelectItem>
                  <SelectItem value="parse">parse</SelectItem>
                  <SelectItem value="lite">lite</SelectItem>
                  <SelectItem value="vlm">vlm</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>表格输出</span>
              <Select value={textIn.table_flavor} onValueChange={(value) => updateTextIn({ table_flavor: value })}>
                <SelectTrigger className={DENSE_SELECT}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="html">html</SelectItem>
                  <SelectItem value="markdown">markdown</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-textIn-dpi"
              label={<span className={styles.parserFieldTitle}>DPI</span>}
              required
              error={fieldErrors['parser-textIn-dpi']}
            >
              <SettingsNumberInput
                preserveInvalidDraft
                id="parser-textIn-dpi"
                aria-describedby="parser-textIn-dpi-message"
                required
                aria-invalid={Boolean(fieldErrors['parser-textIn-dpi'])}
                className={DENSE_INPUT}
                min={72}
                value={textIn.dpi}
                onValueChange={(dpi) => updateTextIn({ dpi })}
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-textIn-page-count"
              label={<span className={styles.parserFieldTitle}>页数限制（0=全部）</span>}
              required
              error={fieldErrors['parser-textIn-page-count']}
            >
              <SettingsNumberInput
                preserveInvalidDraft
                id="parser-textIn-page-count"
                aria-describedby="parser-textIn-page-count-message"
                required
                aria-invalid={Boolean(fieldErrors['parser-textIn-page-count'])}
                className={DENSE_INPUT}
                min={0}
                value={textIn.page_count}
                onValueChange={(pageCount) => updateTextIn({ page_count: pageCount })}
              />
            </FormField>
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
              <Select value={magicPdf.method} onValueChange={(value) => updateMagicPDF({ method: value })}>
                <SelectTrigger className={DENSE_SELECT}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">自动</SelectItem>
                  <SelectItem value="txt">文本优先</SelectItem>
                  <SelectItem value="ocr">OCR 优先</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>

          <div className={styles.parserField}>
            <FormField htmlFor="parser-magicPdf-lang" label={<span className={styles.parserFieldTitle}>文档语言</span>}>
              <Input
                id="parser-magicPdf-lang"
                aria-describedby="parser-magicPdf-lang-message"
                className={DENSE_INPUT}
                value={magicPdf.lang}
                onChange={(event) => updateMagicPDF({ lang: event.target.value })}
                placeholder='例如 "ch"'
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <FormField
              htmlFor="parser-magicPdf-timeout-sec"
              label={<span className={styles.parserFieldTitle}>超时（秒）</span>}
              required
              error={fieldErrors['parser-magicPdf-timeout-sec']}
            >
              <SettingsNumberInput
                preserveInvalidDraft
                id="parser-magicPdf-timeout-sec"
                aria-describedby="parser-magicPdf-timeout-sec-message"
                required
                aria-invalid={Boolean(fieldErrors['parser-magicPdf-timeout-sec'])}
                className={DENSE_INPUT}
                min={30}
                value={magicPdf.timeout_sec}
                onValueChange={(seconds) => updateMagicPDF({ timeout_sec: seconds })}
              />
            </FormField>
          </div>

          <div className={styles.parserField}>
            <label className={styles.parserFieldLabel}>
              <span className={styles.parserFieldTitle}>设备模式</span>
              <Select
                value={magicPdf.device_mode || '__empty__'}
                onValueChange={(value) => updateMagicPDF({ device_mode: value === '__empty__' ? '' : value })}
              >
                <SelectTrigger className={DENSE_SELECT}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__empty__">使用默认设备</SelectItem>
                  <SelectItem value="cpu">CPU</SelectItem>
                  <SelectItem value="cuda">CUDA / GPU</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>

          <div className={cn(styles.parserField, styles.parserFieldSpan2)}>
            <FormField
              htmlFor="parser-magicPdf-models-dir"
              label={<span className={styles.parserFieldTitle}>模型目录</span>}
            >
              <Input
                id="parser-magicPdf-models-dir"
                aria-describedby="parser-magicPdf-models-dir-message"
                className={DENSE_INPUT}
                value={magicPdf.models_dir}
                onChange={(event) => updateMagicPDF({ models_dir: event.target.value })}
                placeholder="/opt/mimirq-model-cache/.../PDF-Extract-Kit-1.0/.../models"
              />
            </FormField>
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
        <form ref={formRef} id="parser-config-form" autoComplete="off" noValidate
          onSubmit={(event) => { event.preventDefault(); validateFields() }} className={styles.parserDialogBody}>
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
