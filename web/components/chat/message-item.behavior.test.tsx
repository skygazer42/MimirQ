// @vitest-environment happy-dom

import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Message } from '@/types/chat'
import type { MessageFeedback } from '@/types/feedback'
import type { Citation } from '@/types/processing'

const boundary = vi.hoisted(() => ({
  createFeedback: vi.fn(),
  toRegressionCase: vi.fn(),
  openDocument: vi.fn(),
  prefetch: vi.fn(),
  push: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  reducedMotion: true,
}))
vi.hoisted(() => vi.stubGlobal('BroadcastChannel', undefined))
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>()
  return { ...actual, useReducedMotion: () => boundary.reducedMotion }
})
vi.mock('@/lib/api/feedback', () => ({
  feedbackApi: { create: boundary.createFeedback, toRegressionCase: boundary.toRegressionCase },
}))
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: boundary.push }) }))
vi.mock('@/store/document-view', () => ({ useDocumentView: () => ({ openDocument: boundary.openDocument }) }))
vi.mock('@/lib/document-view-prefetch', () => ({ prefetchDocumentView: boundary.prefetch }))
vi.mock('@/lib/client-logging', () => ({ reportClientError: vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: boundary.success, error: boundary.error } }))
vi.mock('@/components/auth-image', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/auth-image')>()),
  // eslint-disable-next-line @next/next/no-img-element -- Native image double exposes Markdown URL filtering in the DOM.
  AuthImage: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

import { AUTH_SCOPE_CHANGED_EVENT, setAccessToken, setAuthSession } from '@/lib/auth-storage'
import { ChatMessageItem } from './message-item'

const MESSAGE_ID = '6bf3f764-cf70-4f90-a747-65773fe43f16'
const cleanup: Array<() => void> = []
const token = { access_token: 'same-token', token_type: 'bearer', expires_in: 3600 }
const profile = {
  id: 'user-a',
  email: 'user@example.com',
  username: 'user-a',
  is_active: true,
  created_at: '2026-11-05T00:00:00Z',
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

function assistant(extra: Partial<Message> = {}): Message {
  return { id: MESSAGE_ID, role: 'assistant', content: '回答', created_at: '2026-11-05T00:00:00Z', ...extra }
}

function feedback(rating = 2): MessageFeedback {
  return {
    id: 'feedback-a',
    tenant_id: 'tenant-a',
    conversation_id: 'conversation-a',
    message_id: MESSAGE_ID,
    account_id: 'account-a',
    rating,
    tags: ['review'],
    reason: '可复现问题',
    expected_answer: '正确答案',
    category: null,
    category_source: null,
    query_hash: null,
    retrieval_trace_ref: null,
    profile: null,
    judge_score_ref: null,
    extra: {},
    created_at: '2026-11-05T00:00:00Z',
    updated_at: '2026-11-05T00:00:00Z',
  }
}

function citation(extra: Partial<Citation> = {}): Citation {
  return {
    document_id: 'document-a',
    document_name: '参考文档',
    chunk_id: 'chunk-a',
    chunk_content: '证据内容',
    relevance_score: 0.8,
    evidence_start_char: 12,
    evidence_end_char: 22,
    page_number: 3,
    ...extra,
  }
}

function mount(message = assistant(), variant: 'default' | 'minimal' | 'history' = 'default', isStreaming = false) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  let mounted = true
  const render = (nextMessage = message) =>
    act(() => root.render(<ChatMessageItem message={nextMessage} variant={variant} isStreaming={isStreaming} />))
  render()
  const unmount = () => {
    if (!mounted) return
    mounted = false
    act(() => root.unmount())
    container.remove()
  }
  cleanup.push(unmount)
  return { container, unmount, render }
}

function button(container: ParentNode, label: string) {
  const target = Array.from(container.querySelectorAll('button')).find(
    (item) => item.getAttribute('aria-label') === label || item.textContent?.trim() === label,
  )
  expect(target, `button ${label}`).toBeDefined()
  return target as HTMLButtonElement
}

async function rate(container: ParentNode, value: number) {
  for (const details of container.querySelectorAll('details')) details.open = true
  await act(async () => button(container, `rate-${value}`).click())
}

beforeEach(() => {
  ;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.resetAllMocks()
  boundary.reducedMotion = true
  localStorage.clear()
  sessionStorage.clear()
  boundary.createFeedback.mockResolvedValue(feedback())
})

afterEach(() => {
  for (const dispose of cleanup.splice(0).reverse()) dispose()
  document.body.innerHTML = ''
})

describe('message rendering contracts', () => {
  it('gives user text a paper bubble while leaving assistant answers in the reading flow', () => {
    const { container } = mount(assistant({ role: 'user', content: 'RAG 检索 12 份文档' }), 'history')
    const bubble = container.querySelector('[data-message-bubble="user"]')!
    expect(bubble.textContent).toBe('RAG 检索 12 份文档')
    expect(bubble.className).toContain('userBubble')
    expect(container.querySelector('[data-chat-message-role="user"]')).not.toBeNull()
    expect(container.querySelector('[data-message-arrival]')).toBeNull()
  })

  it('marks only newly sent messages for one arrival, preserving it through content rerenders', () => {
    boundary.reducedMotion = false
    const message = assistant({ role: 'user', content: '新问题', message_metadata: { send_state: 'sending' } })
    const view = mount(message)
    const entry = view.container.querySelector('[data-message-arrival="true"]')!
    expect(entry).not.toBeNull()
    view.render({ ...message, message_metadata: { send_state: 'accepted' } })
    expect(view.container.querySelector('[data-message-arrival="true"]')).toBe(entry)
    const historical = mount(message, 'history')
    expect(historical.container.querySelector('[data-message-arrival]')).toBeNull()
  })

  it('presents new streaming answers statically under reduced motion', () => {
    const { container } = mount(assistant(), 'default', true)
    expect(container.querySelector('[data-message-arrival]')).toBeNull()
    expect(container.querySelector('[data-message-bubble="assistant"]')).not.toBeNull()
  })

  it('previews three history sources and expands every original citation with format icons', () => {
    const citations = ['台账.xlsx', '说明.md', '合同.pdf', '补充.pdf'].map((name, index) =>
      citation({ document_name: name, document_id: `document-${index}`, chunk_id: `chunk-${index}` }),
    )
    const { container } = mount(
      assistant({
        citations,
        message_metadata: { claim_evidence: [{ claim: '结论', evidence: [] }] },
      }),
      'history',
    )
    const sources = container.querySelector('[aria-label="引用来源"]')!
    expect(sources.querySelectorAll('button:not([aria-expanded])')).toHaveLength(3)
    for (const icon of ['file-spreadsheet', 'file-markdown', 'file-pdf']) {
      expect(sources.querySelector(`[data-platform-icon="${icon}"]`)).not.toBeNull()
    }
    expect(container.textContent).toContain('1 条结论证据')
    act(() => button(sources, '查看全部 4 条来源').click())
    expect(sources.querySelectorAll('button:not([aria-expanded])')).toHaveLength(4)
    act(() => sources.querySelectorAll<HTMLButtonElement>('button:not([aria-expanded])')[3].click())
    expect(boundary.openDocument).toHaveBeenCalledWith(
      'document-3',
      'chunk-3',
      { start: 12, end: 22 },
      expect.anything(),
    )
    act(() => button(sources, '收起').click())
    expect(sources.querySelectorAll('button:not([aria-expanded])')).toHaveLength(3)
  })

  it('does not add a source disclosure for at most three citations', () => {
    const { container } = mount(assistant({ citations: [citation()] }), 'history')
    expect(container.querySelector('[aria-label="引用来源"] button[aria-expanded]')).toBeNull()
  })
  it('keeps past processing events out of the completed summary without losing the log', () => {
    const step = '找到 0 条相关参考，正在整理回答...'
    const { container } = mount(assistant({ steps: [step] }))
    const toggle = container.querySelector<HTMLButtonElement>('button[aria-expanded]')!

    expect(toggle.textContent).not.toContain(step)
    expect(toggle.textContent).toContain('处理记录')
    act(() => toggle.click())
    expect(container.textContent).toContain(step)
    expect(container.querySelector('.motion-safe\\:animate-pulse')).toBeNull()
  })

  it.each(['default', 'minimal'] as const)(
    'opens and prefetches backend inline citations in the %s view',
    (variant) => {
      const view = mount(
        assistant({
          content: '回答 [来源](mimirq-citation://evidence?document_id=document-a&chunk_id=chunk-a)',
          citations: [citation({ chunk_index: 0 })],
        }),
        variant,
      )
      const link = button(view.container, '来源')

      act(() => {
        link.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
        link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
        link.click()
      })

      expect(boundary.prefetch).toHaveBeenCalledOnce()
      expect(boundary.prefetch).toHaveBeenCalledWith(
        expect.objectContaining({ documentId: 'document-a', chunkId: 'chunk-a' }),
      )
      expect(boundary.openDocument).toHaveBeenCalledWith(
        'document-a',
        'chunk-a',
        { start: 12, end: 22 },
        expect.objectContaining({
          activeTab: 'preview',
          sourceContext: {
            kind: 'chat-citation',
            messageId: MESSAGE_ID,
            documentId: 'document-a',
            chunkId: 'chunk-a',
            documentName: '参考文档',
            chunkContent: '证据内容',
            chunkIndex: 0,
            pageNumber: 3,
          },
        }),
      )
    },
  )

  it('keeps an explicit inline range and page ahead of matching citation metadata', () => {
    const view = mount(
      assistant({
        content:
          '回答 [来源](mimirq-citation://evidence?document_id=document-a&chunk_id=chunk-a&start_char=0&end_char=8&page=2)',
        citations: [citation()],
      }),
    )
    act(() => button(view.container, '来源').click())

    expect(boundary.openDocument).toHaveBeenCalledWith(
      'document-a',
      'chunk-a',
      { start: 0, end: 8 },
      expect.objectContaining({
        previewAnchor: { pageNumber: 2 },
        sourceContext: expect.objectContaining({ chunkContent: '证据内容', pageNumber: 3 }),
      }),
    )
  })

  it.each(['  quoted text\n\n', ''])('preserves citation source text at the actual viewer entry: %j', (content) => {
    const view = mount(
      assistant({
        content: '回答 [来源](mimirq-citation://evidence?document_id=document-a&chunk_id=chunk-a)',
        citations: [citation({ chunk_content: content })],
      }),
      'default',
    )
    act(() => button(view.container, '来源').click())
    expect(boundary.openDocument).toHaveBeenCalledWith(
      'document-a',
      'chunk-a',
      expect.anything(),
      expect.objectContaining({ sourceContext: expect.objectContaining({ chunkContent: content }) }),
    )
  })

  it('preserves a zero page and a zero rerank score on citation cards', () => {
    const view = mount(
      assistant({ citations: [citation({ page_number: 0, rerank_score: 0, vector_score: 0.8 })] }),
      'default',
    )
    const title = Array.from(view.container.querySelectorAll('p')).find((item) =>
      item.textContent?.startsWith('参考文档'),
    )
    expect(title).toBeDefined()
    expect(title?.textContent).toContain('P.0')
    expect(view.container.textContent).toContain('重排 0%')
    expect(view.container.querySelector('[title*="重排 0% · 向量 80%"]')).not.toBeNull()
  })

  it.each([
    { documentId: 'document-a', chunkId: 'chunk-missing' },
    { documentId: 'document-b', chunkId: 'chunk-a' },
  ])('preserves the explicit inline citation target $documentId/$chunkId when no exact metadata matches', (target) => {
    const view = mount(
      assistant({
        content: `回答 [来源](mimirq-citation://evidence?document_id=${target.documentId}&chunk_id=${target.chunkId})`,
        citations: [citation()],
      }),
    )
    const link = button(view.container, '来源')
    act(() => {
      link.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
      link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
      link.click()
    })
    expect(boundary.prefetch).toHaveBeenCalledWith(expect.objectContaining(target))
    expect(boundary.openDocument).toHaveBeenCalledWith(
      target.documentId,
      target.chunkId,
      undefined,
      expect.objectContaining({
        sourceContext: expect.objectContaining({
          documentId: target.documentId,
          chunkId: target.chunkId,
          chunkContent: undefined,
        }),
      }),
    )
  })

  it('passes exact citation text and zero metadata through the actual claim evidence entry', () => {
    const content = '  claim source\n\n'
    const view = mount(
      assistant({
        citations: [citation({ chunk_content: content, page_number: 0, chunk_index: 0 })],
        message_metadata: {
          claim_evidence: [
            {
              claim: 'Claim body',
              evidence: [
                {
                  document_id: 'document-a',
                  chunk_id: 'chunk-a',
                  start_char: 0,
                  end_char: 8,
                  quote: 'Claim quote',
                  score: 0,
                },
              ],
            },
          ],
        },
      }),
    )
    const target = Array.from(view.container.querySelectorAll('button')).find((item) =>
      item.textContent?.includes('Claim quote'),
    )
    expect(target).toBeDefined()
    act(() => target!.click())
    expect(boundary.openDocument).toHaveBeenCalledWith(
      'document-a',
      'chunk-a',
      { start: 0, end: 8 },
      expect.objectContaining({
        sourceContext: expect.objectContaining({ chunkContent: content, chunkIndex: 0, pageNumber: 0 }),
      }),
    )
  })

  it('keeps unsafe schemes, raw HTML and blocked images out of the message DOM', () => {
    const view = mount(
      assistant({
        content:
          '[正常](https://example.com/doc) [危险](javascript:alert%281%29) [无效引用](mimirq-citation://evidence) ![blocked](http://127.0.0.1/private.png) <script>bad()</script>',
      }),
    )

    const links = view.container.querySelectorAll('a')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toBe('https://example.com/doc')
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer')
    expect(view.container.querySelector('script')).toBeNull()
    expect(view.container.querySelector('.prose img')).toBeNull()
    expect(Array.from(view.container.querySelectorAll('button')).some((item) => item.textContent === '无效引用')).toBe(
      false,
    )
  })

  it('does not project an absent confidence score as evidence failure', () => {
    const view = mount(assistant({ message_metadata: { confidence_score: null } }))

    expect(view.container.textContent).not.toContain('证据不足')
    expect(view.container.textContent).not.toContain('0%')
  })

  it('preserves an explicit zero confidence score', () => {
    const view = mount(assistant({ message_metadata: { confidence_score: 0 } }))

    expect(view.container.textContent).toContain('置信度')
    expect(view.container.textContent).toContain('0%')
  })

  it('opens table evidence through the existing dialog with its citation context', () => {
    const view = mount(assistant({ citations: [citation({ hit_type: 'table' })] }))

    act(() => button(view.container, 'view-evidence').click())
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('表格证据')
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('证据内容')
    act(() => button(document, '打开文档').click())

    expect(boundary.openDocument).toHaveBeenCalledWith(
      'document-a',
      'chunk-a',
      { start: 12, end: 22 },
      expect.objectContaining({ sourceContext: expect.objectContaining({ messageId: MESSAGE_ID }) }),
    )
  })
})

describe('feedback operation lifetime', () => {
  it('restores the confirmed rating when a replacement submission fails', async () => {
    const pending = deferred<MessageFeedback>()
    boundary.createFeedback.mockResolvedValueOnce(feedback(4)).mockReturnValueOnce(pending.promise)
    const view = mount()
    await rate(view.container, 4)
    await rate(view.container, 1)
    expect(view.container.textContent).toContain('1 / 5')

    await act(async () => pending.reject(new Error('submit failed')))

    expect(view.container.textContent).toContain('4 / 5')
    expect(view.container.textContent).not.toContain('主要问题')
    expect(boundary.error).toHaveBeenCalledOnce()
    expect(boundary.createFeedback.mock.calls.map(([payload]) => payload)).toEqual([
      { message_id: MESSAGE_ID, rating: 4 },
      { message_id: MESSAGE_ID, rating: 1, reason: '可复现问题', tags: ['review'], expected_answer: '正确答案' },
    ])
  })

  it('preserves feedback details when categorizing a low rating', async () => {
    const view = mount()
    await rate(view.container, 2)
    await act(async () => button(view.container, '答错了').click())

    expect(boundary.createFeedback).toHaveBeenLastCalledWith({
      message_id: MESSAGE_ID,
      rating: 2,
      category: 'wrong_answer',
      reason: '可复现问题',
      tags: ['review'],
      expected_answer: '正确答案',
    })
  })

  it('submits only one rating when two native clicks occur before the pending render', async () => {
    const pending = deferred<MessageFeedback>()
    boundary.createFeedback.mockReturnValue(pending.promise)
    const view = mount()

    act(() => {
      button(view.container, 'rate-2').click()
      button(view.container, 'rate-4').click()
    })

    expect(boundary.createFeedback).toHaveBeenCalledOnce()
    await act(async () => pending.resolve(feedback(2)))
  })

  it.each(['resolve', 'reject'] as const)('discards a rating %s after its message unmounts', async (settlement) => {
    const pending = deferred<MessageFeedback>()
    boundary.createFeedback.mockReturnValue(pending.promise)
    const view = mount()
    await rate(view.container, 2)
    view.unmount()

    await act(async () => {
      if (settlement === 'resolve') pending.resolve(feedback())
      else pending.reject(new Error('old request failed'))
    })

    expect(boundary.success).not.toHaveBeenCalled()
    expect(boundary.error).not.toHaveBeenCalled()
  })

  it('retires old feedback on identity change without letting its completion clear a newer submission', async () => {
    const oldRequest = deferred<MessageFeedback>()
    const currentRequest = deferred<MessageFeedback>()
    boundary.createFeedback.mockReturnValueOnce(oldRequest.promise).mockReturnValueOnce(currentRequest.promise)
    const view = mount()
    await rate(view.container, 2)

    act(() => window.dispatchEvent(new Event(AUTH_SCOPE_CHANGED_EVENT)))
    expect(view.container.textContent).not.toContain('2 / 5')
    await rate(view.container, 4)
    await act(async () => oldRequest.resolve(feedback(2)))

    expect(view.container.textContent).toContain('4 / 5')
    expect(button(view.container, 'rate-4').disabled).toBe(true)
    expect(view.container.textContent).not.toContain('feedback_id=')
    expect(boundary.success).not.toHaveBeenCalled()

    await act(async () => currentRequest.resolve({ ...feedback(4), id: 'current-feedback' }))
    expect(view.container.textContent).toContain('feedback_id=current-feedback')
    expect(button(view.container, 'rate-4').disabled).toBe(false)
  })

  it.each(['resolve', 'reject'] as const)(
    'discards a rating %s after a silent same-account login',
    async (settlement) => {
      setAuthSession({ token, user: profile })
      const pending = deferred<MessageFeedback>()
      boundary.createFeedback.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(feedback(4))
      const view = mount()
      await rate(view.container, 2)
      const scopeEvent = vi.fn()
      window.addEventListener(AUTH_SCOPE_CHANGED_EVENT, scopeEvent)
      cleanup.push(() => window.removeEventListener(AUTH_SCOPE_CHANGED_EVENT, scopeEvent))

      act(() => setAuthSession({ token, user: profile }))
      expect(scopeEvent).not.toHaveBeenCalled()
      await act(async () => {
        if (settlement === 'resolve') pending.resolve(feedback())
        else pending.reject(new Error('old login request'))
      })

      expect(boundary.success).not.toHaveBeenCalled()
      expect(boundary.error).not.toHaveBeenCalled()
      expect(view.container.textContent).not.toContain('feedback_id=')
      expect(view.container.textContent).not.toContain('2 / 5')
      expect(button(view.container, 'rate-4').disabled).toBe(false)

      await rate(view.container, 4)
      expect(view.container.textContent).toContain('4 / 5')
      expect(boundary.success).toHaveBeenCalledOnce()
    },
  )

  it('accepts a current rating after normal token rotation within its session', async () => {
    setAuthSession({ token, user: profile })
    const pending = deferred<MessageFeedback>()
    boundary.createFeedback.mockReturnValue(pending.promise)
    const view = mount()
    await rate(view.container, 2)

    act(() => setAccessToken({ ...token, access_token: 'rotated-token' }))
    await act(async () => pending.resolve(feedback()))

    expect(view.container.textContent).toContain('feedback_id=feedback-a')
    expect(boundary.success).toHaveBeenCalledOnce()
  })

  it('reports that the dataset is unknown when feedback and the message have no dataset scope', async () => {
    const view = mount(assistant({ citations: [citation()] }))
    await rate(view.container, 2)
    await act(async () => button(view.container, '送入证据库').click())
    expect(boundary.error).toHaveBeenCalledWith('未解析到数据集，暂时无法打开证据库')
    expect(boundary.push).not.toHaveBeenCalled()
  })

  it('retains the original dataset route and regression conversion payload for current actions', async () => {
    const view = mount(assistant({ message_metadata: { dataset_id: 'dataset/a' } }))
    await rate(view.container, 2)
    await act(async () => button(view.container, '送入证据库').click())
    expect(boundary.push).toHaveBeenCalledWith('/datasets/dataset%2Fa/evidence?feedback_id=feedback-a')

    await act(async () => button(view.container, '转为回归用例').click())
    expect(boundary.toRegressionCase).toHaveBeenCalledWith('feedback-a', {
      include_document_scope: true,
      extra: { source: 'chat_feedback_action' },
    })
  })

  it('starts only one expert action when two native clicks occur before the pending render', async () => {
    const pending = deferred<void>()
    boundary.toRegressionCase.mockReturnValue(pending.promise)
    const view = mount(assistant({ message_metadata: { dataset_id: 'dataset-a' } }))
    await rate(view.container, 2)

    act(() => {
      button(view.container, '转为回归用例').click()
      button(view.container, '送入证据库').click()
    })

    expect(boundary.toRegressionCase).toHaveBeenCalledOnce()
    expect(boundary.push).not.toHaveBeenCalled()
    await act(async () => pending.resolve())
  })

  it('discards regression success after leaving the message', async () => {
    const pending = deferred<void>()
    boundary.toRegressionCase.mockReturnValue(pending.promise)
    const view = mount()
    await rate(view.container, 2)
    boundary.success.mockClear()
    await act(async () => button(view.container, '转为回归用例').click())
    view.unmount()

    await act(async () => pending.resolve())

    expect(boundary.success).not.toHaveBeenCalled()
    expect(boundary.error).not.toHaveBeenCalled()
  })

  it('keeps transient and user messages outside the persisted assistant rating boundary', () => {
    const transient = mount(assistant({ id: 'streaming' }))
    const user = mount(assistant({ role: 'user' }))

    expect(transient.container.querySelector('[aria-label="rate-1"]')).toBeNull()
    expect(user.container.querySelector('[aria-label="rate-1"]')).toBeNull()
    expect(boundary.createFeedback).not.toHaveBeenCalled()
  })
})
