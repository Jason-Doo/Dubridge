import { useState, useRef, useEffect, type ReactNode } from 'react'
import { useScrollbarVisibility } from '../hooks/useScrollbarVisibility'
import DateRangePicker from './DateRangePicker'
import { PinnedIcon } from './icons'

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

function normalizeToYYYYMMDD(value: string, refDate: Date = new Date()): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const digits = trimmed.replace(/\D/g, '')
  const year = refDate.getFullYear()
  const month = refDate.getMonth() + 1
  const lastDay = new Date(year, month, 0).getDate()

  if (digits.length === 6) {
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
    const m = parseInt(digits.slice(0, 2), 10)
    const d = parseInt(digits.slice(2, 4), 10)
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      const date = new Date(year, m - 1, d)
      if (!isNaN(date.getTime()) && date.getDate() === d) return formatDateStr(date)
    }
  } else if (digits.length === 3) {
    const m = parseInt(digits.slice(0, 1), 10)
    const d = parseInt(digits.slice(1, 3), 10)
    if (m >= 1 && m <= 9 && d >= 1 && d <= 31) {
      const date = new Date(year, m - 1, d)
      if (!isNaN(date.getTime()) && date.getDate() === d) return formatDateStr(date)
    }
  } else if (digits.length === 1 || digits.length === 2) {
    if (trimmed[0] === '0') return null
    const d = parseInt(digits, 10)
    if (d >= 1 && d <= lastDay) {
      const date = new Date(year, month - 1, d)
      return formatDateStr(date)
    }
  } else if (digits.length === 8) {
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

function matchesKeyword(
  keyword: string,
  item: { workType?: string; category: string; startDate: string; endDate: string; status: string; content: string; plan: string; reply: string; remark: string }
): boolean {
  const k = keyword.trim().toLowerCase()
  if (!k) return true
  const searchText = [
    item.workType ?? '',
    item.category,
    item.startDate,
    item.endDate,
    item.status,
    item.content,
    item.plan,
    item.reply,
    item.remark,
  ].join(' ')
  return searchText.toLowerCase().includes(k)
}

const MOCK_ITEMS = [
  {
    id: 1,
    workType: '체크',
    category: '케이스',
    status: '처리대기',
    statusStyle: 'text-gray-700',
    startDate: '2026-02-24',
    endDate: '2026-02-28',
    content: 'SUITMASTER MF360 단종 모델 재생산 가능 여부 체크 및 회신',
    plan: '공장에 재생산 가능 여부 체크 및 회신',
    reply: '위챗 공장 문의 완료 : MF360 최근 단가 및 MOQ확인 요청함. (공장 답변: 28일 복귀 후 확인 예정)',
    remark: '2026-02-25 개발등록 건 병합됨',
  },
  {
    id: 2,
    workType: '검토',
    category: '케이스',
    status: '피드백필요',
    statusStyle: 'text-gray-800',
    startDate: '2026-02-24',
    endDate: '2026-02-28',
    content: 'SUITMASTER MF360 단종 모델 재생산 가능 여부 체크 및 회신',
    plan: '공장에 재생산 가능 여부 체크 및 회신',
    reply: '위챗 공장 문의 완료 : MF360 최근 단가 및 MOQ확인 요청함. (공장 답변: 28일 복귀 후 확인 예정)',
    remark: '2026-02-25 개발등록 건 병합됨',
  },
  {
    id: 3,
    workType: '체크',
    category: '케이스',
    status: '처리대기',
    statusStyle: 'text-gray-700',
    startDate: '2026-02-24',
    endDate: '2026-02-28',
    content: 'SUITMASTER MF360 단종 모델 재생산 가능 여부 체크 및 회신',
    plan: '공장에 재생산 가능 여부 체크 및 회신',
    reply: '위챗 공장 문의 완료 : MF360 최근 단가 및 MOQ확인 요청함. (공장 답변: 28일 복귀 후 확인 예정)',
    remark: '2026-02-25 개발등록 건 병합됨',
  },
]

interface ChecklistPanelProps {
  viewMode?: 'split' | 'full'
  keyword?: string
  onKeywordChange?: (v: string) => void
  startDate?: Date | null
  onStartDateChange?: (d: Date | null) => void
  endDate?: Date | null
  onEndDateChange?: (d: Date | null) => void
}

export default function ChecklistPanel({
  viewMode = 'split',
  keyword: keywordProp = '',
  onKeywordChange,
  startDate: startDateProp = null,
  onStartDateChange,
  endDate: endDateProp = null,
  onEndDateChange,
}: ChecklistPanelProps) {
  const scrollRef = useScrollbarVisibility<HTMLDivElement>()
  const periodRef = useRef<HTMLDivElement>(null)
  const keywordInputRef = useRef<HTMLInputElement>(null)
  const endInputRef = useRef<HTMLInputElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [dateRangeOpen, setDateRangeOpen] = useState(false)
  const startDate = startDateProp
  const endDate = endDateProp
  const keyword = keywordProp
  const [startInputValue, setStartInputValue] = useState('')
  const [endInputValue, setEndInputValue] = useState('')
  const [savedStartValue, setSavedStartValue] = useState<string | null>(null)
  const [savedEndValue, setSavedEndValue] = useState<string | null>(null)
  const [pinnedIds, setPinnedIds] = useState<Set<number>>(new Set())
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set(MOCK_ITEMS.map((x) => x.id)))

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

  const filteredItems = MOCK_ITEMS.filter((c) => {
    if (!matchesKeyword(keyword, c)) return false
    if (startDate || endDate) {
      const cardStart = c.startDate
      const cardEnd = c.endDate
      const filterStart = startDate ? formatDateStr(startDate) : ''
      const filterEnd = endDate ? formatDateStr(endDate) : ''
      if (filterStart && cardEnd < filterStart) return false
      if (filterEnd && cardStart > filterEnd) return false
    }
    return true
  })

  const sortedItems = [...filteredItems].sort((a, b) => {
    const aPinned = pinnedIds.has(a.id)
    const bPinned = pinnedIds.has(b.id)
    if (aPinned && !bPinned) return -1
    if (!aPinned && bPinned) return 1
    return 0
  })

  const togglePin = (id: number) => {
    setPinnedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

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
    const onFocusSearch = () => keywordInputRef.current?.focus()
    window.addEventListener('app:focus-search', onFocusSearch)
    return () => window.removeEventListener('app:focus-search', onFocusSearch)
  }, [])

  return (
    <div className="flex flex-col h-full overflow-hidden bg-surface-bg">
      <div className="w-full px-4 pt-4 pb-4 shrink-0 grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-w-0 overflow-visible">
        <div aria-hidden />
        <div className="flex justify-center min-w-0 overflow-visible">
          <div className="relative w-full max-w-[275px] min-w-[180px] h-[37px] rounded-[18.5px] border border-surface-search bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary">
            <input
              ref={keywordInputRef}
              type="text"
              placeholder="키워드 입력"
              value={keyword}
              onChange={(e) => onKeywordChange?.(e.target.value)}
              className="w-full h-full pl-4 pr-11 py-2 text-sm bg-transparent border-0 rounded-[18.5px] focus:outline-none"
            />
            <button
              type="button"
              className={`absolute right-2 top-1/2 -translate-y-1/2 p-1.5 transition-colors ${keyword.trim() ? 'text-primary' : 'text-gray-400'}`}
              title="검색"
            >
              <svg width="15" height="17" viewBox="0 0 15 17" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M13.3333 0C14.2538 0 15 0.737115 15 1.64639V2.90722C15 3.1271 14.911 3.33675 14.7547 3.4905L10 7.82544V13.8955C10 14.4738 9.69284 15.0097 9.19083 15.3073L6.26208 16.5492C5.86743 16.7831 5.35555 16.6567 5.11876 16.2669C5.04105 16.1389 5 15.9925 5 15.8433V7.82544L0.299846 3.53962C0.109853 3.38322 0 3.15153 0 2.90722V1.64639C0 0.737115 0.746192 0 1.66667 0H13.3333ZM13.3333 1.2348H1.66667C1.45299 1.2348 1.27687 1.39369 1.2528 1.59839L1.25 1.64639V2.64062C1.25 2.68766 1.26988 2.73251 1.30473 2.7641L6.19527 7.19748C6.23012 7.22907 6.25 7.27392 6.25 7.32096V14.8751C6.25 14.9672 6.32462 15.0418 6.41667 15.0418C6.43678 15.0418 6.45673 15.0381 6.47555 15.031L8.54771 14.2484C8.65752 14.1834 8.73004 14.0726 8.74646 13.9491L8.75 13.8955V7.32095C8.75 7.27392 8.76987 7.22907 8.80472 7.19748L13.6953 2.76369C13.7301 2.7321 13.75 2.68725 13.75 2.64022V1.64639C13.75 1.43531 13.5892 1.26134 13.3819 1.23756L13.3333 1.2348ZM15 13.3429V14.2443C15 14.3364 14.9254 14.411 14.8333 14.411H11.8333C11.7413 14.411 11.6667 14.3364 11.6667 14.2443V13.3429C11.6667 13.2508 11.7413 13.1762 11.8333 13.1762H14.8333C14.9254 13.1762 15 13.2508 15 13.3429ZM15 10.8733V11.7748C15 11.8668 14.9254 11.9414 14.8333 11.9414H11.8333C11.7413 11.9414 11.6667 11.8668 11.6667 11.7748V10.8733C11.6667 10.7812 11.7413 10.7066 11.8333 10.7066H14.8333C14.9254 10.7066 15 10.7812 15 10.8733ZM15 8.4037V9.30516C15 9.39721 14.9254 9.47183 14.8333 9.47183H11.8333C11.7413 9.47183 11.6667 9.39721 11.6667 9.30516V8.4037C11.6667 8.31165 11.7413 8.23704 11.8333 8.23704H14.8333C14.9254 8.23704 15 8.31165 15 8.4037Z" fill="currentColor" />
              </svg>
            </button>
          </div>
        </div>
        <div className={`flex justify-end min-w-0 ${expanded ? 'relative z-10' : ''}`} ref={periodRef}>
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

      <div
        ref={scrollRef}
        className={`flex-1 overflow-y-auto pl-4 pr-[10px] pb-4 ${
          viewMode === 'full'
            ? 'grid grid-cols-2 gap-4 content-start'
            : 'space-y-4'
        }`}
      >
        {sortedItems.map((c) => (
          <div
            key={c.id}
            role="button"
            tabIndex={0}
            onClick={() => toggleExpand(c.id)}
            onKeyDown={(e) => e.key === 'Enter' && toggleExpand(c.id)}
            className="relative bg-white rounded-[15px] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] transition-shadow cursor-pointer"
          >
            <div
              className={`px-[15px] py-[5px] grid grid-cols-[1fr_auto_1fr] items-center gap-3 shrink-0 ${
                c.status === '처리대기' ? 'bg-status-pending' : 'bg-orange-100'
              }`}
            >
              {/* 왼쪽: 업무타입, 카테고리 */}
              <div className="flex justify-start items-center gap-2 min-w-0">
                <span className={`text-xs font-medium shrink-0 leading-none -mt-px ${c.statusStyle}`}>
                  {highlightMatches('workType' in c ? c.workType : c.status, keyword)}
                </span>
                <span className="text-xs text-gray-600 leading-none -mt-px">·</span>
                <span className="text-xs font-medium text-gray-900 truncate leading-none -mt-px">
                  {highlightMatches(c.category, keyword)}
                </span>
              </div>
              {/* 중앙: 등록일(달력아이콘) */}
              <div className="flex justify-center items-center min-w-0">
                <span className="text-xs text-gray-500 flex items-center gap-1 leading-none -mt-px">
                  <svg width="14" height="15" viewBox="0 0 14 15" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0 text-gray-500">
                    <path d="M9.33333 0.666626V3.33329M4 0.666626V3.33329M0.666664 5.99996H12.6667M2 1.99996H11.3333C12.0697 1.99996 12.6667 2.59691 12.6667 3.33329V12.6666C12.6667 13.403 12.0697 14 11.3333 14H2C1.26362 14 0.666664 13.403 0.666664 12.6666V3.33329C0.666664 2.59691 1.26362 1.99996 2 1.99996Z" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {highlightMatches(c.startDate, keyword)}
                </span>
              </div>
              {/* 우측: 핀셋(카드고정) */}
              <div className="flex justify-end items-center min-w-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    togglePin(c.id)
                  }}
                  className={`p-1.5 flex items-center justify-center transition-colors rounded-lg shrink-0 ${
                    pinnedIds.has(c.id)
                      ? c.status === '처리대기'
                        ? 'text-pin-pending-hover'
                        : 'text-pin-feedback-hover'
                      : c.status === '처리대기'
                        ? 'text-pin-pending hover:text-pin-pending-hover'
                        : 'text-pin-feedback hover:text-pin-feedback-hover'
                  }`}
                  title={pinnedIds.has(c.id) ? '상단고정 해제' : '상단고정'}
                >
                  {pinnedIds.has(c.id) ? (
                    <PinnedIcon size={10} className="fill-current" />
                  ) : (
                    <svg width="10" height="13" viewBox="0 0 10 13" fill="none" xmlns="http://www.w3.org/2000/svg" className="fill-current">
                      <path fillRule="evenodd" clipRule="evenodd" d="M2.66663 5.00407e-07C2.40648 -9.49959e-06 2.17367 -2.9495e-05 1.9867 0.0171205C1.79641 0.0345805 1.56137 0.0755005 1.35488 0.224481C1.08344 0.420311 0.907261 0.72161 0.869681 1.0542C0.841101 1.30721 0.920681 1.53212 0.998781 1.70652C1.07552 1.87789 1.18967 2.08075 1.31727 2.30749L1.82464 3.20927V5.05208L0.731631 6.41831C0.537311 6.66118 0.367791 6.87306 0.249521 7.05195C0.133751 7.22706 0.000310692 7.46461 6.92238e-07 7.7481C-0.000389308 8.10975 0.164031 8.45188 0.446671 8.67748C0.668231 8.85438 0.937081 8.89858 1.14615 8.91748C1.35974 8.93688 1.63102 8.93688 1.9421 8.93688H4.01189V12.1244C4.01189 12.4351 4.26373 12.6869 4.57439 12.6869C4.88505 12.6869 5.13689 12.4351 5.13689 12.1244V8.93688H7.20716C7.51816 8.93688 7.78946 8.93688 8.00306 8.91748C8.21206 8.89858 8.48096 8.85438 8.70256 8.67748C8.98516 8.45188 9.14956 8.10976 9.14916 7.74812C9.14886 7.46463 9.01546 7.22709 8.89966 7.05197C8.78146 6.87307 8.61196 6.66125 8.41766 6.41837L7.32466 5.05208V3.20927L7.83196 2.3075C7.95956 2.08075 8.07376 1.8779 8.15046 1.70652C8.22856 1.53212 8.30816 1.30721 8.27956 1.0542C8.24196 0.72161 8.06586 0.420311 7.79436 0.224481C7.58786 0.0755005 7.35286 0.0345805 7.16256 0.0171205C6.9756 -2.9495e-05 6.74286 -9.49959e-06 6.48271 5.00407e-07H2.66663ZM1.9952 1.21803C1.98725 1.2039 1.98609 1.19413 1.98628 1.18692C1.9865 1.17803 1.9892 1.16698 1.99572 1.15583C2.00223 1.14469 2.01054 1.13692 2.01818 1.13236C2.02437 1.12867 2.03346 1.12488 2.04967 1.12488H7.09956C7.11576 1.12488 7.12486 1.12867 7.13106 1.13236C7.13876 1.13692 7.14706 1.14469 7.15356 1.15583C7.16006 1.16698 7.16276 1.17803 7.16296 1.18692C7.16316 1.19413 7.16196 1.2039 7.15406 1.21803L6.27189 2.78595C6.22451 2.87016 6.19962 2.96515 6.19962 3.06177V5.24927C6.19962 5.377 6.24309 5.50092 6.32288 5.60066L8.01046 7.71023C8.02256 7.72531 8.02456 7.73533 8.02516 7.74173C8.02596 7.75057 8.02446 7.76298 8.01806 7.77635C8.01156 7.78971 8.00286 7.79866 7.99546 7.80354C7.99006 7.80709 7.98096 7.81177 7.96166 7.81177H1.18749C1.16818 7.81177 1.1591 7.80709 1.15373 7.80354C1.14632 7.79866 1.13758 7.78971 1.13116 7.77635C1.12474 7.76298 1.12321 7.75057 1.12403 7.74173C1.12462 7.73533 1.12663 7.72531 1.13869 7.71023L2.82637 5.60067C2.90616 5.50093 2.94964 5.377 2.94964 5.24927V3.06177C2.94964 2.96515 2.92475 2.87016 2.87737 2.78595L1.9952 1.21803Z" fill="currentColor" />
                    </svg>
                  )}
                </button>
              </div>
            </div>
            {!expandedIds.has(c.id) && (
              <div className="px-[15px] py-3 text-sm text-gray-800 overflow-hidden max-h-[2.6em] leading-snug border-t border-gray-100">
                {highlightMatches(c.content, keyword)}
              </div>
            )}
            <div
              className="grid transition-[grid-template-rows] duration-200 ease-out"
              style={{ gridTemplateRows: expandedIds.has(c.id) ? '1fr' : '0fr' }}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="px-[15px] pt-4 pb-4 border-t border-gray-100">
                  <div className="space-y-4 text-sm">
                    <div className="flex gap-3">
                      <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">내용</span>
                      <p className="flex-1 min-w-0 text-gray-800 leading-relaxed">{highlightMatches(c.content, keyword)}</p>
                    </div>
                    <div className="flex gap-3">
                      <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">처리방안</span>
                      <p className="flex-1 min-w-0 text-gray-800 leading-relaxed">{highlightMatches(c.plan, keyword)}</p>
                    </div>
                    <div className="flex gap-3">
                      <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">답변</span>
                      <p className="flex-1 min-w-0 text-gray-800 leading-relaxed">{highlightMatches(c.reply, keyword)}</p>
                    </div>
                    <div className="flex gap-3">
                      <span className="shrink-0 w-[64px] text-gray-500 font-medium text-xs pt-0.5">비고</span>
                      <p className="flex-1 min-w-0 text-gray-800 leading-relaxed">{highlightMatches(c.remark, keyword)}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
