import { useState, useEffect, useCallback, useRef } from 'react'
import ChatContent from './ChatContent'
import type { ChatMessage } from './ChatContent'

interface ChatPopupProps {
  isOpen: boolean
  onClose: () => void
  onOpen?: () => void
  messages: ChatMessage[]
  loadingMore?: boolean
  hasMore?: boolean
  onLoadMoreOlder?: () => void
  isAiTyping?: boolean
}

const POPUP_WIDTH = 420
const POPUP_HEIGHT = 560
const PADDING = 16
const MIN_WIDTH = 320
const MIN_HEIGHT = 400
const MAX_WIDTH = 900
const MAX_HEIGHT = 800

export default function ChatPopup({ isOpen, onClose, onOpen, messages, loadingMore, hasMore, onLoadMoreOlder, isAiTyping }: ChatPopupProps) {
  const [position, setPosition] = useState({ x: 0, y: 0 })
  const [size, setSize] = useState({ w: POPUP_WIDTH, h: POPUP_HEIGHT })
  const [isDragging, setIsDragging] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0, posX: 0, posY: 0 })
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, w: 0, h: 0 })
  const wasOpenRef = useRef(false)

  useEffect(() => {
    const wasOpen = wasOpenRef.current
    if (isOpen && !wasOpen) {
      setPosition({
        x: window.innerWidth - size.w - PADDING,
        y: window.innerHeight - size.h - PADDING,
      })
      onOpen?.()
    }
    wasOpenRef.current = isOpen
  }, [isOpen, onOpen])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const handleDragStart = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    setIsDragging(true)
    setDragStart({ x: e.clientX, y: e.clientY, posX: position.x, posY: position.y })
  }, [position])

  useEffect(() => {
    if (!isDragging) return
    const handleMove = (e: MouseEvent) => {
      setPosition((_prev) => {
        const w = size.w
        const h = size.h
        return {
          x: Math.max(0, Math.min(window.innerWidth - w, dragStart.posX + e.clientX - dragStart.x)),
          y: Math.max(0, Math.min(window.innerHeight - h, dragStart.posY + e.clientY - dragStart.y)),
        }
      })
    }
    const handleUp = () => setIsDragging(false)
    document.addEventListener('mousemove', handleMove)
    document.addEventListener('mouseup', handleUp)
    return () => {
      document.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseup', handleUp)
    }
  }, [isDragging, dragStart, size.w, size.h])

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsResizing(true)
    setResizeStart({ x: e.clientX, y: e.clientY, w: size.w, h: size.h })
  }, [size])

  useEffect(() => {
    if (!isResizing) return
    const handleMove = (e: MouseEvent) => {
      const dx = e.clientX - resizeStart.x
      const dy = e.clientY - resizeStart.y
      setSize({
        w: Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, resizeStart.w + dx)),
        h: Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, resizeStart.h + dy)),
      })
    }
    const handleUp = () => setIsResizing(false)
    document.addEventListener('mousemove', handleMove)
    document.addEventListener('mouseup', handleUp)
    return () => {
      document.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseup', handleUp)
    }
  }, [isResizing, resizeStart])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      <div
        className="fixed bg-white dark:bg-surface-bg rounded-lg shadow-2xl border border-gray-200 dark:border-[#282929] flex flex-col overflow-hidden pointer-events-auto"
        style={{
          left: position.x,
          top: position.y,
          width: size.w,
          height: size.h,
        }}
      >
        <div
          className="h-8 min-h-8 border-b border-gray-200 dark:border-[#282929] flex items-center justify-between shrink-0 cursor-move select-none pl-3 pr-1"
          onMouseDown={handleDragStart}
        >
          <div className="flex items-center text-gray-500">
            <svg className="w-5 h-5" viewBox="0 0 21 21" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M15.625 0H5.20833C2.33333 0 0 2.32292 0 5.1875V11.4167V12.4583C0 15.3229 2.33333 17.6458 5.20833 17.6458H6.77083C7.05208 17.6458 7.42708 17.8333 7.60417 18.0625L9.16667 20.1354C9.85417 21.0521 10.9792 21.0521 11.6667 20.1354L13.2292 18.0625C13.4271 17.8021 13.7396 17.6458 14.0625 17.6458H15.625C18.5 17.6458 20.8333 15.3229 20.8333 12.4583V5.1875C20.8333 2.32292 18.5 0 15.625 0ZM11.4583 12.2396H5.20833C4.78125 12.2396 4.42708 11.8854 4.42708 11.4583C4.42708 11.0312 4.78125 10.6771 5.20833 10.6771H11.4583C11.8854 10.6771 12.2396 11.0312 12.2396 11.4583C12.2396 11.8854 11.8854 12.2396 11.4583 12.2396ZM15.625 7.03125H5.20833C4.78125 7.03125 4.42708 6.67708 4.42708 6.25C4.42708 5.82292 4.78125 5.46875 5.20833 5.46875H15.625C16.0521 5.46875 16.4063 5.82292 16.4063 6.25C16.4063 6.67708 16.0521 7.03125 15.625 7.03125Z" fill="currentColor" />
            </svg>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-8 flex items-center justify-center text-gray-500 hover:text-primary rounded-sm transition-colors cursor-pointer"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
              <line x1="8.75" y1="0.749991" x2="0.81066" y2="8.68933" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="0.75" y1="-0.75" x2="11.9779" y2="-0.75" transform="matrix(0.707107 0.707107 0.707107 -0.707107 0.75 -0.310669)" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col relative">
          <ChatContent
            messages={messages}
            isAiTyping={isAiTyping}
            loadingMore={loadingMore}
            hasMore={hasMore}
            onLoadMoreOlder={onLoadMoreOlder}
          />
          <div
            role="button"
            tabIndex={-1}
            onMouseDown={handleResizeStart}
            className="absolute bottom-0 right-0 w-6 h-6 cursor-se-resize flex items-end justify-end p-1"
            aria-label="크기 조절"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" className="text-gray-400 dark:text-gray-500 shrink-0">
              <path d="M11 11V8M11 11H8M11 5V2M11 2H8M11 2L2 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  )
}
