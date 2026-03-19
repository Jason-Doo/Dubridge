import { useState, useCallback, useEffect, useRef, useMemo } from 'react'
import { useSettingsContext } from '../contexts/SettingsContext'
import { useScrollbarVisibility } from '../hooks/useScrollbarVisibility'
import { useEmails } from '../hooks/useEmails'
import { formatEmailDateTime, updateEmailStatus, updateEmailAction } from '../lib/emails'
import type { Email } from '../lib/emails'

export interface MailListItem {
  id: string
  safety: string
  from: string
  title: string
  receivedAt: string
  /** 읽음 여부 (status === 'read'일 때 true) - 카드·본문 반투명 표시용 */
  isRead: boolean
  /** 기본 표시용 (번역 우선, 없으면 원문) */
  body?: string
  /** 원문(encrypted_contents 복호화값) - 원문보기 토글 시 사용 */
  bodyOriginal?: string
  /** 번역(encrypted_contents_translation 복호화값) - 있으면 원문보기 토글 표시 */
  bodyTranslation?: string
  /** 수신 언어(2글자 국가/언어 코드, 예: en, cn, jp) - 제목 앞 이모지 표시용 */
  receivedLanguage?: string | null
}

function emailToListItem(e: Email): MailListItem {
  return {
    id: e.uidl,
    safety: e.safety || '안전',
    from: e.from,
    title: e.title,
    receivedAt: formatEmailDateTime(e.receivedAt ?? e.createdAt),
    isRead: (e.status || '').toLowerCase() === 'read',
    body: e.contentsTranslation || e.contents || undefined,
    bodyOriginal: e.contents || undefined,
    bodyTranslation: e.contentsTranslation || undefined,
    receivedLanguage: e.receivedLanguage ?? null
  }
}

/** 2글자 국가/언어 코드에 맞는 이모지 (없으면 빈 문자열) */
function getLanguageEmoji(code: string | null | undefined): string {
  if (!code || typeof code !== 'string') return ''
  const c = code.trim().toLowerCase().slice(0, 2)
  // 수신 언어가 KR/KO(한국어)인 경우 제목 앞 언어 표기를 제거
  if (c === 'ko' || c === 'kr') return ''
  const map: Record<string, string> = {
    en: '🇺🇸',
    zh: '🇨🇳',
    cn: '🇨🇳',
    ja: '🇯🇵',
    jp: '🇯🇵',
    de: '🇩🇪',
    fr: '🇫🇷',
    es: '🇪🇸',
    ru: '🇷🇺',
    it: '🇮🇹',
    pt: '🇵🇹',
    vi: '🇻🇳',
    th: '🇹🇭',
    id: '🇮🇩',
    ar: '🇸🇦',
    tr: '🇹🇷'
  }
  return map[c] ?? ''
}

/** 제목 앞에 붙일 이모지 + 공백 (이모지 없으면 빈 문자열) */
function getLanguageEmojiWithSpace(code: string | null | undefined): string {
  const e = getLanguageEmoji(code)
  return e ? `${e} ` : ''
}

/** safe/caution/danger 또는 한글 → 한글 표기 */
function getSafetyLabel(safety: string): string {
  const v = (safety || '').trim().toLowerCase()
  if (v === 'safe' || v === '안전') return '안전'
  if (v === 'caution' || v === '주의') return '주의'
  if (v === 'danger' || v === '위험') return '위험'
  return safety || '안전'
}

/** 안전/주의/위험에 따른 주의문구(라벨) 텍스트 색상 */
function getSafetyTextStyle(safety: string): string {
  const v = (safety || '').trim().toLowerCase()
  if (v === 'safe' || v === '안전') return 'text-emerald-600 dark:text-emerald-400'
  if (v === 'caution' || v === '주의') return 'text-amber-600 dark:text-amber-400'
  if (v === 'danger' || v === '위험') return 'text-red-600 dark:text-red-400'
  return 'text-gray-500 dark:text-gray-400'
}

