import { useState, useRef, useEffect, useCallback, forwardRef } from 'react'

type InputMode = 'quick' | 'chat'

export interface AttachmentItem {
  id: string
  file: File | Blob
  name: string
  isImage: boolean
}

interface BottomBarProps {
  viewMode: 'split' | 'full'
  onModeToggle: () => void
  onSettingsClick?: () => void
  onQuickCommand: (cmd: string) => void
  onSendChatMessage?: (content: string) => void
  onSendWithAttachments?: (content: string, files: (File | Blob)[]) => Promise<void>
  quickCommand: string
  setQuickCommand: (v: string) => void
  chatOpen?: boolean
  settingsActive?: boolean
  attachments?: AttachmentItem[]
  onAddAttachments?: (files: File[]) => void
  onRemoveAttachment?: (id: string) => void
  onClearAttachments?: () => void
  voiceMonitoringEnabled?: boolean
  isVoiceRecording?: boolean
  onRecordPress?: () => void
  onRecordStop?: () => void
  onVoiceMonitoringOn?: () => void
  onVoiceMonitoringOff?: () => void
}

const MIN_TEXTAREA_HEIGHT = 38

function AttachmentPreview({
  item,
  onRemove,
}: {
  item: AttachmentItem
  onRemove?: () => void
}) {
  if (item.isImage) {
    return <AttachmentImagePreview blob={item.file} onRemove={onRemove} />
  }
  const ext = item.name.split('.').pop()?.toLowerCase() ?? ''
  return (
    <div className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-[#282929] shrink-0">
      <button
        type="button"
        onClick={onRemove}
        className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400 shrink-0"
        title="제거"
      >
        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
      <FileIconByExt ext={ext} />
      <span className="text-sm text-gray-800 dark:text-gray-200 truncate max-w-[120px]" title={item.name}>
        {item.name}
      </span>
    </div>
  )
}

function FileIconByExt({ ext }: { ext: string }) {
  const cls = 'w-5 h-5 shrink-0 text-gray-500 dark:text-gray-400'
  if (ext === 'pdf')
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zm-1 2l5 5h-5V4zM8.5 13H10v4H8.5v-4zm3 0h1.5c.83 0 1.5.67 1.5 1.5v1c0 .83-.67 1.5-1.5 1.5h-1.5v-4zm0 2.5v1h1c.28 0 .5-.22.5-.5v-1c0-.28-.22-.5-.5-.5h-1zm3.5-2.5h2.5c.83 0 1.5.67 1.5 1.5v1c0 .83-.67 1.5-1.5 1.5H15v-4zm0 2.5v1h2v-1h-2z" />
      </svg>
    )
  if (ext === 'csv' || ext === 'xlsx')
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zm-1 2l5 5h-5V4zM8 13h2v2H8v-2zm4 0h2v2h-2v-2zm-4 3h2v2H8v-2zm4 0h2v2h-2v-2z" />
      </svg>
    )
  if (ext === 'json')
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="currentColor">
        <path d="M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2zm2 4v2h2V7H7zm4 0v2h2V7h-2zm4 0v2h2V7h-2zm-8 4v2h2v-2H7zm4 0v2h2v-2h-2zm4 0v2h2v-2h-2z" />
      </svg>
    )
  return (
    <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <path d="M14 2v6h6M12 18v-6M9 15h6" />
    </svg>
  )
}

function AttachmentImagePreview({ blob, onRemove }: { blob: Blob; onRemove?: () => void }) {
  const [dataUrl, setDataUrl] = useState<string>('')
  useEffect(() => {
    const reader = new FileReader()
    reader.onload = () => setDataUrl(reader.result as string)
    reader.onerror = () => setDataUrl('')
    reader.readAsDataURL(blob)
    return () => { setDataUrl('') }
  }, [blob])
  return (
    <div className="flex items-start gap-2 p-2 rounded-lg bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-[#282929] shrink-0">
      <button
        type="button"
        onClick={onRemove}
        className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400 shrink-0"
        title="제거"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
      {dataUrl ? (
        <img
          src={dataUrl}
          alt="미리보기"
          className="h-16 w-auto object-contain rounded border border-gray-200 dark:border-[#282929]"
        />
      ) : (
        <div className="h-16 w-12 flex items-center justify-center rounded border border-gray-200 dark:border-[#282929] bg-gray-100 dark:bg-gray-700 text-gray-400 text-xs">
          ...
        </div>
      )}
    </div>
  )
}

