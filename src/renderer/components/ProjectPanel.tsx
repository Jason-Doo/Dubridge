import { useEffect, useState, useCallback, useRef } from 'react'
import { useSettingsContext } from '../contexts/SettingsContext'
import { useProjects } from '../hooks/useProjects'
import { useScrollbarVisibility } from '../hooks/useScrollbarVisibility'
import { getProjectStatusLabel } from '../lib/projects'
import TaskListPanel from './TaskListPanel'
import { QuickReplyIcon } from './icons'
import type { Project } from '../lib/projects'

interface ProjectPanelProps {
  viewMode?: 'split' | 'full'
  taskKeyword?: string
  onTaskKeywordChange?: (v: string) => void
  taskStartDate?: Date | null
  onTaskStartDateChange?: (d: Date | null) => void
  taskEndDate?: Date | null
  onTaskEndDateChange?: (d: Date | null) => void
  taskStatusFilter?: string
  onTaskStatusFilterChange?: (v: string) => void
  onSendChatMessage?: (content: string) => void
  selectedProjectId: string | null
  onSelectedProjectChange: (id: string | null) => void
}

export default function ProjectPanel({
  viewMode = 'split',
  taskKeyword = '',
  onTaskKeywordChange,
  taskStartDate = null,
  onTaskStartDateChange,
  taskEndDate = null,
  onTaskEndDateChange,
  taskStatusFilter = 'all',
  onTaskStatusFilterChange,
  onSendChatMessage,
  selectedProjectId,
  onSelectedProjectChange,
}: ProjectPanelProps) {
  const { settings, update } = useSettingsContext()
  const { projects, loading, error, refetch, applyRealtimeChange } = useProjects()
  const leftScrollRef = useScrollbarVisibility<HTMLDivElement>()
  const projectLeftWidth = settings.projectListRatio ?? 0.25

  useEffect(() => {
    const handler = (e: Event) => {
      const payload = (e as CustomEvent).detail
      if (payload) applyRealtimeChange(payload)
      else refetch()
    }
    window.addEventListener('app:project-changed', handler)
    return () => window.removeEventListener('app:project-changed', handler)
  }, [refetch, applyRealtimeChange])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!document.hasFocus()) return
      if (projects.length === 0) return
      const target = e.target as HTMLElement
      if (target.closest('input') || target.closest('textarea') || target.closest('[contenteditable]') || target.closest('select')) return
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return

      e.preventDefault()
      const idx = selectedProjectId ? projects.findIndex((p) => p.id === selectedProjectId) : -1
      if (e.key === 'ArrowDown') {
        const nextIdx = idx < 0 ? 0 : (idx + 1) % projects.length
        onSelectedProjectChange(projects[nextIdx].id)
      } else {
        const prevIdx = idx < 0 ? projects.length - 1 : (idx - 1 + projects.length) % projects.length
        onSelectedProjectChange(projects[prevIdx].id)
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [projects, selectedProjectId, onSelectedProjectChange])

  /** 선택된 프로젝트에 따라 스크롤 이동 (키보드 방향키 시 뷰포트 안에 보이도록) */
  useEffect(() => {
    if (!selectedProjectId) return
    const container = leftScrollRef.current
    if (!container) return
    const escape = (window as unknown as { CSS?: { escape?: (s: string) => string } }).CSS?.escape
    const selector = escape ? `[data-project-id="${escape(selectedProjectId)}"]` : `[data-project-id="${selectedProjectId}"]`
    const el = container.querySelector(selector) as HTMLElement | null
    if (el) {
      requestAnimationFrame(() => {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      })
    }
  }, [selectedProjectId])

  const getProjectHeaderStyle = (p: Project) => {
    const s = p.status ?? ''
    if (s === 'active') return 'project-header-active'
    if (s === 'todo') return 'project-header-todo'
    if (s === 'reviewing') return 'project-header-reviewing'
    if (s === 'in_progress') return 'project-header-in-progress'
    if (s === 'done') return 'project-header-done'
    if (s === 'canceled') return 'project-header-canceled'
    return 'project-header-todo'
  }

  const getProjectStatusStyle = (p: Project) => {
    const isDone = p.status === 'done'
    const isReviewing = p.status === 'reviewing'
    if (isDone) return 'text-gray-500'
    if (isReviewing) return 'text-gray-800'
    return 'text-gray-700'
  }

  const isProjectListOpen = settings.projectListOpen ?? true
  const toggleProjectListOpen = useCallback(() => {
    update('projectListOpen', !isProjectListOpen)
  }, [update, isProjectListOpen])
  const [isResizing, setIsResizing] = useState(false)
  const isResizingRef = useRef(false)
  const panelContainerRef = useRef<HTMLDivElement>(null)
  const hasActuallyDraggedRef = useRef(false)
  const handleDownPosRef = useRef<{ x: number } | null>(null)
  const [expandedProjectIds, setExpandedProjectIds] = useState<Set<string>>(new Set())
  const [quickReplyOpenId, setQuickReplyOpenId] = useState<string | null>(null)
  const [quickReplyValues, setQuickReplyValues] = useState<Record<string, string>>({})
  const [quickReplyModes, setQuickReplyModes] = useState<Record<string, '등록' | '수정'>>({})
  const quickReplyInputRef = useRef<HTMLInputElement>(null)
  const quickReplyModeRef = useRef<'등록' | '수정'>('등록')

  const toggleProjectExpand = (id: string) => {
    setExpandedProjectIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleQuickReply = (id: string) => {
    setQuickReplyOpenId((prev) => (prev === id ? null : id))
    setQuickReplyModes((m) => (m[id] !== undefined ? m : { ...m, [id]: '등록' }))
  }

  const closeQuickReply = () => setQuickReplyOpenId(null)

  const toggleQuickReplyMode = (id: string) => {
    setQuickReplyModes((prev) => {
      const next = prev[id] === '수정' ? '등록' : '수정'
      if (quickReplyOpenId === id) quickReplyModeRef.current = next
      return { ...prev, [id]: next }
    })
  }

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

  const DRAG_THRESHOLD_PX = 4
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
    if (hadSession && !wasDrag) {
      toggleProjectListOpen()
    }
  }, [toggleProjectListOpen])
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
    const newWidth = (e.clientX - rect.left) / rect.width
    if (newWidth >= 0.15 && newWidth <= 0.5) {
      if (!isProjectListOpen) update('projectListOpen', true)
      update('projectListRatio', newWidth)
    }
  }, [update, isProjectListOpen])

  useEffect(() => {
    window.addEventListener('mouseup', handleResizeMouseUp)
    window.addEventListener('mousemove', handleResizeMouseMove)
    return () => {
      window.removeEventListener('mouseup', handleResizeMouseUp)
      window.removeEventListener('mousemove', handleResizeMouseMove)
    }
  }, [handleResizeMouseUp, handleResizeMouseMove])

  useEffect(() => {
    if (quickReplyOpenId !== null) {
      quickReplyModeRef.current = quickReplyModes[quickReplyOpenId] ?? '등록'
      const timer = setTimeout(() => quickReplyInputRef.current?.focus(), 0)
      return () => clearTimeout(timer)
    }
  }, [quickReplyOpenId, quickReplyModes])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (quickReplyOpenId !== null) {
        e.preventDefault()
        closeQuickReply()
        return
      }
      if (selectedProjectId !== null) {
        e.preventDefault()
        onSelectedProjectChange(null)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [quickReplyOpenId, selectedProjectId, onSelectedProjectChange])

  return (
    <div className="flex flex-col h-full overflow-hidden bg-surface-bg">
      {/* 상단: 여백 또는 최소 헤더 */}
      <div className="shrink-0 h-0" />

      {/* 하단: 좌패널(슬라이딩) | 토글 | 우패널 */}
      <div ref={panelContainerRef} className="flex-1 flex min-h-0 relative">
        {/* 좌패널: 프로젝트 카드 (슬라이딩) */}
        <div
          className={`flex-shrink-0 flex flex-col overflow-hidden ${isResizing ? 'transition-none' : 'transition-[width,min-width] duration-300 ease-in-out'} ${
            isProjectListOpen ? '' : 'min-w-0'
          }`}
          style={{
            width: isProjectListOpen ? `${projectLeftWidth * 100}%` : 0,
            minWidth: isProjectListOpen ? 200 : 0
          }}
        >
          <div
            ref={leftScrollRef}
            className="flex-1 overflow-y-auto pl-3 pr-[6px] py-3 space-y-3"
          >
            {loading && (
              <div className="flex items-center justify-center py-8 text-gray-500 text-sm">
                로딩 중...
              </div>
            )}
            {error && (
              <div className="flex items-center justify-center py-8 text-red-500 text-sm">
                오류: {error.message}
              </div>
            )}
            {!loading && !error && projects.length === 0 && (
              <div className="flex items-center justify-center py-8 text-gray-500 text-sm">
                프로젝트가 없습니다
              </div>
            )}
            {!loading && !error && projects.map((p) => {
              const isSelected = selectedProjectId === p.id
              const headerBg = getProjectHeaderStyle(p)
              const statusStyle = getProjectStatusStyle(p)
              return (
                <div
                  key={p.id}
                  data-project-id={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    if (e.ctrlKey) {
                      e.preventDefault()
                      toggleQuickReply(p.id)
                    } else if (isSelected) {
                      onSelectedProjectChange(null)
                    } else {
                      toggleProjectExpand(p.id)
                      onSelectedProjectChange(p.id)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.ctrlKey) {
                      if (isSelected) {
                        onSelectedProjectChange(null)
                      } else {
                        toggleProjectExpand(p.id)
                        onSelectedProjectChange(p.id)
                      }
                    }
                  }}
                  className={`relative bg-white dark:bg-[#1E1E1E] rounded-[15px] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] transition-shadow cursor-pointer pb-12 min-w-0 ${isSelected ? 'ring-2 ring-primary' : ''}`}
                >
                  {/* 카드 헤더 - 업무목록 카드와 동일 스타일 */}
                  <div className={`px-3 py-2 ${headerBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-medium ${statusStyle}`}>
                        {getProjectStatusLabel(p.status) || p.status || '-'}
                      </span>
                      {p.type && (
                        <span className="text-[10px] text-gray-600 dark:text-gray-400 truncate max-w-[60%]">
                          {p.type}
                        </span>
                      )}
                    </div>
                  </div>
                  {/* 카드 본문 - 접힌: 타이틀+개요 / 펼친: 전체 라벨 포함 */}
                  {!expandedProjectIds.has(p.id) && (
                    <div className="px-3 py-3 pb-12 min-w-0 border-t border-gray-100 dark:border-[#282929]">
                      {p.title && (
                        <p className="font-bold text-gray-800 dark:text-gray-200 leading-relaxed break-words whitespace-pre-wrap" style={{ fontSize: '13px' }}>{p.title}</p>
                      )}
                      {p.overview && (
                        <p className="text-gray-800 dark:text-gray-200 leading-relaxed break-words whitespace-pre-wrap mt-1" style={{ fontSize: '13px' }}>{p.overview}</p>
                      )}
                      {!p.title && !p.overview && (
                        <p className="text-gray-500 dark:text-gray-400" style={{ fontSize: '13px' }}>-</p>
                      )}
                    </div>
                  )}
                  <div
                    className="grid transition-[grid-template-rows] duration-200 ease-out"
                    style={{ gridTemplateRows: expandedProjectIds.has(p.id) ? 'auto' : '0fr' }}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className="px-3 pt-4 pb-12 border-t border-gray-100 dark:border-[#282929]">
                        <div className="space-y-4" style={{ fontSize: '13px' }}>
                          {p.title && (
                            <div className="flex gap-3 min-w-0">
                              <span className="shrink-0 w-[64px] text-gray-500 dark:text-gray-400 font-bold pt-0.5">타이틀</span>
                              <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words whitespace-pre-wrap">{p.title}</p>
                            </div>
                          )}
                          {p.goal && (
                            <div className="flex gap-3 min-w-0">
                              <span className="shrink-0 w-[64px] text-gray-500 dark:text-gray-400 font-bold pt-0.5">목표</span>
                              <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words whitespace-pre-wrap">{p.goal}</p>
                            </div>
                          )}
                          {p.overview && (
                            <div className="flex gap-3 min-w-0">
                              <span className="shrink-0 w-[64px] text-gray-500 dark:text-gray-400 font-bold pt-0.5">개요</span>
                              <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words whitespace-pre-wrap">{p.overview}</p>
                            </div>
                          )}
                          {p.type && (
                            <div className="flex gap-3 min-w-0">
                              <span className="shrink-0 w-[64px] text-gray-500 dark:text-gray-400 font-bold pt-0.5">유형</span>
                              <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words">{p.type}</p>
                            </div>
                          )}
                          {p.status && (
                            <div className="flex gap-3 min-w-0">
                              <span className="shrink-0 w-[64px] text-gray-500 dark:text-gray-400 font-bold pt-0.5">상태</span>
                              <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed">{getProjectStatusLabel(p.status) || p.status}</p>
                            </div>
                          )}
                          {p.dueDate && (
                            <div className="flex gap-3 min-w-0">
                              <span className="shrink-0 w-[64px] text-gray-500 dark:text-gray-400 font-bold pt-0.5">마감일</span>
                              <p className="flex-1 min-w-0 text-gray-500 dark:text-gray-400">{p.dueDate}</p>
                            </div>
                          )}
                          {p.createdAt && (
                            <div className="flex gap-3 min-w-0">
                              <span className="shrink-0 w-[64px] text-gray-500 dark:text-gray-400 font-bold pt-0.5">등록일</span>
                              <p className="flex-1 min-w-0 text-gray-500 dark:text-gray-400">{p.createdAt}</p>
                            </div>
                          )}
                          {p.updatedAt && (
                            <div className="flex gap-3 min-w-0">
                              <span className="shrink-0 w-[64px] text-gray-500 dark:text-gray-400 font-bold pt-0.5">수정일</span>
                              <p className="flex-1 min-w-0 text-gray-500 dark:text-gray-400">{p.updatedAt}</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  {/* 빠른명령 패널 */}
                  <div className="absolute left-[10px] right-[5px] bottom-[5px] flex items-end justify-end gap-2">
                    {quickReplyOpenId === p.id && (
                      <div
                        className="h-8 flex-1 min-w-0 flex items-center border border-gray-200 dark:border-[#282929] rounded-lg bg-white dark:bg-[#282929] shadow-sm focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleQuickReplyMode(p.id)
                          }}
                          className="shrink-0 pl-2.5 pr-1 h-full flex items-center justify-center bg-transparent text-primary text-xs font-medium hover:text-primary/80 transition-colors"
                        >
                          {quickReplyModes[p.id] ?? '등록'}
                        </button>
                        <input
                          ref={quickReplyInputRef}
                          type="text"
                          value={quickReplyValues[p.id] ?? ''}
                          onChange={(e) =>
                            setQuickReplyValues((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            e.stopPropagation()
                            if (e.key === 'Escape') closeQuickReply()
                            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                              e.preventDefault()
                              const next = quickReplyModeRef.current === '수정' ? '등록' : '수정'
                              quickReplyModeRef.current = next
                              toggleQuickReplyMode(p.id)
                            }
                            if (e.key === 'Enter') {
                              const content = (quickReplyValues[p.id] ?? '').trim()
                              if (content && onSendChatMessage) {
                                e.preventDefault()
                                const mode = quickReplyModeRef.current
                                const action = mode === '수정' ? '내용수정' : '업무등록'
                                const msg = `${p.id} ${action} : ${content}`
                                onSendChatMessage(msg)
                                setQuickReplyValues((prev) => ({ ...prev, [p.id]: '' }))
                                requestAnimationFrame(() => quickReplyInputRef.current?.focus())
                              }
                            }
                          }}
                          placeholder="빠른 명령 입력"
                          className="flex-1 min-w-0 h-full px-2 py-0 text-sm bg-transparent border-0 focus:outline-none focus:ring-0 placeholder:text-gray-400"
                        />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleQuickReply(p.id)
                      }}
                      className="p-1.5 transition-colors rounded-lg shrink-0"
                      title="빠른명령"
                    >
                      <QuickReplyIcon
                        size={16}
                        className={
                          quickReplyOpenId === p.id ? 'text-primary' : 'text-[#DBDBDB] dark:text-[#0E0E0E] hover:text-primary'
                        }
                      />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* 프로젝트 접기/펼치기 + 너비 조절 (클릭: 토글, 드래그: 크기 조절) */}
        <div
          role="button"
          tabIndex={0}
          onMouseDown={handleHandleMouseDown}
          onKeyDown={(e) => e.key === 'Enter' && toggleProjectListOpen()}
          className="w-4 min-w-4 flex-shrink-0 flex flex-col items-center justify-center cursor-col-resize bg-surface-bg transition-colors select-none"
          title={isProjectListOpen ? '클릭: 프로젝트 접기, 드래그: 너비 조절' : '클릭: 프로젝트 펼치기'}
        >
          {isProjectListOpen ? (
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-600 dark:text-gray-400 hover:text-primary transition-colors pointer-events-none">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-600 dark:text-gray-400 hover:text-primary transition-colors pointer-events-none">
              <path d="M9 18l6-6-6-6" />
            </svg>
          )}
        </div>

        {/* 우패널: 프로젝트별 업무목록 (미선택 시 parent_project 없는 업무만 표시) */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <TaskListPanel
            viewMode={viewMode}
            keyword={taskKeyword}
            onKeywordChange={onTaskKeywordChange}
            startDate={taskStartDate}
            onStartDateChange={onTaskStartDateChange}
            endDate={taskEndDate}
            onEndDateChange={onTaskEndDateChange}
            statusFilter={taskStatusFilter}
            onStatusFilterChange={onTaskStatusFilterChange}
            onSendChatMessage={onSendChatMessage}
            parentProjectId={selectedProjectId}
          />
        </div>
      </div>
    </div>
  )
}
