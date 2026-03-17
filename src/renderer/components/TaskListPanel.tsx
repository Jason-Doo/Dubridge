import { useState, useRef, useEffect, type ReactNode } from 'react'
import { useScrollbarVisibility } from '../hooks/useScrollbarVisibility'
import { useTasks, useSubTasks } from '../hooks/useTasks'
import { useProjectTitles } from '../hooks/useProjects'
import { getStatusLabel, TASK_STATUS } from '../lib/tasks'
import DateRangePicker from './DateRangePicker'
import { QuickReplyIcon, PinnedIcon } from './icons'

function CompleteExcludeIcon({ className }: { className?: string }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path d="M13.767 15.12C13.1054 14.8759 12.5031 14.4941 12 14C11.0654 13.0838 9.80876 12.5707 8.5 12.5707C7.19124 12.5707 5.93464 13.0838 5 14V4.99996C5.93464 4.08383 7.19124 3.57068 8.5 3.57068C9.80876 3.57068 11.0654 4.08383 12 4.99996C12.9346 5.9161 14.1912 6.42925 15.5 6.42925C16.8088 6.42925 18.0654 5.9161 19 4.99996V13.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 21V14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15 19L17 21L21 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function formatDateStr(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function formatInputToYYYYMMDD(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length === 3) return digits
  if (digits.length === 4) return digits
  if (digits.length === 5) return `${digits.slice(0, 4)}-${digits.slice(4)}`
  if (digits.length === 6) return `20${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4, 6)}`
  if (digits.length === 7) return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`
}

function parseDateInput(value: string, refDate: Date = new Date()): Date | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const digits = trimmed.replace(/\D/g, '')
  const now = refDate
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1

  let year: number
  let month: number
  let day: number

  if (digits.length === 1 || digits.length === 2) {
    day = parseInt(digits, 10)
    if (day < 1 || day > 31) return null
    month = currentMonth
    year = currentYear
  } else if (digits.length === 3) {
    month = parseInt(digits.slice(0, 1), 10)
    day = parseInt(digits.slice(1, 3), 10)
    year = currentYear
    if (month < 1 || month > 9 || day < 1 || day > 31) return null
  } else if (digits.length === 4) {
    month = parseInt(digits.slice(0, 2), 10)
    day = parseInt(digits.slice(2, 4), 10)
    year = currentYear
    if (month < 1 || month > 12 || day < 1 || day > 31) return null
  } else if (digits.length === 6) {
    const yy = parseInt(digits.slice(0, 2), 10)
    year = yy >= 0 && yy <= 99 ? 2000 + yy : yy
    month = parseInt(digits.slice(2, 4), 10)
    day = parseInt(digits.slice(4, 6), 10)
    if (month < 1 || month > 12 || day < 1 || day > 31) return null
  } else if (digits.length === 8) {
    year = parseInt(digits.slice(0, 4), 10)
    month = parseInt(digits.slice(4, 6), 10)
    day = parseInt(digits.slice(6, 8), 10)
    if (month < 1 || month > 12 || day < 1 || day > 31) return null
  } else {
    return null
  }

  const d = new Date(year, month - 1, day)
  if (isNaN(d.getTime()) || d.getMonth() !== month - 1 || d.getDate() !== day) return null
  return d
}

const YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/
function isCompleteYYYYMMDD(value: string): boolean {
  if (!value.trim()) return false
  if (!YYYY_MM_DD_REGEX.test(value.trim())) return false
  return parseDateInput(value) !== null
}

/** 수기 입력 패턴을 YYYY-MM-DD로 변환. 변환 불가 시 null */
function normalizeToYYYYMMDD(value: string, refDate: Date = new Date()): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const digits = trimmed.replace(/\D/g, '')
  const year = refDate.getFullYear()
  const month = refDate.getMonth() + 1
  const lastDay = new Date(year, month, 0).getDate()

  if (digits.length === 6) {
    // YYMMDD → 앞에 20 추가
    const yy = parseInt(digits.slice(0, 2), 10)
    const yyyy = yy >= 0 && yy <= 99 ? 2000 + yy : yy
    const m = parseInt(digits.slice(2, 4), 10)
    const d = parseInt(digits.slice(4, 6), 10)
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const date = new Date(yyyy, m - 1, d)
      if (!isNaN(date.getTime()) && date.getMonth() === m - 1 && date.getDate() === d)
        return formatDateStr(date)
    }
  } else if (digits.length === 4) {
    // MMDD → 올해
    const m = parseInt(digits.slice(0, 2), 10)
    const d = parseInt(digits.slice(2, 4), 10)
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const date = new Date(year, m - 1, d)
      if (!isNaN(date.getTime()) && date.getDate() === d) return formatDateStr(date)
    }
  } else if (digits.length === 3) {
    // MDD → 올해
    const m = parseInt(digits.slice(0, 1), 10)
    const d = parseInt(digits.slice(1, 3), 10)
    if (m >= 1 && m <= 9 && d >= 1 && d <= 31) {
      const date = new Date(year, m - 1, d)
      if (!isNaN(date.getTime()) && date.getDate() === d) return formatDateStr(date)
    }
  } else if (digits.length === 1 || digits.length === 2) {
    // DD 또는 D: 앞자리 0 아니고, 이번달 마지막날 이하
    if (trimmed[0] === '0') return null
    const d = parseInt(digits, 10)
    if (d >= 1 && d <= lastDay) {
      const date = new Date(year, month - 1, d)
      return formatDateStr(date)
    }
  } else if (digits.length === 8) {
    // YYYYMMDD
    const yyyy = parseInt(digits.slice(0, 4), 10)
    const m = parseInt(digits.slice(4, 6), 10)
    const d = parseInt(digits.slice(6, 8), 10)
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const date = new Date(yyyy, m - 1, d)
      if (!isNaN(date.getTime()) && date.getMonth() === m - 1 && date.getDate() === d)
        return formatDateStr(date)
    }
  }
  return null
}

/** ENTER 시 사용: 수기 패턴 변환 후 온전한 YYYY-MM-DD가 되면 반환, 아니면 null */
function resolveInputToDate(value: string): { formatted: string; date: Date } | null {
  const normalized = normalizeToYYYYMMDD(value) ?? (isCompleteYYYYMMDD(value) ? value.trim() : null)
  if (!normalized || !YYYY_MM_DD_REGEX.test(normalized)) return null
  const d = parseDateInput(normalized)
  if (!d) return null
  return { formatted: formatDateStr(d), date: d }
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function highlightMatches(text: string, keyword: string): ReactNode {
  const k = keyword.trim()
  if (!k) return text
  try {
    const re = new RegExp(`(${escapeRegex(k)})`, 'gi')
    const parts = text.split(re)
    return parts.map((part, i) =>
      i % 2 === 1 ? (
        <mark key={i} className="bg-yellow-200 rounded-sm px-0.5">
          {part}
        </mark>
      ) : (
        part
      )
    )
  } catch {
    return text
  }
}

interface TaskListPanelProps {
  viewMode?: 'split' | 'full'
  keyword?: string
  onKeywordChange?: (v: string) => void
  startDate?: Date | null
  onStartDateChange?: (d: Date | null) => void
  endDate?: Date | null
  onEndDateChange?: (d: Date | null) => void
  statusFilter?: string
  onStatusFilterChange?: (v: string) => void
  onSendChatMessage?: (content: string) => void
  /** 프로젝트별 필터: parent_project = projectId */
  parentProjectId?: string | null
}

export default function TaskListPanel({
  viewMode = 'split',
  keyword: keywordProp = '',
  onKeywordChange,
  startDate: startDateProp = null,
  onStartDateChange,
  endDate: endDateProp = null,
  onEndDateChange,
  statusFilter: statusFilterProp = 'all',
  onStatusFilterChange,
  onSendChatMessage,
  parentProjectId = null,
}: TaskListPanelProps) {
  const scrollRef = useScrollbarVisibility<HTMLDivElement>()
  const periodRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLDivElement>(null)
  const keywordInputRef = useRef<HTMLInputElement>(null)
  const endInputRef = useRef<HTMLInputElement>(null)
  const [searchExpanded, setSearchExpanded] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [dateRangeOpen, setDateRangeOpen] = useState(false)
  const startDate = startDateProp
  const endDate = endDateProp
  const keyword = keywordProp
  const statusFilter = statusFilterProp
  const [startInputValue, setStartInputValue] = useState('')
  const [endInputValue, setEndInputValue] = useState('')
  const [savedStartValue, setSavedStartValue] = useState<string | null>(null)
  const [savedEndValue, setSavedEndValue] = useState<string | null>(null)
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set())
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const [quickReplyOpenId, setQuickReplyOpenId] = useState<string | null>(null)
  const [quickReplyValues, setQuickReplyValues] = useState<Record<string, string>>({})
  const [quickReplyModes, setQuickReplyModes] = useState<Record<string, '등록' | '수정'>>({})
  const [excludeCompleted, setExcludeCompleted] = useState(true)
  const quickReplyInputRef = useRef<HTMLInputElement>(null)
  /** 방향키 토글 직후 Enter 시 state 미반영을 방지 - 열린 패널의 모드만 저장 */
  const quickReplyModeRef = useRef<'등록' | '수정'>('등록')

  const { tasks, loading, error, refetch, applyRealtimeChange } = useTasks({
    keyword,
    startDate,
    endDate,
    statusFilter: statusFilter === 'all' ? 'all' : statusFilter,
    parentProjectId
  })

  const subTasksByParent = useSubTasks(Array.from(expandedIds))

  const expandedParentProjectIds = tasks
    .filter((t) => expandedIds.has(t.id) && t.parentProject)
    .map((t) => t.parentProject as string)
  const projectTitles = useProjectTitles(expandedParentProjectIds)

  useEffect(() => {
    const handler = (e: Event) => {
      const payload = (e as CustomEvent).detail
      if (payload) applyRealtimeChange(payload)
      else refetch()
    }
    window.addEventListener('app:task-changed', handler)
    return () => window.removeEventListener('app:task-changed', handler)
  }, [refetch, applyRealtimeChange])

  const statusOptions = [
    TASK_STATUS.TODO,
    TASK_STATUS.IN_PROGRESS,
    TASK_STATUS.REVIEWING,
    TASK_STATUS.DONE,
    TASK_STATUS.CANCELED
  ]

  useEffect(() => {
    setStartInputValue(startDate ? formatDateStr(startDate) : '')
    setEndInputValue(endDate ? formatDateStr(endDate) : '')
  }, [startDate, endDate])

  const handleStartChange = (value: string) => {
    setStartInputValue(formatInputToYYYYMMDD(value))
  }

  const handleEndChange = (value: string) => {
    setEndInputValue(formatInputToYYYYMMDD(value))
  }

  const handleStartBlur = () => {
    setSavedStartValue(null)
    if (!startInputValue.trim()) {
      onStartDateChange?.(null)
    } else {
      const d = parseDateInput(startInputValue)
      if (d) {
        onStartDateChange?.(d)
        setStartInputValue(formatDateStr(d))
      } else {
        onStartDateChange?.(null)
        setStartInputValue('')
      }
    }
  }

  const handleEndBlur = () => {
    setSavedEndValue(null)
    if (!endInputValue.trim()) {
      onEndDateChange?.(null)
    } else {
      const d = parseDateInput(endInputValue)
      if (d) {
        onEndDateChange?.(d)
        setEndInputValue(formatDateStr(d))
      } else {
        onEndDateChange?.(null)
        setEndInputValue('')
      }
    }
  }

  const handleStartKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (savedStartValue !== null) {
        setStartInputValue(savedStartValue)
        const d = parseDateInput(savedStartValue)
        onStartDateChange?.(d ?? null)
        setSavedStartValue(null)
      } else {
        setStartInputValue('')
        onStartDateChange?.(null)
        setDateRangeOpen(false)
        setExpanded(false)
      }
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const resolved = resolveInputToDate(startInputValue)
      if (!resolved) {
        setStartInputValue('')
        onStartDateChange?.(null)
        setSavedStartValue(null)
        return
      }
      setSavedStartValue(null)
      setSavedEndValue(null)
      onStartDateChange?.(resolved.date)
      setStartInputValue(resolved.formatted)
      setDateRangeOpen(false)
      onEndDateChange?.(resolved.date)
      setEndInputValue(resolved.formatted)
      endInputRef.current?.focus()
    } else if (/^[0-9]$/.test(e.key) && startInputValue.trim()) {
      e.preventDefault()
      setSavedStartValue(startInputValue)
      setStartInputValue(formatInputToYYYYMMDD(e.key))
    }
  }

  const handleEndKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (savedEndValue !== null) {
        setEndInputValue(savedEndValue)
        const d = parseDateInput(savedEndValue)
        onEndDateChange?.(d ?? null)
        setSavedEndValue(null)
      } else {
        setEndInputValue('')
        onEndDateChange?.(null)
        setDateRangeOpen(false)
        setExpanded(false)
      }
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const resolved = resolveInputToDate(endInputValue)
      if (!resolved) {
        setEndInputValue('')
        onEndDateChange?.(null)
        setSavedEndValue(null)
        return
      }
      setSavedEndValue(null)
      onEndDateChange?.(resolved.date)
      setEndInputValue(resolved.formatted)
      setDateRangeOpen(false)
      setExpanded(false)
    } else if (/^[0-9]$/.test(e.key) && endInputValue.trim()) {
      e.preventDefault()
      setSavedEndValue(endInputValue)
      setEndInputValue(formatInputToYYYYMMDD(e.key))
    }
  }

  const tasksFiltered = excludeCompleted ? tasks.filter((t) => t.status !== 'done') : tasks
  const sortedTasks = [...tasksFiltered].sort((a, b) => {
    const aPinned = pinnedIds.has(a.id)
    const bPinned = pinnedIds.has(b.id)
    if (aPinned && !bPinned) return -1
    if (!aPinned && bPinned) return 1
    return 0
  })

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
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

  const openQuickReply = (id: string) => {
    setQuickReplyModes((m) => (m[id] !== undefined ? m : { ...m, [id]: '등록' }))
    setQuickReplyOpenId(id)
  }

  const closeQuickReply = () => {
    setQuickReplyOpenId(null)
  }

  const toggleQuickReplyMode = (id: string) => {
    setQuickReplyModes((prev) => {
      const next = prev[id] === '수정' ? '등록' : '수정'
      if (quickReplyOpenId === id) quickReplyModeRef.current = next
      return { ...prev, [id]: next }
    })
  }

  useEffect(() => {
    if (quickReplyOpenId !== null) {
      quickReplyModeRef.current = quickReplyModes[quickReplyOpenId] ?? '등록'
      const timer = setTimeout(() => quickReplyInputRef.current?.focus(), 0)
      return () => clearTimeout(timer)
    }
  }, [quickReplyOpenId, quickReplyModes])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && quickReplyOpenId !== null) {
        e.preventDefault()
        closeQuickReply()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [quickReplyOpenId])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (
        expanded &&
        periodRef.current &&
        !periodRef.current.contains(target) &&
        !target.closest('[data-date-picker]')
      ) {
        setExpanded(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [expanded])

  useEffect(() => {
    if (searchExpanded) {
      const timer = setTimeout(() => keywordInputRef.current?.focus(), 0)
      return () => clearTimeout(timer)
    }
  }, [searchExpanded])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (viewMode === 'full') return
      const target = e.target as HTMLElement
      if (searchExpanded && searchRef.current && !searchRef.current.contains(target)) {
        setSearchExpanded(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [searchExpanded, viewMode])

  useEffect(() => {
    const onFocusSearch = () => {
      setSearchExpanded(true)
      setTimeout(() => keywordInputRef.current?.focus(), 0)
    }
    window.addEventListener('app:focus-search', onFocusSearch)
    return () => window.removeEventListener('app:focus-search', onFocusSearch)
  }, [])
  return (
    <div className="flex flex-col h-full overflow-hidden bg-surface-bg">
      {/* 검색바: 분할모드=검색버튼 날짜 왼쪽+왼쪽열림, 전체모드=가운데+항상열림 */}
      <div className="w-full px-4 pt-4 pb-4 shrink-0 grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-w-0 overflow-visible">
        <div className="flex items-center gap-2 min-w-0">
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange?.(e.target.value)}
            className="h-[37px] px-3 text-sm border border-surface-search rounded-[18.5px] bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary text-gray-700"
          >
            <option value="all">전체</option>
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {getStatusLabel(s)}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setExcludeCompleted((prev) => !prev)}
            title="완료제거"
            className={`p-1.5 rounded-lg transition-colors shrink-0 ${excludeCompleted ? 'text-orange-600' : 'text-gray-500 hover:text-gray-700'}`}
          >
            <CompleteExcludeIcon className="w-6 h-6" />
          </button>
        </div>
        {viewMode === 'full' ? (
          <div className={`flex justify-center min-w-0 overflow-visible relative z-10`} ref={searchRef}>
            <div
              className="h-[37px] w-[275px] overflow-hidden rounded-[18.5px] border border-surface-search bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary flex items-center flex-row-reverse shrink-0"
            >
              <button type="button" className={`h-full w-[37px] flex-shrink-0 flex items-center justify-center ${keyword.trim() ? 'text-primary' : 'text-gray-400'}`} title="검색">
                <svg width="15" height="17" viewBox="0 0 15 17" fill="none"><path d="M13.3333 0C14.2538 0 15 0.737115 15 1.64639V2.90722C15 3.1271 14.911 3.33675 14.7547 3.4905L10 7.82544V13.8955C10 14.4738 9.69284 15.0097 9.19083 15.3073L6.26208 16.5492C5.86743 16.7831 5.35555 16.6567 5.11876 16.2669C5.04105 16.1389 5 15.9925 5 15.8433V7.82544L0.299846 3.53962C0.109853 3.38322 0 3.15153 0 2.90722V1.64639C0 0.737115 0.746192 0 1.66667 0H13.3333ZM13.3333 1.2348H1.66667C1.45299 1.2348 1.27687 1.39369 1.2528 1.59839L1.25 1.64639V2.64062C1.25 2.68766 1.26988 2.73251 1.30473 2.7641L6.19527 7.19748C6.23012 7.22907 6.25 7.27392 6.25 7.32096V14.8751C6.25 14.9672 6.32462 15.0418 6.41667 15.0418C6.43678 15.0418 6.45673 15.0381 6.47555 15.031L8.54771 14.2484C8.65752 14.1834 8.73004 14.0726 8.74646 13.9491L8.75 13.8955V7.32095C8.75 7.27392 8.76987 7.22907 8.80472 7.19748L13.6953 2.76369C13.7301 2.7321 13.75 2.68725 13.75 2.64022V1.64639C13.75 1.43531 13.5892 1.26134 13.3819 1.23756L13.3333 1.2348ZM15 13.3429V14.2443C15 14.3364 14.9254 14.411 14.8333 14.411H11.8333C11.7413 14.411 11.6667 14.3364 11.6667 14.2443V13.3429C11.6667 13.2508 11.7413 13.1762 11.8333 13.1762H14.8333C14.9254 13.1762 15 13.2508 15 13.3429ZM15 10.8733V11.7748C15 11.8668 14.9254 11.9414 14.8333 11.9414H11.8333C11.7413 11.9414 11.6667 11.8668 11.6667 11.7748V10.8733C11.6667 10.7812 11.7413 10.7066 11.8333 10.7066H14.8333C14.9254 10.7066 15 10.7812 15 10.8733ZM15 8.4037V9.30516C15 9.39721 14.9254 9.47183 14.8333 9.47183H11.8333C11.7413 9.47183 11.6667 9.39721 11.6667 9.30516V8.4037C11.6667 8.31165 11.7413 8.23704 11.8333 8.23704H14.8333C14.9254 8.23704 15 8.31165 15 8.4037Z" fill="currentColor" /></svg>
              </button>
              <div className="flex-1 min-w-0 flex items-center overflow-hidden">
                <input ref={keywordInputRef} type="text" placeholder="키워드 입력" value={keyword} onChange={(e) => onKeywordChange?.(e.target.value)} className="flex-1 min-w-0 h-full pl-4 pr-2 py-2 text-sm bg-transparent border-0 shadow-none focus:outline-none focus:ring-0 placeholder:text-gray-400" />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex justify-center min-w-0 overflow-visible" />
        )}
        <div className={`flex items-center gap-2 min-w-0 overflow-visible ${viewMode === 'split' ? 'justify-end' : ''} ${expanded ? 'relative z-10' : ''}`} ref={periodRef}>
          {viewMode === 'split' && (
            <div
              className={`h-[37px] overflow-hidden rounded-[18.5px] border border-surface-search bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary transition-[width] duration-200 ease-out flex items-center shrink-0 ${searchExpanded ? 'relative z-10' : ''}`}
              style={{ width: searchExpanded ? 275 : 37 }}
              ref={searchRef}
            >
              <div className={`flex-1 min-w-0 flex items-center overflow-hidden ${!searchExpanded ? 'opacity-0 pointer-events-none w-0' : ''}`}>
                <input ref={keywordInputRef} type="text" placeholder="키워드 입력" value={keyword} onChange={(e) => onKeywordChange?.(e.target.value)} className="flex-1 min-w-0 h-full pl-4 pr-2 py-2 text-sm bg-transparent border-0 shadow-none focus:outline-none focus:ring-0 placeholder:text-gray-400" />
              </div>
              <button type="button" onClick={() => setSearchExpanded((prev) => !prev)} className={`h-full w-[37px] flex-shrink-0 flex items-center justify-center transition-colors ${keyword.trim() ? 'text-primary' : 'text-gray-400 hover:text-primary'}`} title="검색">
                <svg width="15" height="17" viewBox="0 0 15 17" fill="none"><path d="M13.3333 0C14.2538 0 15 0.737115 15 1.64639V2.90722C15 3.1271 14.911 3.33675 14.7547 3.4905L10 7.82544V13.8955C10 14.4738 9.69284 15.0097 9.19083 15.3073L6.26208 16.5492C5.86743 16.7831 5.35555 16.6567 5.11876 16.2669C5.04105 16.1389 5 15.9925 5 15.8433V7.82544L0.299846 3.53962C0.109853 3.38322 0 3.15153 0 2.90722V1.64639C0 0.737115 0.746192 0 1.66667 0H13.3333ZM13.3333 1.2348H1.66667C1.45299 1.2348 1.27687 1.39369 1.2528 1.59839L1.25 1.64639V2.64062C1.25 2.68766 1.26988 2.73251 1.30473 2.7641L6.19527 7.19748C6.23012 7.22907 6.25 7.27392 6.25 7.32096V14.8751C6.25 14.9672 6.32462 15.0418 6.41667 15.0418C6.43678 15.0418 6.45673 15.0381 6.47555 15.031L8.54771 14.2484C8.65752 14.1834 8.73004 14.0726 8.74646 13.9491L8.75 13.8955V7.32095C8.75 7.27392 8.76987 7.22907 8.80472 7.19748L13.6953 2.76369C13.7301 2.7321 13.75 2.68725 13.75 2.64022V1.64639C13.75 1.43531 13.5892 1.26134 13.3819 1.23756L13.3333 1.2348ZM15 13.3429V14.2443C15 14.3364 14.9254 14.411 14.8333 14.411H11.8333C11.7413 14.411 11.6667 14.3364 11.6667 14.2443V13.3429C11.6667 13.2508 11.7413 13.1762 11.8333 13.1762H14.8333C14.9254 13.1762 15 13.2508 15 13.3429ZM15 10.8733V11.7748C15 11.8668 14.9254 11.9414 14.8333 11.9414H11.8333C11.7413 11.9414 11.6667 11.8668 11.6667 11.7748V10.8733C11.6667 10.7812 11.7413 10.7066 11.8333 10.7066H14.8333C14.9254 10.7066 15 10.7812 15 10.8733ZM15 8.4037V9.30516C15 9.39721 14.9254 9.47183 14.8333 9.47183H11.8333C11.7413 9.47183 11.6667 9.39721 11.6667 9.30516V8.4037C11.6667 8.31165 11.7413 8.23704 11.8333 8.23704H14.8333C14.9254 8.23704 15 8.31165 15 8.4037Z" fill="currentColor" /></svg>
              </button>
            </div>
          )}
          <div
            className="h-[37px] overflow-hidden rounded-[18.5px] border border-surface-search bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] transition-[width] duration-200 ease-out flex items-center flex-row-reverse shrink-0"
            style={{ width: expanded ? 340 : 37 }}
          >
            <button
              type="button"
              onClick={() => {
                if (dateRangeOpen) setDateRangeOpen(false)
                else if (expanded) setExpanded(false)
                else setExpanded(true)
              }}
              className={`h-full w-[37px] flex-shrink-0 flex items-center justify-center transition-colors ${
                startInputValue || endInputValue ? 'text-primary' : 'text-gray-400 hover:text-primary'
              }`}
              title="기간설정"
            >
              <svg width="16" height="17" viewBox="0 0 16 17" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M10.7708 0.75V3.83333M4.60417 0.75V3.83333M0.75 6.91667H14.625M2.29167 2.29167H13.0833C13.9348 2.29167 14.625 2.98189 14.625 3.83333V14.625C14.625 15.4764 13.9348 16.1667 13.0833 16.1667H2.29167C1.44023 16.1667 0.75 15.4764 0.75 14.625V3.83333C0.75 2.98189 1.44023 2.29167 2.29167 2.29167Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div className={`flex-1 min-w-0 flex items-center gap-1 pl-2 pr-1 ${!expanded ? 'opacity-0 pointer-events-none w-0 overflow-hidden' : ''}`}>
              <div className="flex-1 min-w-0 flex items-center gap-0.5">
                <input
                  type="text"
                  value={startInputValue}
                  onChange={(e) => handleStartChange(e.target.value)}
                  onBlur={handleStartBlur}
                  onFocus={() => setDateRangeOpen(true)}
                  onKeyDown={handleStartKeyDown}
                  placeholder="시작일"
                  className="flex-1 min-w-0 h-7 text-xs text-gray-700 text-center bg-transparent border-0 focus:outline-none focus:ring-0 placeholder:text-gray-400"
                />
                {startInputValue ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStartInputValue('')
                      onStartDateChange?.(null)
                    }}
                    className="p-0.5 text-gray-400 hover:text-primary shrink-0"
                    title="지우기"
                  >
                    <svg width="8" height="8" viewBox="0 0 10 10" fill="none">
                      <line x1="8.75" y1="0.75" x2="0.81" y2="8.69" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      <line x1="0.75" y1="0.75" x2="8.69" y2="8.69" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                ) : null}
              </div>
              <span className="text-xs text-gray-500 shrink-0">~</span>
              <div className="flex-1 min-w-0 flex items-center gap-0.5">
                <input
                  ref={endInputRef}
                  type="text"
                  value={endInputValue}
                  onChange={(e) => handleEndChange(e.target.value)}
                  onBlur={handleEndBlur}
                  onFocus={() => setDateRangeOpen(true)}
                  onKeyDown={handleEndKeyDown}
                  placeholder="종료일"
                  className="flex-1 min-w-0 h-7 text-xs text-gray-700 text-center bg-transparent border-0 focus:outline-none focus:ring-0 placeholder:text-gray-400"
                />
                {endInputValue ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEndInputValue('')
                      onEndDateChange?.(null)
                    }}
                    className="p-0.5 text-gray-400 hover:text-primary shrink-0"
                    title="지우기"
                  >
                    <svg width="8" height="8" viewBox="0 0 10 10" fill="none">
                      <line x1="8.75" y1="0.75" x2="0.81" y2="8.69" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                      <line x1="0.75" y1="0.75" x2="8.69" y2="8.69" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>

      <DateRangePicker
        isOpen={dateRangeOpen}
        onClose={() => setDateRangeOpen(false)}
        anchorRef={periodRef}
        startDate={startDate}
        endDate={endDate}
        onRangeChange={(start, end) => {
          onStartDateChange?.(start)
          onEndDateChange?.(end)
        }}
      />

      {/* 카드 리스트 - 전체창: 2열 그리드, 분할창: 1열 */}
      <div
        ref={scrollRef}
        className={`flex-1 min-h-0 overflow-y-auto pl-4 pr-[10px] pb-4 ${
          viewMode === 'full'
            ? 'grid grid-cols-2 gap-4 content-start items-start auto-rows-min'
            : 'space-y-4'
        }`}
      >
        {loading && (
          <div className="col-span-full flex items-center justify-center py-12 text-gray-500 text-sm">
            로딩 중...
          </div>
        )}
        {error && (
          <div className="col-span-full flex items-center justify-center py-12 text-red-500 text-sm">
            오류: {error.message}
          </div>
        )}
        {!loading && !error && sortedTasks.map((t) => {
          const statusLabel = getStatusLabel(t.status)
          const isDone = t.status === 'done'
          const isReviewing = t.status === 'reviewing'
          const statusStyle = isDone ? 'text-gray-500' : isReviewing ? 'text-gray-800' : 'text-gray-700'
          const headerBg =
            t.status === TASK_STATUS.TODO
              ? 'task-header-todo'
              : t.status === TASK_STATUS.REVIEWING
                ? 'task-header-reviewing'
                : t.status === TASK_STATUS.IN_PROGRESS
                  ? 'task-header-in-progress'
                  : t.status === TASK_STATUS.DONE
                    ? 'task-header-done'
                    : t.status === TASK_STATUS.CANCELED
                      ? 'task-header-canceled'
                      : 'task-header-todo'
          const pinBase =
            t.status === TASK_STATUS.TODO
              ? 'pin-todo'
              : t.status === TASK_STATUS.REVIEWING
                ? 'pin-reviewing'
                : t.status === TASK_STATUS.IN_PROGRESS
                  ? 'pin-in-progress'
                  : t.status === TASK_STATUS.DONE
                    ? 'pin-done'
                    : t.status === TASK_STATUS.CANCELED
                      ? 'pin-canceled'
                      : 'pin-todo'
          const pinClass = pinnedIds.has(t.id) ? `${pinBase}-hover` : pinBase
          return (
          <div
            key={t.id}
            role="button"
            tabIndex={0}
            onClick={(e) => {
              if (e.ctrlKey) {
                e.preventDefault()
                openQuickReply(t.id)
              } else {
                toggleExpand(t.id)
              }
            }}
            onKeyDown={(e) => e.key === 'Enter' && !e.ctrlKey && toggleExpand(t.id)}
            className="relative bg-white dark:bg-[#1E1E1E] rounded-[15px] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] transition-shadow cursor-pointer min-w-0"
          >
            {/* 카드 헤더 - 상태에 따라 배경색 */}
            <div
              className={`px-[15px] py-[5px] grid grid-cols-[1fr_60%_1fr] items-center gap-3 shrink-0 ${headerBg}`}
            >
              {/* 왼쪽: 상태, 지시자 */}
              <div className="flex flex-col justify-center items-start min-w-0 gap-0.5">
                <span className={`text-xs font-medium shrink-0 leading-none -mt-px ${statusStyle}`}>
                  {highlightMatches(statusLabel, keyword)}
                </span>
                {t.client && (
                  <span className="text-[10px] text-gray-600 truncate max-w-full" title={t.client}>
                    {highlightMatches(t.client, keyword)}
                  </span>
                )}
              </div>
              {/* 중앙: 등록일(달력), 알림일(알람) */}
              <div className="flex justify-center items-center min-w-0 gap-3">
                {t.createdAt && (
                  <span className="text-xs text-gray-500 flex items-center gap-1 leading-none -mt-px">
                    <svg width="14" height="15" viewBox="0 0 14 15" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 text-gray-500">
                      <path d="M9.33333 0.666626V3.33329M4 0.666626V3.33329M0.666664 5.99996H12.6667M2 1.99996H11.3333C12.0697 1.99996 12.6667 2.59691 12.6667 3.33329V12.6666C12.6667 13.403 12.0697 14 11.3333 14H2C1.26362 14 0.666664 13.403 0.666664 12.6666V3.33329C0.666664 2.59691 1.26362 1.99996 2 1.99996Z" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {highlightMatches(t.createdAt, keyword)}
                  </span>
                )}
                {t.remindAt && (
                  <span className="text-xs text-gray-500 flex items-center gap-1 leading-none -mt-px">
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 text-gray-500">
                      <path d="M7.72974 13.527C10.5757 13.527 12.8829 11.2199 12.8829 8.37389C12.8829 5.52788 10.5757 3.22073 7.72974 3.22073C4.88373 3.22073 2.57658 5.52788 2.57658 8.37389C2.57658 11.2199 4.88373 13.527 7.72974 13.527Z" stroke="currentColor" strokeWidth="1.28829" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M7.72973 5.7973V8.37388L9.01802 9.66217" stroke="currentColor" strokeWidth="1.28829" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M3.22071 1.93243L1.28828 3.86487" stroke="currentColor" strokeWidth="1.28829" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M14.1712 3.86487L12.2387 1.93243" stroke="currentColor" strokeWidth="1.28829" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M3.86487 12.2387L2.57658 13.527" stroke="currentColor" strokeWidth="1.28829" strokeLinecap="round" strokeLinejoin="round" />
                      <path d="M11.5946 12.2387L12.8829 13.527" stroke="currentColor" strokeWidth="1.28829" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {highlightMatches(t.remindAt, keyword)}
                  </span>
                )}
              </div>
              {/* 우측: 카테고리, 핀 */}
              <div className="flex justify-end items-center gap-2 min-w-0">
                <span className="text-xs font-medium text-gray-900 dark:text-gray-200 truncate leading-none -mt-px">{highlightMatches(t.category, keyword)}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    togglePin(t.id)
                  }}
                  className={`p-1.5 flex items-center justify-center transition-colors rounded-lg shrink-0 ${pinClass}`}
                  title={pinnedIds.has(t.id) ? '상단고정 해제' : '상단고정'}
                >
                {pinnedIds.has(t.id) ? (
                  <PinnedIcon size={10} className="fill-current" />
                ) : (
                  <svg width="10" height="13" viewBox="0 0 10 13" fill="none" xmlns="http://www.w3.org/2000/svg" className="fill-current">
                    <path fillRule="evenodd" clipRule="evenodd" d="M2.66663 5.00407e-07C2.40648 -9.49959e-06 2.17367 -2.9495e-05 1.9867 0.0171205C1.79641 0.0345805 1.56137 0.0755005 1.35488 0.224481C1.08344 0.420311 0.907261 0.72161 0.869681 1.0542C0.841101 1.30721 0.920681 1.53212 0.998781 1.70652C1.07552 1.87789 1.18967 2.08075 1.31727 2.30749L1.82464 3.20927V5.05208L0.731631 6.41831C0.537311 6.66118 0.367791 6.87306 0.249521 7.05195C0.133751 7.22706 0.000310692 7.46461 6.92238e-07 7.7481C-0.000389308 8.10975 0.164031 8.45188 0.446671 8.67748C0.668231 8.85438 0.937081 8.89858 1.14615 8.91748C1.35974 8.93688 1.63102 8.93688 1.9421 8.93688H4.01189V12.1244C4.01189 12.4351 4.26373 12.6869 4.57439 12.6869C4.88505 12.6869 5.13689 12.4351 5.13689 12.1244V8.93688H7.20716C7.51816 8.93688 7.78946 8.93688 8.00306 8.91748C8.21206 8.89858 8.48096 8.85438 8.70256 8.67748C8.98516 8.45188 9.14956 8.10976 9.14916 7.74812C9.14886 7.46463 9.01546 7.22709 8.89966 7.05197C8.78146 6.87307 8.61196 6.66125 8.41766 6.41837L7.32466 5.05208V3.20927L7.83196 2.3075C7.95956 2.08075 8.07376 1.8779 8.15046 1.70652C8.22856 1.53212 8.30816 1.30721 8.27956 1.0542C8.24196 0.72161 8.06586 0.420311 7.79436 0.224481C7.58786 0.0755005 7.35286 0.0345805 7.16256 0.0171205C6.9756 -2.9495e-05 6.74286 -9.49959e-06 6.48271 5.00407e-07H2.66663ZM1.9952 1.21803C1.98725 1.2039 1.98609 1.19413 1.98628 1.18692C1.9865 1.17803 1.9892 1.16698 1.99572 1.15583C2.00223 1.14469 2.01054 1.13692 2.01818 1.13236C2.02437 1.12867 2.03346 1.12488 2.04967 1.12488H7.09956C7.11576 1.12488 7.12486 1.12867 7.13106 1.13236C7.13876 1.13692 7.14706 1.14469 7.15356 1.15583C7.16006 1.16698 7.16276 1.17803 7.16296 1.18692C7.16316 1.19413 7.16196 1.2039 7.15406 1.21803L6.27189 2.78595C6.22451 2.87016 6.19962 2.96515 6.19962 3.06177V5.24927C6.19962 5.377 6.24309 5.50092 6.32288 5.60066L8.01046 7.71023C8.02256 7.72531 8.02456 7.73533 8.02516 7.74173C8.02596 7.75057 8.02446 7.76298 8.01806 7.77635C8.01156 7.78971 8.00286 7.79866 7.99546 7.80354C7.99006 7.80709 7.98096 7.81177 7.96166 7.81177H1.18749C1.16818 7.81177 1.1591 7.80709 1.15373 7.80354C1.14632 7.79866 1.13758 7.78971 1.13116 7.77635C1.12474 7.76298 1.12321 7.75057 1.12403 7.74173C1.12462 7.73533 1.12663 7.72531 1.13869 7.71023L2.82637 5.60067C2.90616 5.50093 2.94964 5.377 2.94964 5.24927V3.06177C2.94964 2.96515 2.92475 2.87016 2.87737 2.78595L1.9952 1.21803Z" fill="currentColor" />
                  </svg>
                )}
                </button>
              </div>
            </div>
            {/* 카드 본문 - 접힌 상태(타이틀+요약) / 펼친 상태(전체 내용) */}
            {!expandedIds.has(t.id) && (
              <div className="px-[15px] py-3 pb-12 min-w-0 border-t border-gray-100 dark:border-[#282929]">
                {t.title && (
                  <p className="text-sm font-bold text-gray-800 dark:text-gray-200 leading-relaxed break-words whitespace-pre-wrap">{highlightMatches(t.title, keyword)}</p>
                )}
                {t.overview && (
                  <p className="text-xs text-gray-800 dark:text-gray-200 leading-relaxed break-words whitespace-pre-wrap mt-1">{highlightMatches(t.overview, keyword)}</p>
                )}
                {!t.title && !t.overview && (
                  <p className="text-xs text-gray-500 dark:text-gray-400">-</p>
                )}
              </div>
            )}
            <div
              className="grid transition-[grid-template-rows] duration-200 ease-out"
              style={{ gridTemplateRows: expandedIds.has(t.id) ? 'auto' : '0fr' }}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="px-[15px] pt-4 pb-12 border-t border-gray-100 dark:border-[#282929]">
                  <div className="space-y-4 text-sm min-w-0">
                    {t.parentProject && projectTitles[t.parentProject] && (
                      <div className="flex gap-3 min-w-0">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">프로젝트</span>
                        <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words">{highlightMatches(projectTitles[t.parentProject], keyword)}</p>
                      </div>
                    )}
                    {t.title && (
                      <div className="flex gap-3 min-w-0">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">타이틀</span>
                        <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words text-sm font-bold">{highlightMatches(t.title, keyword)}</p>
                      </div>
                    )}
                    {t.overview && (
                      <div className="flex gap-3 min-w-0">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">요약</span>
                        <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words whitespace-pre-wrap text-xs">{highlightMatches(t.overview, keyword)}</p>
                      </div>
                    )}
                    {t.channel && (
                      <div className="flex gap-3 min-w-0">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">접수채널</span>
                        <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words text-xs">{highlightMatches(t.channel, keyword)}</p>
                      </div>
                    )}
                    {t.target && (
                      <div className="flex gap-3 min-w-0">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">대상</span>
                        <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words text-xs">{highlightMatches(t.target, keyword)}</p>
                      </div>
                    )}
                    {t.goal && (
                      <div className="flex gap-3 min-w-0">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">목표</span>
                        <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words text-xs">{highlightMatches(t.goal, keyword)}</p>
                      </div>
                    )}
                    {t.item && (
                      <div className="flex gap-3 min-w-0">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">항목</span>
                        <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words text-xs">{highlightMatches(t.item, keyword)}</p>
                      </div>
                    )}
                    {t.description && (
                      <div className="flex gap-3 min-w-0">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">설명</span>
                        <p className="flex-1 min-w-0 text-gray-800 dark:text-gray-200 leading-relaxed break-words whitespace-pre-wrap text-xs">{highlightMatches(t.description, keyword)}</p>
                      </div>
                    )}
                    {t.updatedAt && (
                      <div className="flex gap-3">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">수정일</span>
                        <p className="flex-1 min-w-0 text-gray-500 text-xs">{t.updatedAt}</p>
                      </div>
                    )}
                    {/* 서브 업무 카드 */}
                    {subTasksByParent[t.id]?.length ? (
                      <div className="flex gap-3 pt-2">
                        <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">업무내역</span>
                        <div className="flex-1 min-w-0 space-y-2">
                          {subTasksByParent[t.id].map((st) => (
                            <div
                              key={st.id}
                              className="w-full rounded-lg border border-gray-200 bg-surface-bg px-3 py-2"
                            >
                              <p className="text-xs text-gray-800 whitespace-pre-wrap break-words">
                                {st.title || st.id}
                              </p>
                              {st.createdAt && (
                                <p className="text-[10px] text-gray-200 dark:text-[#282929] mt-1 text-right">{st.createdAt}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
            {/* 빠른명령 패널 */}
            <div className="absolute left-[15px] right-[5px] bottom-[5px] flex items-end justify-end gap-2">
              {quickReplyOpenId === t.id && (
                <div
                  className="h-8 flex-1 min-w-0 flex items-center border border-gray-200 rounded-lg bg-white shadow-sm focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      toggleQuickReplyMode(t.id)
                    }}
                    className="shrink-0 pl-2.5 pr-1 h-full flex items-center justify-center bg-transparent text-primary text-xs font-medium hover:text-primary/80 transition-colors"
                  >
                    {quickReplyModes[t.id] ?? '등록'}
                  </button>
                  <input
                    ref={quickReplyInputRef}
                    type="text"
                    value={quickReplyValues[t.id] ?? ''}
                    onChange={(e) =>
                      setQuickReplyValues((prev) => ({ ...prev, [t.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      e.stopPropagation()
                      if (e.key === 'Escape') closeQuickReply()
                      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                        e.preventDefault()
                        const next = quickReplyModeRef.current === '수정' ? '등록' : '수정'
                        quickReplyModeRef.current = next
                        toggleQuickReplyMode(t.id)
                      }
                      if (e.key === 'Enter') {
                        const content = (quickReplyValues[t.id] ?? '').trim()
                        if (content && onSendChatMessage) {
                          e.preventDefault()
                          const mode = quickReplyModeRef.current
                          const action = mode === '수정' ? '내용수정' : '서브등록'
                          const msg = `${t.id} ${action} : ${content}`
                          onSendChatMessage(msg)
                          setQuickReplyValues((prev) => ({ ...prev, [t.id]: '' }))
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
                  toggleQuickReply(t.id)
                }}
                className="p-1.5 transition-colors rounded-lg shrink-0"
                title="빠른명령"
              >
                <QuickReplyIcon
                  size={16}
                  className={
                    quickReplyOpenId === t.id ? 'text-primary' : 'text-[#DBDBDB] dark:text-[#0E0E0E] hover:text-primary'
                  }
                />
              </button>
            </div>
          </div>
          )
        })}
      </div>
    </div>
  )
}