const MAX_TEXTAREA_HEIGHT = 120
const AUTO_MESSAGE_MODE_CHARS = 50

const BottomBar = forwardRef<HTMLTextAreaElement, BottomBarProps>(function BottomBar({
  viewMode,
  onModeToggle,
  onSettingsClick,
  quickCommand,
  setQuickCommand,
  onQuickCommand,
  onSendChatMessage,
  onSendWithAttachments,
  chatOpen = false,
  settingsActive = false,
  attachments = [],
  onAddAttachments,
  onRemoveAttachment,
  onClearAttachments,
  voiceMonitoringEnabled = false,
  isVoiceRecording = false,
  onRecordPress,
  onRecordStop,
  onVoiceMonitoringOn,
  onVoiceMonitoringOff,
}, ref) {
  const [inputMode, setInputMode] = useState<InputMode>('chat')
  const [messageHistory, setMessageHistory] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState(-1)
  const [showTooltip, setShowTooltip] = useState(true)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const setRefs = useCallback(
    (el: HTMLTextAreaElement | null) => {
      ;(textareaRef as React.MutableRefObject<HTMLTextAreaElement | null>).current = el
      if (typeof ref === 'function') ref(el)
      else if (ref) (ref as React.MutableRefObject<HTMLTextAreaElement | null>).current = el
    },
    [ref]
  )

  useEffect(() => {
    if (chatOpen) setInputMode('chat')
  }, [chatOpen])

  const fileInputRef = useRef<HTMLInputElement>(null)
  const clickTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (attachments.length > 0) setInputMode('chat')
  }, [attachments.length])

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = '0'
    el.style.height = `${Math.min(Math.max(el.scrollHeight, MIN_TEXTAREA_HEIGHT), MAX_TEXTAREA_HEIGHT)}px`
  }, [])

  useEffect(() => {
    adjustHeight()
  }, [quickCommand, adjustHeight])

  useEffect(() => {
    if (quickCommand.length >= AUTO_MESSAGE_MODE_CHARS) {
      setInputMode('chat')
    }
  }, [quickCommand.length])

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    const check = () => {
      const overflows = el.scrollHeight > el.clientHeight
      setShowTooltip(!overflows)
    }
    const raf = requestAnimationFrame(check)
    return () => cancelAnimationFrame(raf)
  }, [quickCommand])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault()
      setInputMode((m) => (m === 'quick' ? 'chat' : 'quick'))
      return
    }
    if (e.key === 'ArrowUp' && messageHistory.length > 0 && !quickCommand.trim()) {
      const selStart = (e.target as HTMLTextAreaElement).selectionStart
      if (selStart === 0) {
        e.preventDefault()
        const nextIndex = historyIndex <= 0 ? messageHistory.length - 1 : historyIndex - 1
        setHistoryIndex(nextIndex)
        setQuickCommand(messageHistory[nextIndex] ?? '')
      }
      return
    }
    if (e.key === 'ArrowDown' && messageHistory.length > 0 && historyIndex >= 0) {
      e.preventDefault()
      const nextIndex = historyIndex >= messageHistory.length - 1 ? -1 : historyIndex + 1
      setHistoryIndex(nextIndex)
      setQuickCommand(nextIndex < 0 ? '' : (messageHistory[nextIndex] ?? ''))
      return
    }
    setHistoryIndex(-1)
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      const text = quickCommand.trim()
      if (attachments.length > 0 && onSendWithAttachments) {
        setMessageHistory((hist) => {
          const t = text || '첨부파일'
          const next = hist[hist.length - 1] === t ? hist : [...hist, t]
          return next.slice(-50)
        })
        setHistoryIndex(-1)
        onSendWithAttachments(text || '첨부파일', attachments.map((a) => a.file))
        setQuickCommand('')
        onClearAttachments?.()
        return
      }
      if (!text) return
      setMessageHistory((prev) => {
        const next = prev[prev.length - 1] === text ? prev : [...prev, text]
        return next.slice(-50)
      })
      setHistoryIndex(-1)
      if (inputMode === 'chat') {
        onSendChatMessage?.(text)
      } else {
        onQuickCommand?.(text)
      }
      setQuickCommand('')
      return
    }
  }

  return (
    <div className="min-h-[55px] py-2 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-[#282929] grid grid-cols-[1fr_1.5fr] items-center px-4 gap-4 shrink-0 rounded-b-xl">
      {/* 좌측 컨테이너: 설정버튼 + 모드변경 버튼 (40%) */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          onClick={onSettingsClick}
          className={`p-2 rounded-lg transition-colors ${settingsActive ? 'text-primary dark:text-[#F97E32]' : 'text-[#727272] hover:text-primary'}`}
          title="설정"
        >
          <svg className="icon-fixed-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
        <button
          onClick={onModeToggle}
          className="p-2 text-[#727272] hover:text-primary rounded-lg transition-colors"
          title={viewMode === 'split' ? '분할모드 (전체모드로 변경)' : '전체모드 (분할모드로 변경)'}
        >
          {viewMode === 'split' ? (
            <svg className="icon-fixed-20" viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor" strokeWidth="2">
              <rect x="1" y="1" width="21" height="21" rx="3" />
              <line x1="11.5" y1="1" x2="11.5" y2="22" strokeLinecap="round" />
            </svg>
          ) : (
            <svg className="icon-fixed-20" viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M19.2061 0.00488281C21.3194 0.112115 23 1.85996 23 4V19L22.9951 19.2061C22.8913 21.2512 21.2512 22.8913 19.2061 22.9951L19 23H4C1.85996 23 0.112115 21.3194 0.00488281 19.2061L0 19V4C2.25493e-07 1.79086 1.79086 4.0266e-08 4 0H19L19.2061 0.00488281ZM4 2C2.89543 2 2 2.89543 2 4V19C2 20.1046 2.89543 21 4 21H19C20.1046 21 21 20.1046 21 19V4C21 2.89543 20.1046 2 19 2H4ZM18 9C19.1046 9 20 9.89543 20 11V18C20 19.1046 19.1046 20 18 20H11C9.89543 20 9 19.1046 9 18V11C9 9.89543 9.89543 9 11 9H18ZM11 10.5C10.7239 10.5 10.5 10.7239 10.5 11V18C10.5 18.2761 10.7239 18.5 11 18.5H18C18.2761 18.5 18.5 18.2761 18.5 18V11C18.5 10.7239 18.2761 10.5 18 10.5H11Z" fill="currentColor" />
            </svg>
          )}
        </button>
      </div>
      {/* 우측 컨테이너: 마이크버튼 + 첨부버튼 + 입력창 */}
      <div className="min-w-0 flex items-center gap-2 overflow-visible">
        <button
          type="button"
          onClick={() => {
            if (clickTimeoutRef.current) return
            if (!voiceMonitoringEnabled) {
              onVoiceMonitoringOn?.()
              return
            }
            clickTimeoutRef.current = window.setTimeout(() => {
              clickTimeoutRef.current = null
              isVoiceRecording ? onRecordStop?.() : onRecordPress?.()
            }, 200)
          }}
          onDoubleClick={() => {
            if (clickTimeoutRef.current) {
              clearTimeout(clickTimeoutRef.current)
              clickTimeoutRef.current = null
            }
            if (voiceMonitoringEnabled) {
              if (isVoiceRecording) onRecordStop?.()
              onVoiceMonitoringOff?.()
            }
          }}
          className={`p-2 rounded-lg transition-colors shrink-0 bg-transparent ${isVoiceRecording ? 'text-orange-500' : 'text-[#727272]'} hover:text-orange-500`}
          title={
            !voiceMonitoringEnabled
              ? '음성 입력 켜기'
              : isVoiceRecording
                ? '녹음 중지 (더블클릭: 녹음 중지 후 끄기)'
                : '녹음 (더블클릭: 끄기)'
          }
        >
          {voiceMonitoringEnabled ? (
            <svg width="18" height="22" viewBox="0 0 18 22" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
              <path d="M16.75 9C17.1642 9 17.5 9.33579 17.5 9.75C17.5 14.3298 13.9813 18.0853 9.5 18.4658V20.75C9.5 21.1642 9.16421 21.5 8.75 21.5C8.33579 21.5 8 21.1642 8 20.75V18.4658C3.5187 18.0853 0 14.3298 0 9.75C0 9.33579 0.335786 9 0.75 9C1.16421 9 1.5 9.33579 1.5 9.75C1.5 13.7541 4.74594 17 8.75 17C12.7541 17 16 13.7541 16 9.75C16 9.33579 16.3358 9 16.75 9ZM8.75 0C11.3734 0 13.5 2.12665 13.5 4.75V9.75C13.5 12.3734 11.3734 14.5 8.75 14.5C6.12665 14.5 4 12.3734 4 9.75V4.75C4 2.12665 6.12665 0 8.75 0ZM8.75 1.5C6.95507 1.5 5.5 2.95507 5.5 4.75V9.75C5.5 11.5449 6.95507 13 8.75 13C10.5449 13 12 11.5449 12 9.75V4.75C12 2.95507 10.5449 1.5 8.75 1.5Z" fill="currentColor" />
            </svg>
          ) : (
            <svg width="18" height="22" viewBox="0 0 18 22" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
              <path d="M16.75 9C17.1642 9 17.5 9.33579 17.5 9.75C17.5 14.3298 13.9813 18.0853 9.5 18.4658V20.75C9.5 21.1642 9.16421 21.5 8.75 21.5C8.33579 21.5 8 21.1642 8 20.75V18.4668C6.80422 18.3649 5.67721 18.0233 4.66699 17.4893L5.78906 16.3672C6.69337 16.7725 7.69488 17 8.75 17C12.7541 17 16 13.7541 16 9.75C16 9.33579 16.3358 9 16.75 9ZM16.0059 2.28027C16.2987 1.98746 16.7735 1.98746 17.0664 2.28027C17.3593 2.57315 17.3592 3.04792 17.0664 3.34082L2.12793 18.2803C1.83504 18.5732 1.3593 18.5732 1.06641 18.2803C0.773701 17.9875 0.773914 17.5126 1.06641 17.2197L16.0059 2.28027ZM0.75 9C1.16421 9 1.5 9.33579 1.5 9.75C1.5 11.2402 1.94972 12.6254 2.7207 13.7773L1.64453 14.8535C0.610754 13.4168 0 11.6552 0 9.75C0 9.33579 0.335786 9 0.75 9ZM13.5 9.75C13.5 12.3734 11.3734 14.5 8.75 14.5C8.41034 14.5 8.07923 14.4633 7.75977 14.3955L9.18555 12.9697C10.6319 12.7759 11.7759 11.6319 11.9697 10.1855L13.5 8.65625V9.75ZM8.75 0C10.8469 0 12.6251 1.35912 13.2549 3.24414L11.9902 4.50879C11.8668 2.82654 10.4638 1.5 8.75 1.5C6.95507 1.5 5.5 2.95507 5.5 4.75V9.75C5.5 10.1244 5.56418 10.4837 5.68066 10.8184L4.54297 11.9551C4.19681 11.296 4 10.5461 4 9.75V4.75C4 2.12665 6.12665 0 8.75 0Z" fill="currentColor" />
            </svg>
          )}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          multiple
          accept="*"
          onChange={(e) => {
            const files = e.target.files ? Array.from(e.target.files) : []
            onAddAttachments?.(files)
            e.target.value = ''
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="p-2 text-[#727272] hover:text-primary rounded-lg transition-colors shrink-0"
          title="파일 첨부"
        >
          <svg className="icon-fixed-20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
        </button>
        <div className="relative flex-1 min-w-0 flex flex-col min-h-[38px]">
          <div className="relative flex flex-col min-h-[38px] rounded-lg bg-gray-50 dark:bg-gray-700/50 border border-gray-200 dark:border-[#282929]">
          <button
            type="button"
            onClick={() => setInputMode((m) => (m === 'quick' ? 'chat' : 'quick'))}
            className="absolute left-2 top-2 p-1.5 text-[#727272] hover:text-primary transition-colors z-10"
            title={inputMode === 'quick' ? '채팅 모드로 전환' : '퀵메시지 모드로 전환'}
          >
            {inputMode === 'quick' ? (
              <svg className="icon-fixed-20" viewBox="0 0 21 21" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M15.625 0C18.5 4.89632e-07 20.833 2.32292 20.833 5.1875V12.458C20.833 15.3226 18.5 17.6455 15.625 17.6455H14.0625C13.7396 17.6455 13.4274 17.8022 13.2295 18.0625L11.667 20.1357C10.9796 21.0522 9.8545 21.052 9.16699 20.1357L7.60449 18.0625C7.42741 17.8333 7.05176 17.6455 6.77051 17.6455H5.20801C2.33316 17.6453 0 15.3225 0 12.458V5.1875C0 2.32302 2.33316 0.000175341 5.20801 0H15.625ZM9.61621 4C9.34902 4 9.13036 4.17505 9.0332 4.4248L7.0166 10.4932C6.94373 10.7429 7.11452 10.9932 7.35742 10.9932H10.126C10.2717 10.9932 10.3933 11.1431 10.3447 11.293L9.42188 15.6885C9.3733 15.9382 9.68922 16.1129 9.83496 15.9131L14.9355 9.41992C15.0813 9.24509 14.9599 8.99512 14.7656 8.99512H12.0449C11.8507 8.99495 11.729 8.76991 11.8262 8.62012L14.2314 4.57422C14.3769 4.3245 14.2064 4 13.915 4H9.61621Z" fill="currentColor" />
              </svg>
            ) : (
              <svg className="icon-fixed-20" viewBox="0 0 21 21" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M15.625 0H5.20833C2.33333 0 0 2.32292 0 5.1875V11.4167V12.4583C0 15.3229 2.33333 17.6458 5.20833 17.6458H6.77083C7.05208 17.6458 7.42708 17.8333 7.60417 18.0625L9.16667 20.1354C9.85417 21.0521 10.9792 21.0521 11.6667 20.1354L13.2292 18.0625C13.4271 17.8021 13.7396 17.6458 14.0625 17.6458H15.625C18.5 17.6458 20.8333 15.3229 20.8333 12.4583V5.1875C20.8333 2.32292 18.5 0 15.625 0ZM11.4583 12.2396H5.20833C4.78125 12.2396 4.42708 11.8854 4.42708 11.4583C4.42708 11.0312 4.78125 10.6771 5.20833 10.6771H11.4583C11.8854 10.6771 12.2396 11.0312 12.2396 11.4583C12.2396 11.8854 11.8854 12.2396 11.4583 12.2396ZM15.625 7.03125H5.20833C4.78125 7.03125 4.42708 6.67708 4.42708 6.25C4.42708 5.82292 4.78125 5.46875 5.20833 5.46875H15.625C16.0521 5.46875 16.4063 5.82292 16.4063 6.25C16.4063 6.67708 16.0521 7.03125 15.625 7.03125Z" fill="currentColor" />
              </svg>
            )}
          </button>
          <textarea
            ref={setRefs}
            placeholder={inputMode === 'quick' ? '빠른 명령을 입력하세요...' : '메시지를 입력하세요...'}
            value={quickCommand}
            onChange={(e) => setQuickCommand(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            className="w-full flex-1 min-h-[38px] max-h-[120px] pl-12 pr-3 pt-2 pb-7 text-sm border-0 rounded-lg focus:outline-none focus:ring-0 resize-none overflow-y-auto bg-transparent"
          />
          {showTooltip && (
            <span className="absolute bottom-2 right-3 text-fixed-xs text-[#0F0F0F] dark:text-gray-300 pointer-events-none">
              SHIFT+⏎ 줄바꿈
            </span>
          )}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 px-2 pb-2 pt-1 shrink-0">
              {attachments.map((item) => (
                <AttachmentPreview
                  key={item.id}
                  item={item}
                  onRemove={() => onRemoveAttachment?.(item.id)}
                />
              ))}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  )
})

export default BottomBar