/** 안전/주의/위험에 따른 카드 배경 색상만 (좌측 띠 없음) */
function getSafetyCardStyle(safety: string): string {
  const v = (safety || '').trim().toLowerCase()
  if (v === 'safe' || v === '안전') return 'bg-emerald-50/40 dark:bg-emerald-950/20'
  if (v === 'caution' || v === '주의') return 'bg-amber-50/40 dark:bg-amber-950/20'
  if (v === 'danger' || v === '위험') return 'bg-red-50/40 dark:bg-red-950/20'
  return ''
}

interface MailListPanelProps {
  viewMode?: 'split' | 'full'
}

/** 팝업채팅창과 동일한 닫기 아이콘 */
function CloseIcon({ className }: { className?: string }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <line x1="8.75" y1="0.749991" x2="0.81066" y2="8.68933" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="0.75" y1="-0.75" x2="11.9779" y2="-0.75" transform="matrix(0.707107 0.707107 0.707107 -0.707107 0.75 -0.310669)" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/** HTML 태그 제거 후 순수 텍스트만 반환 (이미지만 있는 경우 등 빈 문자열 가능) */
function stripHtmlToText(html: string | undefined): string {
  if (html == null || typeof html !== 'string') return ''
  const trimmed = html.trim()
  if (!trimmed) return ''
  try {
    const div = document.createElement('div')
    div.innerHTML = trimmed
    const text = (div.textContent ?? div.innerText ?? '').trim()
    return text
  } catch {
    return trimmed.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
  }
}

/** 본문 표시용 텍스트: 스트립 후 비어있으면 '텍스트 내용 없음' */
function bodyToDisplayText(raw: string | undefined): string {
  const text = stripHtmlToText(raw)
  return text === '' ? '텍스트 내용 없음' : text
}

/** 메일 본문 영역 (공통) - HTML 제거 후 순수 텍스트만 표시, 번역 있으면 원문보기 토글 */
function MailDetail({
  item,
  onClose,
  onBlock,
  onDelete
}: {
  item: MailListItem
  onClose?: () => void
  onBlock?: (uidl: string) => void
  onDelete?: (uidl: string) => void
}) {
  const scrollRef = useScrollbarVisibility<HTMLDivElement>()
  const hasTranslation = Boolean((item.bodyTranslation ?? '').trim())
  const [showOriginal, setShowOriginal] = useState(false)
  const displayBodyRaw = hasTranslation
    ? (showOriginal ? item.bodyOriginal : item.bodyTranslation)
    : (item.bodyOriginal ?? item.body)
  const displayBodyText = bodyToDisplayText(displayBodyRaw)
  return (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-[#282929] overflow-hidden select-text">
      <div ref={scrollRef} className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden p-4 space-y-4 select-text">
        {/* 상단: 왼쪽 원문보기 토글, 오른쪽 차단·삭제 */}
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {hasTranslation && (
              <label className="flex items-center gap-2 cursor-pointer select-none shrink-0">
                <span className="text-xs text-gray-600 dark:text-gray-400">원문보기</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showOriginal}
                  onClick={() => setShowOriginal((v) => !v)}
                  className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                    showOriginal
                      ? 'bg-primary border-primary'
                      : 'bg-gray-200 dark:bg-gray-600 border-gray-300 dark:border-gray-500'
                  }`}
                >
                  <span
                    className={`pointer-events-none absolute top-0.5 inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                      showOriginal ? 'translate-x-[18px]' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </label>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onBlock?.(item.id)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              차단
            </button>
            <button
              type="button"
              onClick={() => onDelete?.(item.id)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
            >
              삭제
            </button>
          </div>
        </div>
        <div>
          {/* 1행: 안전표시+언어+타이틀(좌), 보낸시간(우) / 2행: 이메일주소(좌), 닫기(모달일 때 우측) */}
          <div className="flex items-start justify-between gap-2 min-w-0">
            <div className="min-w-0 flex-1">
              <p className={`text-sm select-text break-words text-gray-800 dark:text-gray-200 ${item.isRead ? '' : 'font-medium'}`}>
                <span className={`text-xs font-medium select-text ${getSafetyTextStyle(item.safety)}`}>
                  {getSafetyLabel(item.safety)}{' '}
                </span>
                {getLanguageEmojiWithSpace(item.receivedLanguage)}
                {item.title}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-xs text-gray-500 dark:text-gray-400 select-text whitespace-nowrap">{item.receivedAt}</span>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-10 h-8 flex items-center justify-center text-gray-500 hover:text-primary rounded-sm transition-colors cursor-pointer select-none"
                  aria-label="닫기"
                >
                  <CloseIcon />
                </button>
              )}
            </div>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 select-text break-all">{item.from}</p>
        </div>
        <div className="border-t border-gray-100 dark:border-[#282929] pt-4 min-w-0 overflow-hidden">
          <p className="text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap break-words leading-relaxed select-text">
            {displayBodyText}
          </p>
        </div>
      </div>
    </div>
  )
}

const DRAG_THRESHOLD_PX = 4
const MAIL_LIST_RATIO_MIN = 0.15
const MAIL_LIST_RATIO_MAX = 0.5

export default function MailListPanel({ viewMode = 'full' }: MailListPanelProps) {
  const listScrollRef = useScrollbarVisibility<HTMLDivElement>()
  const { settings, update } = useSettingsContext()
  const { emails, loading, error } = useEmails()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  /** 분할모드에서 ENTER로 본문을 열기 전, 리스트에서만 이동/선택할 id */
  const [activeId, setActiveId] = useState<string | null>(null)
  /** 클릭/ENTER로 읽음으로 처리할 때 realtime 반영 전에도 스타일을 즉시 바꾸기 */
  const optimisticReadIdsRef = useRef<Set<string>>(new Set())
  const [optimisticReadVersion, setOptimisticReadVersion] = useState(0)
  const listItems = useMemo(() => {
    const sorted = [...emails].sort((a, b) => {
      const aRead = (a.status || '').toLowerCase() === 'read'
      const bRead = (b.status || '').toLowerCase() === 'read'
      if (aRead !== bRead) return aRead ? 1 : -1
      return 0
    })
    return sorted.map((email) => {
      const li = emailToListItem(email)
      const isOptimisticRead = optimisticReadIdsRef.current.has(li.id)
      return { ...li, isRead: li.isRead || isOptimisticRead }
    })
  }, [emails, optimisticReadVersion])
  const selectedEmail = emails.find((e) => e.uidl === selectedId) ?? null
  const selectedItem = selectedEmail ? emailToListItem(selectedEmail) : null
  const isSplit = viewMode === 'split'
  const highlightId = isSplit ? selectedId ?? activeId : selectedId

  const mailListRatio = settings.mailListRatio ?? 0.28
  const isMailListOpen = settings.mailListOpen ?? true
  const toggleMailListOpen = useCallback(() => {
    update('mailListOpen', !isMailListOpen)
  }, [update, isMailListOpen])

  const [isResizing, setIsResizing] = useState(false)
  const isResizingRef = useRef(false)
  const panelContainerRef = useRef<HTMLDivElement>(null)
  const hasActuallyDraggedRef = useRef(false)
  const handleDownPosRef = useRef<{ x: number } | null>(null)

  useEffect(() => {
    isResizingRef.current = isResizing
    if (isResizing) {
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    } else {
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
    return () => {
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [isResizing])

  const handleHandleMouseDown = useCallback((e: React.MouseEvent) => {
    hasActuallyDraggedRef.current = false
    handleDownPosRef.current = { x: e.clientX }
    setIsResizing(true)
  }, [])
  const handleResizeMouseUp = useCallback(() => {
    const hadSession = handleDownPosRef.current !== null
    const wasDrag = hasActuallyDraggedRef.current
    handleDownPosRef.current = null
    setIsResizing(false)
    if (hadSession && !wasDrag) toggleMailListOpen()
  }, [toggleMailListOpen])
  const handleResizeMouseMove = useCallback((e: MouseEvent) => {
    if (!isResizingRef.current) return
    const start = handleDownPosRef.current
    if (start && Math.abs(e.clientX - start.x) >= DRAG_THRESHOLD_PX) {
      hasActuallyDraggedRef.current = true
    }
    if (!hasActuallyDraggedRef.current) return
    const container = panelContainerRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    const newRatio = (e.clientX - rect.left) / rect.width
    const clamped = Math.max(MAIL_LIST_RATIO_MIN, Math.min(MAIL_LIST_RATIO_MAX, newRatio))
    if (!isMailListOpen) update('mailListOpen', true)
    update('mailListRatio', clamped)
  }, [update, isMailListOpen])

  useEffect(() => {
    window.addEventListener('mouseup', handleResizeMouseUp)
    window.addEventListener('mousemove', handleResizeMouseMove)
    return () => {
      window.removeEventListener('mouseup', handleResizeMouseUp)
      window.removeEventListener('mousemove', handleResizeMouseMove)
    }
  }, [handleResizeMouseUp, handleResizeMouseMove])

  const scrollToMail = useCallback(
    (uidl: string) => {
      const container = listScrollRef.current
      if (!container) return
      const escape = (window as unknown as { CSS?: { escape?: (s: string) => string } }).CSS?.escape
      const selector = escape ? `[data-mail-id="${escape(uidl)}"]` : `[data-mail-id="${uidl}"]`
      const el = container.querySelector(selector) as HTMLElement | null
      if (el) {
        requestAnimationFrame(() => {
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        })
      }
    },
    [listScrollRef]
  )

  const openDetail = useCallback(
    (uidl: string) => {
      setActiveId(uidl)
      setSelectedId(uidl)
      const email = emails.find((e) => e.uidl === uidl)
      if (email?.status === 'received') {
        optimisticReadIdsRef.current.add(uidl)
        setOptimisticReadVersion((v) => v + 1)
        void updateEmailStatus(uidl, 'read')
      }
    },
    [emails]
  )

  const closeDetail = useCallback(() => {
    setSelectedId(null)
  }, [])

  const handleCloseModal = useCallback(() => {
    closeDetail()
  }, [closeDetail])

  const handleBlock = useCallback((uidl: string) => {
    void updateEmailAction(uidl, 'block')
    if (isSplit) setSelectedId(null)
  }, [isSplit])

  const handleDelete = useCallback((uidl: string) => {
    void updateEmailAction(uidl, 'delete')
    if (isSplit) setSelectedId(null)
  }, [isSplit])

  // 분할모드: ESC로 상세 닫기, Enter로 열기. ArrowUp/Down은 선택 이동만 수행.
  useEffect(() => {
    const isInputFocused = () => {
      const el = document.activeElement
      if (!el) return false
      const tag = el.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return true
      return (el as HTMLElement).isContentEditable
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (isInputFocused()) return
      if (listItems.length === 0) return

      const key = e.key
      if (!['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(key)) return

      const currentId = isSplit ? (selectedId ?? activeId) : selectedId
      const currentIndex = currentId ? listItems.findIndex((it) => it.id === currentId) : -1
      const baseIndex = currentIndex >= 0 ? currentIndex : 0

      const moveIndex = (delta: number) => {
        const next = Math.max(0, Math.min(listItems.length - 1, baseIndex + delta))
        return listItems[next]?.id ?? null
      }

      if (key === 'ArrowDown') {
        e.preventDefault()
        const nextId = moveIndex(1)
        if (!nextId) return
        if (isSplit) {
          // 상세가 닫혀있으면 리스트 선택만 이동
          if (!selectedId) {
            setActiveId(nextId)
            scrollToMail(nextId)
          } else {
            // 상세가 열려있으면 상세도 함께 이동
            openDetail(nextId)
            scrollToMail(nextId)
          }
        } else {
          openDetail(nextId)
          scrollToMail(nextId)
        }
      } else if (key === 'ArrowUp') {
        e.preventDefault()
        const nextId = moveIndex(-1)
        if (!nextId) return
        if (isSplit) {
          if (!selectedId) {
            setActiveId(nextId)
            scrollToMail(nextId)
          } else {
            openDetail(nextId)
            scrollToMail(nextId)
          }
        } else {
          openDetail(nextId)
          scrollToMail(nextId)
        }
      } else if (key === 'Enter') {
        if (isSplit && !selectedId && activeId) {
          e.preventDefault()
          openDetail(activeId)
        }
      } else if (key === 'Escape') {
        if (isSplit && selectedId) {
          e.preventDefault()
          closeDetail()
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeId, closeDetail, isSplit, listItems, openDetail, scrollToMail, selectedId])

  // 분할모드에서 처음엔 첫 메일을 active로 잡아두기(단, 본문은 ENTER로 열기)
  useEffect(() => {
    if (!isSplit) return
    if (activeId) return
    if (listItems.length === 0) return
    setActiveId(listItems[0].id)
  }, [activeId, isSplit, listItems])

  return (
    <div className="flex flex-col h-full overflow-hidden bg-surface-bg relative">
      {/* 분할모드: 리스트만 표시, 클릭 시 모달 */}
      {isSplit && (
        <>
          <div
            ref={listScrollRef}
            className="flex-1 min-h-0 overflow-y-auto pl-4 pr-4 pb-4 pt-4 space-y-3"
          >
            {loading && (
              <div className="flex items-center justify-center py-12 text-gray-500 dark:text-gray-400 text-sm">
                로딩 중...
              </div>
            )}
            {error && (
              <div className="flex items-center justify-center py-12 text-red-500 dark:text-red-400 text-sm">
                오류: {error.message}
              </div>
            )}
            {!loading && !error && listItems.length === 0 && (
              <div className="flex items-center justify-center py-12 text-gray-500 dark:text-gray-400 text-sm">
                메일이 없습니다
              </div>
            )}
            {!loading && !error && listItems.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                data-mail-id={item.id}
                onClick={() => openDetail(item.id)}
                onKeyDown={(e) => e.key === 'Enter' && openDetail(item.id)}
                className={`relative rounded-[12px] shadow-[0_2px_8px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] transition-all cursor-pointer min-w-0 border border-gray-100 dark:border-[#282929] ${getSafetyCardStyle(item.safety)} ${
                  highlightId === item.id ? 'ring-2 ring-primary' : ''
                }`}
              >
                <div className={`px-4 py-3 flex flex-col gap-1 min-w-0 rounded-[10px] ${item.isRead ? 'opacity-40' : ''}`}>
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <p className={`text-sm text-gray-800 dark:text-gray-200 truncate min-w-0 ${item.isRead ? '' : 'font-medium'}`} title={item.title}>
                      {getLanguageEmojiWithSpace(item.receivedLanguage)}
                      {item.title}
                    </p>
                    <span className="text-xs text-gray-500 dark:text-gray-400 shrink-0 whitespace-nowrap">
                      {item.receivedAt}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate" title={item.from}>
                    {item.from}
                  </p>
                </div>
              </div>
            ))}
          </div>
          {selectedItem && (
            <div
              className="absolute inset-0 z-10 flex flex-col bg-white/20 dark:bg-[#0E0E0E]/95 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-label="메일 내용"
            >
              <div className="flex-1 min-h-0 p-4 flex flex-col">
                <MailDetail item={selectedItem} onClose={handleCloseModal} onBlock={handleBlock} onDelete={handleDelete} />
              </div>
            </div>
          )}
        </>
      )}

      {/* 전체모드: 왼쪽 리스트(비율) | 너비조절바 | 오른쪽 내용, 스크롤 각각, 너비·열림 dat 저장 */}
      {!isSplit && (
        <div ref={panelContainerRef} className="flex-1 min-h-0 flex overflow-hidden">
          <div
            className={`flex-shrink-0 flex flex-col overflow-hidden ${isResizing ? 'transition-none' : 'transition-[width,min-width] duration-300 ease-in-out'} ${isMailListOpen ? '' : 'min-w-0'}`}
            style={{
              width: isMailListOpen ? `${mailListRatio * 100}%` : 0,
              minWidth: isMailListOpen ? 200 : 0
            }}
          >
            <div
              ref={listScrollRef}
              className="flex-1 min-h-0 overflow-y-auto"
            >
              {/* pr-2: 선택 카드 ring-2가 잘리지 않도록 우측 여백 */}
              <div className="pl-4 pt-4 pb-4 pr-2 space-y-3">
                {loading && (
                  <div className="flex items-center justify-center py-12 text-gray-500 dark:text-gray-400 text-sm">
                    로딩 중...
                  </div>
                )}
                {error && (
                  <div className="flex items-center justify-center py-12 text-red-500 dark:text-red-400 text-sm">
                    오류: {error.message}
                  </div>
                )}
                {!loading && !error && listItems.length === 0 && (
                  <div className="flex items-center justify-center py-12 text-gray-500 dark:text-gray-400 text-sm">
                    메일이 없습니다
                  </div>
                )}
                {!loading && !error && listItems.map((item) => (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    data-mail-id={item.id}
                    onClick={() => openDetail(item.id)}
                    onKeyDown={(e) => e.key === 'Enter' && openDetail(item.id)}
                    className={`relative rounded-[12px] shadow-[0_2px_8px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] transition-all cursor-pointer min-w-0 border border-gray-100 dark:border-[#282929] ${getSafetyCardStyle(item.safety)} ${
                      highlightId === item.id ? 'ring-2 ring-primary' : ''
                    }`}
                  >
                    <div className={`px-4 py-3 flex flex-col gap-1 min-w-0 rounded-[10px] ${item.isRead ? 'opacity-40' : ''}`}>
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <p className={`text-sm text-gray-800 dark:text-gray-200 truncate min-w-0 ${item.isRead ? '' : 'font-medium'}`} title={item.title}>
                          {getLanguageEmojiWithSpace(item.receivedLanguage)}
                          {item.title}
                        </p>
                        <span className="text-xs text-gray-500 dark:text-gray-400 shrink-0 whitespace-nowrap">
                          {item.receivedAt}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate" title={item.from}>
                        {item.from}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          {/* 클릭: 리스트 토글, 드래그: 너비 조절 */}
          <div
            role="button"
            tabIndex={0}
            onMouseDown={handleHandleMouseDown}
            onKeyDown={(e) => e.key === 'Enter' && toggleMailListOpen()}
            className="w-4 min-w-4 flex-shrink-0 flex flex-col items-center justify-center cursor-col-resize bg-surface-bg transition-colors select-none"
            title={isMailListOpen ? '클릭: 리스트 접기, 드래그: 너비 조절' : '클릭: 리스트 펼치기'}
          >
            {isMailListOpen ? (
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-600 dark:text-gray-400 hover:text-primary transition-colors pointer-events-none">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            ) : (
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-600 dark:text-gray-400 hover:text-primary transition-colors pointer-events-none">
                <path d="M9 18l6-6-6-6" />
              </svg>
            )}
          </div>
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col pr-4 py-4 min-w-0">
              {selectedItem ? (
              <MailDetail item={selectedItem} onBlock={handleBlock} onDelete={handleDelete} />
            ) : (
              <div className="flex-1 min-h-0" />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
