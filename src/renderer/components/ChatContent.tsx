import { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react'
import { useScrollbarVisibility } from '../hooks/useScrollbarVisibility'

export interface ChatMessage {
  id: string
  isUser: boolean
  content: string
  time: string
  read?: boolean
  isThought?: boolean
  isError?: boolean
  isTypingPlaceholder?: boolean
  usedModel?: string | null
  totalTokens?: number | null
  /** DB created_at (오래된 메시지 추가 로드용) */
  created_at?: string
}

const CHAT_MESSAGES: ChatMessage[] = [
  { id: '1', isUser: true, content: '하나의 오픈클로 서버에 여러 전문 분야가 다른 봇을 만들어서 soul.md는 공통으로 사용하고 메모리는 분리되어있는 구조가 가능해?', time: '22:33', read: true },
  { id: '2', isUser: false, content: '네, 사용자님! 하나의 오픈클로 서버에서 여러 전문 봇(에이전트)을 운영하면서 SOUL.md(정체성/원칙)는 공통으로 사용하고 MEMORY.md(개별 기억)는 완전히 분리하는 구조는 기술적으로 충분히 가능하며, 매우 효율적인 방식입니다. ✨\n\n에이전트 격리 구조\n1. 에이전트별 독립 워크스페이스 구축: openclaw agents add로 각 분야별 에이전트 생성\n2. SOUL.md 공동화(심볼릭 링크 활용): 마스터 SOUL.md에 심볼릭 링크 연결', time: '22:33' },
  { id: '3', isUser: true, content: '추가 개발 문서나 가이드가 있을까요?', time: '22:35', read: true },
  { id: '4', isUser: false, content: '공식 문서와 샘플 프로젝트가 저장소에 포함되어 있습니다. README를 참고해 주세요.', time: '22:35' },
  { id: '5', isUser: true, content: '감사합니다!', time: '22:36', read: true },
  { id: '6', isUser: false, content: '도움이 되었다니 기쁩니다. 다른 질문 있으시면 언제든지 말씀해 주세요.', time: '22:36' },
  { id: '7', isUser: true, content: '이번 주 회의 일정 확인해줘', time: '22:40', read: true },
]

/** 6개 말풍선 높이 (추정 ~70px * 6) */
const SCROLL_TO_BOTTOM_THRESHOLD_PX = 420
const AT_TOP_THRESHOLD_PX = 50

interface ChatContentProps {
  messages?: ChatMessage[]
  isAiTyping?: boolean
  loadingMore?: boolean
  hasMore?: boolean
  onLoadMoreOlder?: () => void
  className?: string
}

export default function ChatContent({ messages = CHAT_MESSAGES, isAiTyping = false, loadingMore = false, hasMore = true, onLoadMoreOlder, className = '' }: ChatContentProps) {
  const scrollRef = useScrollbarVisibility<HTMLDivElement>()
  const lastMessageRef = useRef<HTMLDivElement | null>(null)
  const [placeholderElapsed, setPlaceholderElapsed] = useState(0)
  const [atTop, setAtTop] = useState(false)
  const [showScrollToBottom, setShowScrollToBottom] = useState(false)
  const loadMoreScrollRef = useRef<{ height: number; top: number } | null>(null)
  const atBottomRef = useRef(true)
  const prevMessageCountRef = useRef(messages.length)

  const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null
  const lastIsUser = lastMsg?.isUser ?? false
  const showPlaceholder = isAiTyping && lastIsUser

  const handleLoadMoreClick = useCallback(() => {
    const el = scrollRef.current
    if (!el || !onLoadMoreOlder) return
    loadMoreScrollRef.current = { height: el.scrollHeight, top: el.scrollTop }
    onLoadMoreOlder()
  }, [onLoadMoreOlder, scrollRef])

  const scrollToBottom = useCallback(() => {
    lastMessageRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
    setShowScrollToBottom(false)
  }, [])

  useEffect(() => {
    if (!showPlaceholder) {
      setPlaceholderElapsed(0)
      return
    }
    setPlaceholderElapsed(0)
    const t = setInterval(() => setPlaceholderElapsed((s) => s + 1), 1000)
    return () => clearInterval(t)
  }, [showPlaceholder])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = el
      setAtTop(scrollTop < AT_TOP_THRESHOLD_PX)
      const distFromBottom = scrollHeight - scrollTop - clientHeight
      // 맨 아래 여부는 아주 작은 오차만 허용
      atBottomRef.current = distFromBottom <= 4
      if (distFromBottom > SCROLL_TO_BOTTOM_THRESHOLD_PX) {
        setShowScrollToBottom(true)
      } else {
        setShowScrollToBottom(false)
      }
    }
    onScroll()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [messages.length, scrollRef])

  useEffect(() => {
    const lastEl = lastMessageRef.current
    const container = scrollRef.current
    if (!lastEl || !container || !showScrollToBottom) return
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setShowScrollToBottom(false)
      },
      { root: container, rootMargin: '0px', threshold: 0 }
    )
    obs.observe(lastEl)
    return () => obs.disconnect()
  }, [messages.length, isAiTyping, placeholderElapsed, showScrollToBottom, scrollRef])

  useLayoutEffect(() => {
    if (!loadingMore && loadMoreScrollRef.current && scrollRef.current) {
      const el = scrollRef.current
      const prev = loadMoreScrollRef.current
      loadMoreScrollRef.current = null
      el.scrollTop = prev.top + (el.scrollHeight - prev.height)
    }
  }, [loadingMore, messages.length, scrollRef])

  /** 새 메시지가 추가됐고, 직전에 맨 아래를 보고 있었을 때만 자동 스크롤 */
  useEffect(() => {
    const prevCount = prevMessageCountRef.current
    const nextCount = messages.length
    prevMessageCountRef.current = nextCount
    // 새 메시지가 추가되지 않았으면 아무 것도 하지 않음
    if (nextCount <= prevCount) return
    // 사용자가 맨 아래를 보고 있지 않았다면 자동 스크롤하지 않음
    if (!atBottomRef.current) return
    const target = lastMessageRef.current
    const container = scrollRef.current
    if (!target || !container) return
    requestAnimationFrame(() => {
      const bubbleHeight = target.offsetHeight
      const containerHeight = container.clientHeight
      if (bubbleHeight > containerHeight) {
        target.scrollIntoView({ block: 'start', behavior: 'smooth' })
      } else {
        target.scrollIntoView({ block: 'end', behavior: 'smooth' })
      }
    })
  }, [messages.length, messages])

  /** 사용자 메시지 발송 시 무조건 맨 아래로 스크롤 */
  useEffect(() => {
    const last = messages.length > 0 ? messages[messages.length - 1] : null
    if (!last?.isUser) return
    setShowScrollToBottom(false)
    requestAnimationFrame(() => {
      lastMessageRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
    })
  }, [messages])

  const lastId = messages.length > 0 ? messages[messages.length - 1].id : null
  const showLoadMoreBtn = atTop && hasMore && !!onLoadMoreOlder && !loadingMore

  return (
    <div ref={scrollRef} className={`relative flex-1 overflow-y-auto p-4 space-y-4 bg-surface-bg ${className}`}>
      {showLoadMoreBtn && (
        <div className="flex justify-center py-3 sticky top-0 z-10 -mt-4 pt-4">
          <button
            type="button"
            onClick={handleLoadMoreClick}
            className="px-3 py-1.5 rounded-full text-xs text-[#282828] dark:text-gray-200 hover:text-white bg-white/50 dark:bg-gray-800/50 hover:bg-primary dark:hover:bg-primary transition-colors"
          >
            메시지 불러오기
          </button>
        </div>
      )}
      {loadingMore && (
        <div className="flex justify-center py-3 -mt-4">
          <span className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {messages.map((msg) =>
        msg.isUser ? (
          <div
            key={msg.id}
            ref={lastId === msg.id ? lastMessageRef : undefined}
            className="flex justify-end min-w-0"
          >
            <div className="max-w-[85%] min-w-0 bg-primary text-white rounded-2xl rounded-tr-sm px-4 py-3 overflow-hidden">
              <p className="chat-bubble-text whitespace-pre-line select-text">{msg.content}</p>
              <p className="text-xs opacity-80 mt-1">{msg.time} {msg.read ? '✓' : ''}</p>
            </div>
          </div>
        ) : (
          <div
            key={msg.id}
            ref={lastId === msg.id ? lastMessageRef : undefined}
            className="flex justify-start min-w-0"
          >
            <div
              className={`max-w-[85%] min-w-0 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm border overflow-hidden ${
                msg.isThought
                  ? 'bg-amber-50/80 dark:bg-amber-900/30 border-amber-200 dark:border-amber-700 text-amber-900 dark:text-amber-100'
                  : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-[#282929]'
              }`}
            >
              {msg.isThought && (
                <span className="text-[10px] text-amber-600 font-medium mb-1 block">💭 추론</span>
              )}
              {msg.isError && (
                <span className="text-[10px] text-red-600 dark:text-red-400 font-medium mb-1 block">실패</span>
              )}
              {msg.isTypingPlaceholder ? (
                <div className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin shrink-0" />
                  <p className="chat-bubble-text text-[#282828] dark:text-gray-200">{msg.content}</p>
                </div>
              ) : (
                <p className={`chat-bubble-text leading-relaxed whitespace-pre-line select-text ${msg.isError ? 'text-red-600 dark:text-red-400' : 'text-[#282828] dark:text-gray-200'}`}>{msg.content}</p>
              )}
              <div className="flex items-center justify-between gap-2 mt-2">
                {(msg.usedModel || msg.totalTokens != null) && (
                  <p className="text-[8px] text-gray-400 shrink-0">
                    {[msg.usedModel, msg.totalTokens != null ? `${msg.totalTokens} tokens` : null]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
                <p className="text-xs text-gray-500">{msg.time}</p>
              </div>
            </div>
          </div>
        )
      )}
      {showPlaceholder && (
        <div ref={lastMessageRef} className="flex justify-start min-w-0">
          <div className="max-w-[85%] min-w-0 bg-white dark:bg-gray-800 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm border border-gray-100 dark:border-[#282929] overflow-hidden">
            <p className="chat-bubble-text text-[#282828] dark:text-gray-200 text-gray-500 dark:text-gray-400">처리중...{placeholderElapsed}초</p>
          </div>
        </div>
      )}
      {showScrollToBottom && (
        <div className="sticky bottom-4 flex justify-center z-10 pt-4">
          <button
            type="button"
            onClick={scrollToBottom}
            className="px-4 py-2 rounded-full text-xs text-[#282828] dark:text-gray-200 hover:text-white bg-white/50 dark:bg-gray-800/50 hover:bg-primary dark:hover:bg-primary transition-colors"
          >
            최신글 보기
          </button>
        </div>
      )}
    </div>
  )
}

export { CHAT_MESSAGES }
