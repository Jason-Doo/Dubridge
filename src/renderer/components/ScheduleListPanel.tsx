import { useState, useMemo, useCallback, useEffect, useRef, type ReactNode } from 'react'
import { PinnedIcon, QuickReplyIcon } from './icons'
import { useSchedules } from '../hooks/useSchedules'
import { fetchHolidays } from '../lib/holidays'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const WEEKDAYS_FULL = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']
const MONTH_NAMES = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월']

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

function formatDateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function addDaysToDateKey(dateKey: string, delta: number): string {
  const [y, m, day] = dateKey.split('-').map(Number)
  const d = new Date(y, m - 1, day)
  d.setDate(d.getDate() + delta)
  return formatDateKey(d)
}

function getDateLabel(d: Date): { base: string; suffix: string; isBold: boolean } {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(d)
  target.setHours(0, 0, 0, 0)
  const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
  let suffix = ''
  let isBold = false
  if (diff === -1) {
    suffix = ' 어제'
    isBold = true
  } else if (diff === 0) {
    suffix = ' 오늘'
    isBold = true
  } else if (diff === 1) {
    suffix = ' 내일'
    isBold = true
  }
  const weekDay = WEEKDAYS[d.getDay()]
  const base = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${weekDay})`
  return { base, suffix, isBold }
}

function PrevDayIcon({ className }: { className?: string }) {
  return (
    <svg width="13" height="15" viewBox="0 0 13 15" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path
        d="M1 8.93115C-0.333331 8.16135 -0.333334 6.23685 0.999999 5.46705L10 0.270893C11.3333 -0.498907 13 0.463343 13 2.00294L13 12.3952C13 13.9348 11.3333 14.8971 10 14.1273L1 8.93115Z"
        fill="currentColor"
      />
    </svg>
  )
}

function CalendarIcon({ className }: { className?: string }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path d="M16.3779 0C17.8709 1.28839e-05 19.0809 1.21021 19.0811 2.70312V16.3779C19.0808 17.8708 17.8709 19.081 16.3779 19.0811H2.70312C1.21043 19.0808 0.000270502 17.8707 0 16.3779V2.70312C0.000196264 1.21036 1.21038 0.000269867 2.70312 0H16.3779ZM1.5 16.3779C1.50027 17.0422 2.03885 17.5808 2.70312 17.5811H16.3779C17.0425 17.581 17.5808 17.0424 17.5811 16.3779V4.75098H1.5V16.3779ZM4 16H3V15H4V16ZM6 16H5V15H6V16ZM8 16H7V15H8V16ZM10 16H9V15H10V16ZM12 16H11V15H12V16ZM14 16H13V15H14V16ZM4 14H3V13H4V14ZM6 14H5V13H6V14ZM8 14H7V13H8V14ZM10 14H9V13H10V14ZM12 14H11V13H12V14ZM14 14H13V13H14V14ZM16 14H15V13H16V14ZM4 12H3V11H4V12ZM6 12H5V11H6V12ZM8 12H7V11H8V12ZM10 12H9V11H10V12ZM12 12H11V11H12V12ZM14 12H13V11H14V12ZM16 12H15V11H16V12ZM8 10H7V9H8V10ZM10 10H9V9H10V10ZM12 10H11V9H12V10ZM14 10H13V9H14V10ZM16 10H15V9H16V10ZM4 7H3V6H4V7ZM6 7H5V6H6V7ZM8 7H7V6H8V7ZM10 7H9V6H10V7ZM12 7H11V6H12V7ZM14 7H13V6H14V7ZM16 7H15V6H16V7ZM2.70312 1.5C2.03881 1.50027 1.5002 2.03879 1.5 2.70312V3.25098H17.5811V2.70312C17.5809 2.03862 17.0425 1.50001 16.3779 1.5H2.70312Z" fill="currentColor" />
    </svg>
  )
}

function NextDayIcon({ className }: { className?: string }) {
  return (
    <svg width="13" height="15" viewBox="0 0 13 15" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path
        d="M12 5.46704C13.3333 6.23684 13.3333 8.16135 12 8.93115L3 14.1273C1.66667 14.8971 -7.31543e-07 13.9349 -6.64245e-07 12.3952L-2.09983e-07 2.00295C-1.42685e-07 0.463345 1.66667 -0.498908 3 0.270893L12 5.46704Z"
        fill="currentColor"
      />
    </svg>
  )
}

function AlertOnIcon({ className }: { className?: string }) {
  return (
    <svg width="10" height="12" viewBox="0 0 10 12" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M7.12598 0.24491C7.89551 -0.30052 9.00276 0.104523 9.1709 1.06913C9.44586 2.64885 9.58885 4.27374 9.58887 5.93143C9.58887 7.58913 9.44584 9.21403 9.1709 10.7937C9.00288 11.7585 7.89559 12.1635 7.12598 11.618L4.97461 10.0935C4.76093 9.94205 4.50512 9.86016 4.24316 9.86014H2.19824C0.984536 9.86014 0.000117236 8.87659 0 7.66288V4.19999C0.000350974 2.9865 0.984675 2.00272 2.19824 2.00272H4.24316C4.50513 2.00271 4.76089 1.92083 4.97461 1.76932L7.12598 0.24491ZM8.25098 1.22929C8.20664 0.975777 7.90531 0.836556 7.66602 1.00565L5.51465 2.53104C5.14317 2.79437 4.6985 2.9363 4.24316 2.93632H2.19824C1.50012 2.93632 0.933945 3.50194 0.933594 4.19999V7.66288C0.933711 8.36114 1.49997 8.92753 2.19824 8.92753H4.24316C4.69848 8.92754 5.14315 9.06844 5.51465 9.33182L7.66602 10.8572C7.90541 11.0266 8.20678 10.8874 8.25098 10.6336C8.51675 9.10652 8.65527 7.53525 8.65527 5.93143C8.65526 4.52823 8.54927 3.15 8.34473 1.80448L8.25098 1.22929Z"
        fill="currentColor"
      />
    </svg>
  )
}

function AlertOffIcon({ className }: { className?: string }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6.34961 0.309066C6.84386 0.0555447 7.37719 -0.110576 7.92676 0.0873865C8.10159 0.150418 8.26864 0.240359 8.41797 0.351058H8.41895C8.87101 0.686677 9.05206 1.20312 9.14844 1.75145C9.20535 2.07561 8.98915 2.38478 8.66504 2.44188C8.34089 2.49869 8.03163 2.28164 7.97461 1.9575C7.91455 1.61593 7.83872 1.45453 7.77148 1.37059L7.70801 1.30907C7.65069 1.26656 7.58647 1.23155 7.52246 1.20848C7.44834 1.18185 7.29765 1.16233 6.89355 1.36961C6.48857 1.57739 5.9704 1.93696 5.21289 2.46434L5.08496 2.55321C4.85192 2.71546 4.67811 2.83883 4.48633 2.92821C4.30721 3.01161 4.11805 3.07128 3.92383 3.10594C3.71525 3.1431 3.50404 3.1411 3.22559 3.1411C2.36536 3.1411 2.13005 3.15597 1.93262 3.25243C1.73288 3.35012 1.50507 3.5729 1.39453 3.78954C1.28087 4.01254 1.25641 4.24201 1.21094 5.02977C1.19867 5.24235 1.19141 5.44591 1.19141 5.63036C1.19141 5.81481 1.19867 6.01845 1.21094 6.23094C1.25642 7.01896 1.28078 7.24818 1.39453 7.47118C1.50512 7.68791 1.73294 7.91071 1.93262 8.00828C2.13002 8.10475 2.36535 8.11961 3.22559 8.11961C3.50406 8.11961 3.71525 8.11762 3.92383 8.15477C4.11821 8.18942 4.30728 8.24914 4.48633 8.3325H4.4873C4.67888 8.4219 4.85193 8.54527 5.08496 8.7075L5.21289 8.79637C5.97047 9.3238 6.48855 9.68332 6.89355 9.8911C7.29754 10.0983 7.44834 10.0788 7.52246 10.0522C7.5865 10.0292 7.65081 9.99404 7.70801 9.95164L7.77148 9.89012C7.83869 9.8062 7.91455 9.64468 7.97461 9.30321C8.03159 8.979 8.34084 8.76198 8.66504 8.81883C8.98919 8.87593 9.20541 9.18506 9.14844 9.50926C9.05206 10.0575 8.87098 10.5741 8.41895 10.9097H8.41797C8.26859 11.0204 8.10145 11.1103 7.92676 11.1733C7.37721 11.3713 6.84383 11.2052 6.34961 10.9516C6.10275 10.825 5.83005 10.6576 5.52832 10.4585L4.53125 9.77489L4.40332 9.68602C4.137 9.5006 4.05961 9.44956 3.98242 9.41356C3.89621 9.37347 3.80632 9.34493 3.71484 9.3286H3.71387C3.63296 9.31424 3.54416 9.312 3.22559 9.312C2.48054 9.312 1.91211 9.32534 1.40918 9.07957C0.969089 8.86454 0.556793 8.45171 0.333008 8.01317C0.0808286 7.51903 0.061081 7.00232 0.0205078 6.2993C0.00731338 6.07075 3.31298e-06 5.84367 0 5.63036C2.41874e-07 5.41705 0.00731734 5.19003 0.0205078 4.96141C0.0610824 4.25843 0.0809342 3.74168 0.333008 3.24754C0.556805 2.80896 0.969197 2.3962 1.40918 2.18114C1.91208 1.93545 2.48053 1.94871 3.22559 1.94871C3.54415 1.94871 3.63299 1.94647 3.71387 1.93211C3.80577 1.91573 3.897 1.88738 3.9834 1.84715C4.06032 1.81126 4.1375 1.75976 4.40332 1.57469L4.53125 1.48582C5.25926 0.978972 5.85584 0.562385 6.34961 0.309066ZM10.2432 3.32079C10.476 3.08839 10.8532 3.08823 11.0859 3.32079C11.3186 3.55361 11.3187 3.93178 11.0859 4.16454L9.61914 5.63036L11.0859 7.09715C11.3183 7.33 11.3186 7.70725 11.0859 7.93993C10.8533 8.17254 10.476 8.17231 10.2432 7.93993L8.77637 6.47313L7.31055 7.93993C7.07778 8.17262 6.6996 8.17255 6.4668 7.93993C6.23425 7.70724 6.23445 7.32996 6.4668 7.09715L7.93262 5.63036L6.4668 4.16454C6.234 3.93174 6.23405 3.5536 6.4668 3.32079C6.69961 3.08797 7.07773 3.08797 7.31055 3.32079L8.77637 4.78661L10.2432 3.32079Z"
        fill="currentColor"
      />
    </svg>
  )
}

interface ScheduleItem {
  id: string
  type: string
  datetime: string
  requester: string
  content: string
  location: string
  remark: string
  cancelled?: boolean
}

function matchesScheduleKeyword(keyword: string, item: ScheduleItem): boolean {
  const k = keyword.trim().toLowerCase()
  if (!k) return true
  const searchText = [item.type, item.datetime, item.requester, item.content, item.location, item.remark].join(' ')
  return searchText.toLowerCase().includes(k)
}

function getStatusLabel(item: ScheduleItem): string {
  if (item.cancelled) return '취소'
  const scheduleDate = new Date(item.datetime)
  const now = new Date()
  const diffMs = scheduleDate.getTime() - now.getTime()
  const diffMins = Math.floor(diffMs / (1000 * 60))
  const diffHours = Math.floor(diffMins / 60)
  if (diffMs < -60 * 60 * 1000) return '종료'
  if (diffMs < 0) return '진행중'
  if (diffMins < 60) return `${diffMins}분 후`
  if (diffHours < 24) return `${diffHours}시간 ${diffMins % 60}분 후`
  return '남은시간'
}

function hasScheduleOnDate(schedulesByDate: Record<string, ScheduleItem[]>, d: Date): boolean {
  const key = formatDateKey(d)
  const items = schedulesByDate[key] ?? []
  return items.length > 0
}

const MS_PER_DAY = 86400000

/** center 기준 다음 10일 내 일정이 있는 가장 빠른 날짜. 없으면 center+10 */
function findNextDateWithSchedule(center: Date, schedulesByDate: Record<string, ScheduleItem[]>): Date {
  const start = new Date(center)
  start.setDate(start.getDate() + 1)
  start.setHours(0, 0, 0, 0)
  const end = new Date(center)
  end.setDate(end.getDate() + 10)
  end.setHours(0, 0, 0, 0)
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    if (hasScheduleOnDate(schedulesByDate, d)) return new Date(d)
  }
  const fallback = new Date(center)
  fallback.setDate(fallback.getDate() + 10)
  return fallback
}

/** center 기준 이전 10일 내 일정이 있는 가장 가까운 날짜. 없으면 center-10 */
function findPrevDateWithSchedule(center: Date, schedulesByDate: Record<string, ScheduleItem[]>): Date {
  const start = new Date(center)
  start.setDate(start.getDate() - 1)
  start.setHours(0, 0, 0, 0)
  const end = new Date(center)
  end.setDate(end.getDate() - 10)
  end.setHours(0, 0, 0, 0)
  for (let d = new Date(start); d >= end; d.setDate(d.getDate() - 1)) {
    if (hasScheduleOnDate(schedulesByDate, d)) return new Date(d)
  }
  const fallback = new Date(center)
  fallback.setDate(fallback.getDate() - 10)
  return fallback
}

/** schedules를 날짜별로 그룹핑 */
function groupSchedulesByDate(schedules: ScheduleItem[]): Record<string, ScheduleItem[]> {
  const result: Record<string, ScheduleItem[]> = {}
  for (const s of schedules) {
    const key = s.datetime.slice(0, 10)
    if (!result[key]) result[key] = []
    result[key].push(s)
  }
  for (const key of Object.keys(result)) {
    result[key].sort((a, b) => a.datetime.localeCompare(b.datetime))
  }
  return result
}

interface ScheduleListPanelProps {
  viewMode?: 'split' | 'full'
  keyword?: string
  onKeywordChange?: (v: string) => void
  onSendChatMessage?: (content: string) => void
  calendarMode?: boolean
  onCalendarModeChange?: (v: boolean) => void
}

export default function ScheduleListPanel({
  viewMode = 'split',
  keyword: keywordProp = '',
  onKeywordChange,
  onSendChatMessage,
  calendarMode: calendarModeProp = false,
  onCalendarModeChange,
}: ScheduleListPanelProps) {
  const [selectedDate, setSelectedDate] = useState(() => new Date())
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(new Set())
  const [alertOffIds, setAlertOffIds] = useState<Set<string>>(new Set())
  const [filterExpanded, setFilterExpanded] = useState(false)
  const [quickReplyOpenId, setQuickReplyOpenId] = useState<string | null>(null)
  const [quickReplyValues, setQuickReplyValues] = useState<Record<string, string>>({})
  const calendarMode = calendarModeProp
  const setCalendarMode = onCalendarModeChange ?? (() => {})
  const [calendarViewDate, setCalendarViewDate] = useState(() => new Date())
  const [schedulePopupDate, setSchedulePopupDate] = useState<string | null>(null)
  const [holidayMap, setHolidayMap] = useState<Map<string, string>>(new Map())
  const filterRef = useRef<HTMLDivElement>(null)
  const keywordInputRef = useRef<HTMLInputElement>(null)
  const quickReplyInputRef = useRef<HTMLInputElement>(null)
  const keyword = keywordProp

  const toggleQuickReply = (id: string) => {
    setQuickReplyOpenId((prev) => (prev === id ? null : id))
  }
  const openQuickReply = (id: string) => {
    setQuickReplyOpenId(id)
  }
  const closeQuickReply = () => {
    setQuickReplyOpenId(null)
  }

  const getWindowFromSelected = useCallback((d: Date) => {
    return [-2, -1, 0, 1, 2].map((off) => {
      const x = new Date(d)
      x.setDate(x.getDate() + off)
      return formatDateKey(x)
    })
  }, [])

  const [dateWindow, setDateWindow] = useState<string[]>(() => {
    const d = new Date()
    return [-2, -1, 0, 1, 2].map((off) => {
      const x = new Date(d)
      x.setDate(x.getDate() + off)
      return formatDateKey(x)
    })
  })

  const prevDate = useMemo(() => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() - 1)
    return d
  }, [selectedDate])
  const nextDate = useMemo(() => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() + 1)
    return d
  }, [selectedDate])
  const prevPrevDate = useMemo(() => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() - 2)
    return d
  }, [selectedDate])
  const nextNextDate = useMemo(() => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() + 2)
    return d
  }, [selectedDate])

  const [fetchAnchor, setFetchAnchor] = useState(() => formatDateKey(new Date()))

  useEffect(() => {
    if (calendarMode) return
    const sel = formatDateKey(selectedDate)
    const [ay, am, ad] = fetchAnchor.split('-').map(Number)
    const anchorDate = new Date(ay, am - 1, ad)
    const diff = Math.round((selectedDate.getTime() - anchorDate.getTime()) / (1000 * 60 * 60 * 24))
    if (diff < -15 || diff > 15) {
      setFetchAnchor(sel)
    }
  }, [selectedDate, fetchAnchor, calendarMode])

  const fetchStart = useMemo(() => {
    if (calendarMode) {
      const d = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth(), 1)
      return formatDateKey(d)
    }
    return addDaysToDateKey(fetchAnchor, -30)
  }, [calendarMode, calendarViewDate, fetchAnchor])
  const fetchEnd = useMemo(() => {
    if (calendarMode) {
      const d = new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + 1, 0)
      return formatDateKey(d)
    }
    return addDaysToDateKey(fetchAnchor, 30)
  }, [calendarMode, calendarViewDate, fetchAnchor])

  const { schedules, loading, error, refetch, applyRealtimeChange } = useSchedules({ startDate: fetchStart, endDate: fetchEnd })
  const scheduleData = useMemo(() => groupSchedulesByDate(schedules), [schedules])

  useEffect(() => {
    const handler = (e: Event) => {
      const payload = (e as CustomEvent).detail
      if (payload) applyRealtimeChange(payload)
      else refetch()
    }
    window.addEventListener('app:schedule-changed', handler)
    return () => window.removeEventListener('app:schedule-changed', handler)
  }, [refetch, applyRealtimeChange])

  useEffect(() => {
    if (!calendarMode) return
    const year = String(calendarViewDate.getFullYear())
    let cancelled = false
    fetchHolidays(year)
      .then((res) => {
        if (cancelled || !res?.data) return
        const map = new Map<string, string>()
        for (const h of res.data) {
          const s = String(h.date)
          if (s.length === 8) {
            const key = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`
            map.set(key, h.name ?? '')
          }
        }
        setHolidayMap(map)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [calendarMode, calendarViewDate])

  const goPrevMonth = useCallback(() => {
    setCalendarViewDate((d) => new Date(d.getFullYear(), d.getMonth() - 1))
  }, [])
  const goNextMonth = useCallback(() => {
    setCalendarViewDate((d) => new Date(d.getFullYear(), d.getMonth() + 1))
  }, [])
  const goPrevYear = useCallback(() => {
    setCalendarViewDate((d) => new Date(d.getFullYear() - 1, d.getMonth()))
  }, [])
  const goNextYear = useCallback(() => {
    setCalendarViewDate((d) => new Date(d.getFullYear() + 1, d.getMonth()))
  }, [])

  const calendarDays = useMemo(() => {
    const year = calendarViewDate.getFullYear()
    const month = calendarViewDate.getMonth()
    const first = new Date(year, month, 1)
    const last = new Date(year, month + 1, 0)
    const startPad = first.getDay()
    const total = startPad + last.getDate()
    const rows = Math.ceil(total / 7)
    const result: (Date | null)[] = []
    for (let i = 0; i < startPad; i++) result.push(null)
    for (let d = 1; d <= last.getDate(); d++) result.push(new Date(year, month, d))
    const remainder = rows * 7 - result.length
    for (let i = 0; i < remainder; i++) result.push(null)
    return result
  }, [calendarViewDate])

  const [slideDir, setSlideDir] = useState<'left' | 'right' | null>(null)
  const [slideOffset, setSlideOffset] = useState(1)

  useEffect(() => {
    if (!slideDir && dateWindow.length === 5 && dateWindow[2] !== formatDateKey(selectedDate)) {
      setDateWindow(getWindowFromSelected(selectedDate))
    }
  }, [selectedDate, slideDir, getWindowFromSelected, dateWindow])

  const slideDirRef = useRef(slideDir)
  slideDirRef.current = slideDir

  const slidesRemainingRef = useRef(0)

  const handleSlideTransitionEnd = useCallback(() => {
    const dir = slideDirRef.current
    if (!dir) return
    setDateWindow((prev) => {
      if (dir === 'left') {
        return [prev[1], prev[2], prev[3], prev[4], addDaysToDateKey(prev[4], 1)]
      } else {
        return [addDaysToDateKey(prev[0], -1), prev[0], prev[1], prev[2], prev[3]]
      }
    })
    setSelectedDate((d) => {
      const next = new Date(d)
      next.setDate(next.getDate() + (dir === 'left' ? 1 : -1))
      return next
    })
    setSlideDir(null)
    setSlideOffset(1)
    slidesRemainingRef.current -= 1
    if (slidesRemainingRef.current > 0) {
      setSlideOffset(1)
      setSlideDir(dir)
    }
  }, [])

  const goPrevDay = useCallback(() => {
    if (viewMode === 'full') {
      slidesRemainingRef.current = 0
      setSlideOffset(1)
      setSlideDir('right')
    } else {
      setSelectedDate((d) => {
        const next = new Date(d)
        next.setDate(next.getDate() - 1)
        return next
      })
    }
  }, [viewMode])

  const goNextDay = useCallback(() => {
    if (viewMode === 'full') {
      slidesRemainingRef.current = 0
      setSlideOffset(1)
      setSlideDir('left')
    } else {
      setSelectedDate((d) => {
        const next = new Date(d)
        next.setDate(next.getDate() + 1)
        return next
      })
    }
  }, [viewMode])

  const goPrevDayShift = useCallback(() => {
    const target = findPrevDateWithSchedule(selectedDate, scheduleData)
    const diff = Math.round((selectedDate.getTime() - target.getTime()) / MS_PER_DAY)
    if (viewMode === 'full' && diff > 0) {
      slidesRemainingRef.current = diff
      setSlideOffset(1)
      setSlideDir('right')
    } else if (viewMode !== 'full' || diff <= 0) {
      setSelectedDate(target)
    }
  }, [viewMode, selectedDate, scheduleData])

  const goNextDayShift = useCallback(() => {
    const target = findNextDateWithSchedule(selectedDate, scheduleData)
    const diff = Math.round((target.getTime() - selectedDate.getTime()) / MS_PER_DAY)
    if (viewMode === 'full' && diff > 0) {
      slidesRemainingRef.current = diff
      setSlideOffset(1)
      setSlideDir('left')
    } else if (viewMode !== 'full' || diff <= 0) {
      setSelectedDate(target)
    }
  }, [viewMode, selectedDate, scheduleData])

  const goToToday = useCallback(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const curr = new Date(selectedDate)
    curr.setHours(0, 0, 0, 0)
    const diff = Math.round((today.getTime() - curr.getTime()) / MS_PER_DAY)
    if (diff === 0) return
    if (viewMode === 'full' && diff !== 0) {
      slidesRemainingRef.current = Math.abs(diff)
      setSlideOffset(1)
      setSlideDir(diff > 0 ? 'left' : 'right')
    } else {
      setSelectedDate(new Date(today))
    }
  }, [viewMode, selectedDate])

  useEffect(() => {
    const shouldSkipShortcut = () => {
      const active = document.activeElement
      if (!active) return false
      const tag = active.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || (active as HTMLElement).isContentEditable
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (shouldSkipShortcut()) return
      if (calendarMode) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          if (e.shiftKey) goPrevYear()
          else goPrevMonth()
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          if (e.shiftKey) goNextYear()
          else goNextMonth()
        }
      } else {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          if (e.shiftKey) goPrevDayShift()
          else goPrevDay()
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          if (e.shiftKey) goNextDayShift()
          else goNextDay()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [calendarMode, goPrevDay, goNextDay, goPrevDayShift, goNextDayShift, goPrevMonth, goNextMonth, goPrevYear, goNextYear])

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAlert = (id: string) => {
    setAlertOffIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  useEffect(() => {
    if (filterExpanded) {
      const timer = setTimeout(() => keywordInputRef.current?.focus(), 0)
      return () => clearTimeout(timer)
    }
  }, [filterExpanded])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (filterExpanded && filterRef.current && !filterRef.current.contains(target)) {
        setFilterExpanded(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [filterExpanded])

  useEffect(() => {
    const onFocusSearch = () => {
      setFilterExpanded(true)
      setTimeout(() => keywordInputRef.current?.focus(), 0)
    }
    window.addEventListener('app:focus-search', onFocusSearch)
    return () => window.removeEventListener('app:focus-search', onFocusSearch)
  }, [])

  useEffect(() => {
    if (quickReplyOpenId !== null) {
      const timer = setTimeout(() => quickReplyInputRef.current?.focus(), 0)
      return () => clearTimeout(timer)
    }
  }, [quickReplyOpenId])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (schedulePopupDate) {
          e.preventDefault()
          setSchedulePopupDate(null)
        } else if (quickReplyOpenId !== null) {
          e.preventDefault()
          closeQuickReply()
        }
      }
    }
    window.addEventListener('keydown', handler, true)
    return () => window.removeEventListener('keydown', handler, true)
  }, [quickReplyOpenId, schedulePopupDate])

  const dateLabel = getDateLabel(selectedDate)
  const prevLabel = getDateLabel(prevDate)
  const nextLabel = getDateLabel(nextDate)

  const scheduleContent = error ? (
    <div className="flex-1 flex items-center justify-center text-red-500 text-sm p-4">
      일정을 불러올 수 없습니다: {error.message}
    </div>
  ) : loading ? (
    <div className="flex-1 flex items-center justify-center text-gray-500 text-sm p-4">
      일정 불러오는 중…
    </div>
  ) : null

  const renderScheduleCard = (item: ScheduleItem) => (
    <div
      key={item.id}
      className="relative bg-white rounded-[15px] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.06)] hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] transition-shadow shrink-0"
    >
      <div className="px-[15px] py-[5px] grid grid-cols-[1fr_60%_1fr] items-center gap-3 shrink-0 bg-status-pending">
        <div className="flex justify-start items-center min-w-0">
          <span className="text-xs font-medium text-gray-700 leading-none -mt-px">{highlightMatches(item.type, keyword)}</span>
        </div>
        <div className="flex justify-center items-center min-w-0">
          <span className="text-xs text-gray-500 leading-none -mt-px">{highlightMatches(getStatusLabel(item), keyword)}</span>
        </div>
        <div className="flex justify-end items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); toggleAlert(item.id) }}
            className={`p-1.5 transition-colors rounded-lg shrink-0 ${alertOffIds.has(item.id) ? 'text-black' : 'text-pin-pending hover:text-pin-pending-hover'}`}
            title={alertOffIds.has(item.id) ? '알림 켜기' : '알림 끄기'}
          >
            {alertOffIds.has(item.id) ? <AlertOffIcon /> : <AlertOnIcon />}
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); togglePin(item.id) }}
            className="p-1.5 text-pin-pending hover:text-pin-pending-hover transition-colors rounded-lg shrink-0"
            title={pinnedIds.has(item.id) ? '상단고정 해제' : '상단고정'}
          >
            {pinnedIds.has(item.id) ? (
              <PinnedIcon size={10} className="fill-current" />
            ) : (
              <svg width="10" height="13" viewBox="0 0 10 13" fill="none" xmlns="http://www.w3.org/2000/svg" className="fill-current">
                <path fillRule="evenodd" clipRule="evenodd" d="M2.66663 5.00407e-07C2.40648 -9.49959e-06 2.17367 -2.9495e-05 1.9867 0.0171205C1.79641 0.0345805 1.56137 0.0755005 1.35488 0.224481C1.08344 0.420311 0.907261 0.72161 0.869681 1.0542C0.841101 1.30721 0.920681 1.53212 0.998781 1.70652C1.07552 1.87789 1.18967 2.08075 1.31727 2.30749L1.82464 3.20927V5.05208L0.731631 6.41831C0.537311 6.66118 0.367791 6.87306 0.249521 7.05195C0.133751 7.22706 0.000310692 7.46461 6.92238e-07 7.7481C-0.000389308 8.10975 0.164031 8.45188 0.446671 8.67748C0.668231 8.85438 0.937081 8.89858 1.14615 8.91748C1.35974 8.93688 1.63102 8.93688 1.9421 8.93688H4.01189V12.1244C4.01189 12.4351 4.26373 12.6869 4.57439 12.6869C4.88505 12.6869 5.13689 12.4351 5.13689 12.1244V8.93688H7.20716C7.51816 8.93688 7.78946 8.93688 8.00306 8.91748C8.21206 8.89858 8.48096 8.85438 8.70256 8.67748C8.98516 8.45188 9.14956 8.10976 9.14916 7.74812C9.14886 7.46463 9.01546 7.22709 8.89966 7.05197C8.78146 6.87307 8.61196 6.66125 8.41766 6.41837L7.32466 5.05208V3.20927L7.83196 2.3075C7.95956 2.08075 8.07376 1.8779 8.15046 1.70652C8.22856 1.53212 8.30816 1.30721 8.27956 1.0542C8.24196 0.72161 8.06586 0.420311 7.79436 0.224481C7.58786 0.0755005 7.35286 0.0345805 7.16256 0.0171205C6.9756 -2.9495e-05 6.74286 -9.49959e-06 6.48271 5.00407e-07H2.66663ZM1.9952 1.21803C1.98725 1.2039 1.98609 1.19413 1.98628 1.18692C1.9865 1.17803 1.9892 1.16698 1.99572 1.15583C2.00223 1.14469 2.01054 1.13692 2.01818 1.13236C2.02437 1.12867 2.03346 1.12488 2.04967 1.12488H7.09956C7.11576 1.12488 7.12486 1.12867 7.13106 1.13236C7.13876 1.13692 7.14706 1.14469 7.15356 1.15583C7.16006 1.16698 7.16276 1.17803 7.16296 1.18692C7.16316 1.19413 7.16196 1.2039 7.15406 1.21803L6.27189 2.78595C6.22451 2.87016 6.19962 2.96515 6.19962 3.06177V5.24927C6.19962 5.377 6.24309 5.50092 6.32288 5.60066L8.01046 7.71023C8.02256 7.72531 8.02456 7.73533 8.02516 7.74173C8.02596 7.75057 8.02446 7.76298 8.01806 7.77635C8.01156 7.78971 8.00286 7.79866 7.99546 7.80354C7.99006 7.80709 7.98096 7.81177 7.96166 7.81177H1.18749C1.16818 7.81177 1.1591 7.80709 1.15373 7.80354C1.14632 7.79866 1.13758 7.78971 1.13116 7.77635C1.12474 7.76298 1.12321 7.75057 1.12403 7.74173C1.12462 7.73533 1.12663 7.72531 1.13869 7.71023L2.82637 5.60067C2.90616 5.50093 2.94964 5.377 2.94964 5.24927V3.06177C2.94964 2.96515 2.92475 2.87016 2.87737 2.78595L1.9952 1.21803Z" fill="currentColor" />
              </svg>
            )}
          </button>
        </div>
      </div>
      <div className="px-[15px] py-3 pb-12 pr-12 border-t border-gray-100">
        <div className="grid grid-cols-[64px_1fr_64px_1fr] gap-x-3 gap-y-2 text-sm items-start">
          <span className="text-gray-500 font-medium text-xs shrink-0">일시</span>
          <span className="text-gray-800 break-words whitespace-pre-wrap leading-relaxed">{highlightMatches(item.datetime.slice(0, 16).replace('T', ' '), keyword)}</span>
          {item.requester.trim() !== '' && (
            <>
              <span className="text-gray-500 font-medium text-xs shrink-0">요청자</span>
              <span className="text-gray-800 break-words whitespace-pre-wrap leading-relaxed">{highlightMatches(item.requester, keyword)}</span>
            </>
          )}
          <span className="text-gray-500 font-medium text-xs shrink-0">내용</span>
          <span className="text-gray-800 break-words whitespace-pre-wrap leading-relaxed">{highlightMatches(item.content, keyword)}</span>
          <span className="text-gray-500 font-medium text-xs shrink-0">장소</span>
          <span className="text-gray-800 break-words whitespace-pre-wrap leading-relaxed">{highlightMatches(item.remark ? `${item.location} · ${item.remark}` : item.location, keyword)}</span>
        </div>
      </div>
      {/* 빠른명령 패널 */}
      <div className="absolute left-[15px] right-[5px] bottom-[5px] flex items-end justify-end gap-2">
        {quickReplyOpenId === item.id && (
          <div
            className="h-8 flex-1 min-w-0 flex items-center border border-gray-200 rounded-lg bg-white shadow-sm focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <span
              className="shrink-0 pl-2.5 pr-1 h-full flex items-center justify-center text-primary text-xs font-medium"
              aria-hidden
            >
              수정
            </span>
            <input
              ref={quickReplyInputRef}
              type="text"
              value={quickReplyValues[item.id] ?? ''}
              onChange={(e) =>
                setQuickReplyValues((prev) => ({ ...prev, [item.id]: e.target.value }))
              }
              onKeyDown={(e) => {
                e.stopPropagation()
                if (e.key === 'Escape') closeQuickReply()
                if (e.key === 'Enter') {
                  const content = (quickReplyValues[item.id] ?? '').trim()
                  if (content && onSendChatMessage) {
                    e.preventDefault()
                    const action = '수정'
                    const msg = `${item.id} ${action} : ${content}`
                    onSendChatMessage(msg)
                    setQuickReplyValues((prev) => ({ ...prev, [item.id]: '' }))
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
            toggleQuickReply(item.id)
          }}
          className="p-1.5 transition-colors rounded-lg shrink-0"
          title="빠른명령"
        >
          <QuickReplyIcon
            size={16}
            className={
              quickReplyOpenId === item.id ? 'text-primary' : 'text-[#DBDBDB] dark:text-[#0E0E0E] hover:text-primary'
            }
          />
        </button>
      </div>
    </div>
  )

  const renderDayColumn = (dateKey: string, showDateLabel: boolean) => {
    const items = (scheduleData[dateKey] ?? []).filter((item) => matchesScheduleKeyword(keyword, item))
    const sorted = [...items].sort((a, b) => (pinnedIds.has(a.id) && !pinnedIds.has(b.id) ? -1 : pinnedIds.has(b.id) && !pinnedIds.has(a.id) ? 1 : 0))
    const label = showDateLabel ? getDateLabel(new Date(dateKey)) : null
    return (
      <div key={dateKey} className="flex flex-col min-w-0 flex-1">
        {showDateLabel && label && (
          <div className="text-center text-xs text-gray-500 mb-2">
            {label.base}
            {label.suffix && <span className="font-bold text-gray-700">{label.suffix}</span>}
          </div>
        )}
        <div className="flex-1 overflow-y-auto space-y-4">
          {sorted.length > 0 ? (
            sorted.map(renderScheduleCard)
          ) : (
            <div className="flex flex-col items-center justify-center py-12 px-4 bg-white rounded-[15px] border border-gray-100 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
              <p className="text-sm text-gray-500 text-center">해당 날짜에 일정이 없습니다</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex flex-col h-full overflow-hidden bg-surface-bg">
      {/* 날짜 행 + 필터 버튼(클릭 시 키워드 검색창 슬라이딩) */}
      <div className="w-full px-4 pt-4 pb-4 shrink-0 grid grid-cols-[1fr_auto_1fr] items-center gap-2 min-w-0 overflow-visible">
        <div className="flex justify-start items-center min-w-0">
          <button
            type="button"
            onClick={() => {
              if (calendarMode) {
                setCalendarMode(false)
              } else {
                setCalendarMode(true)
                setCalendarViewDate(new Date(selectedDate))
              }
            }}
            className={`flex items-center justify-center w-9 h-9 rounded-full bg-white transition-colors shadow-[0_2px_8px_rgba(0,0,0,0.06)] ${
              calendarMode ? 'text-orange-600' : 'text-gray-500 hover:text-orange-600'
            }`}
            title={calendarMode ? '달력모드 끄기 (일자 카드보기)' : '달력모드'}
          >
            <CalendarIcon className="w-5 h-5" />
          </button>
        </div>
        <div className="flex items-center justify-center gap-3 min-w-0">
          {calendarMode ? (
            <>
              <button
                type="button"
                onClick={(e) => (e.shiftKey ? goPrevYear() : goPrevMonth())}
                className="p-2 text-[#DEDEDE] dark:text-[#323232] hover:text-primary transition-colors shrink-0"
                title="이전 달 (SHIFT: 이전 해)"
              >
                <PrevDayIcon />
              </button>
              <span className="text-gray-700 whitespace-nowrap font-medium" style={{ fontSize: 25 }}>
                {calendarViewDate.getFullYear()}년 {MONTH_NAMES[calendarViewDate.getMonth()]}
              </span>
              <button
                type="button"
                onClick={(e) => (e.shiftKey ? goNextYear() : goNextMonth())}
                className="p-2 text-[#DEDEDE] dark:text-[#323232] hover:text-primary transition-colors shrink-0"
                title="다음 달 (SHIFT: 다음 해)"
              >
                <NextDayIcon />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={(e) => (e.shiftKey ? goPrevDayShift() : goPrevDay())}
                disabled={!!slideDir}
                className="p-2 text-[#DEDEDE] dark:text-[#323232] hover:text-primary transition-colors shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                title="전날 보기 (SHIFT: 10일 내 일정 있는 날)"
              >
                <PrevDayIcon />
              </button>
              <span
                role="button"
                tabIndex={0}
                onDoubleClick={goToToday}
                onKeyDown={(e) => e.key === 'Enter' && goToToday()}
                className="text-gray-700 whitespace-nowrap cursor-pointer hover:bg-gray-100 rounded px-1 py-0.5 -mx-1"
                style={{ fontSize: 25 }}
              >
                {dateLabel.base}
                {dateLabel.suffix && <span className="font-bold">{dateLabel.suffix}</span>}
              </span>
              <button
                type="button"
                onClick={(e) => (e.shiftKey ? goNextDayShift() : goNextDay())}
                disabled={!!slideDir}
                className="p-2 text-[#DEDEDE] dark:text-[#323232] hover:text-primary transition-colors shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                title="다음날 보기 (SHIFT: 10일 내 일정 있는 날)"
              >
                <NextDayIcon />
              </button>
            </>
          )}
        </div>
        <div className={`flex justify-end min-w-0 ${filterExpanded ? 'relative z-10' : ''}`} ref={filterRef}>
          <div
            className="h-[37px] overflow-hidden rounded-[18.5px] border border-surface-search bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] focus-within:ring-2 focus-within:ring-primary/30 focus-within:border-primary transition-[width] duration-200 ease-out flex items-center flex-row-reverse shrink-0"
            style={{ width: filterExpanded ? 275 : 37 }}
          >
            <button
              type="button"
              onClick={() => setFilterExpanded((prev) => !prev)}
              className={`h-full w-[37px] flex-shrink-0 flex items-center justify-center transition-colors ${
                keyword.trim() ? 'text-primary' : 'text-gray-400 hover:text-primary'
              }`}
              title="필터"
            >
              <svg width="15" height="17" viewBox="0 0 15 17" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M13.3333 0C14.2538 0 15 0.737115 15 1.64639V2.90722C15 3.1271 14.911 3.33675 14.7547 3.4905L10 7.82544V13.8955C10 14.4738 9.69284 15.0097 9.19083 15.3073L6.26208 16.5492C5.86743 16.7831 5.35555 16.6567 5.11876 16.2669C5.04105 16.1389 5 15.9925 5 15.8433V7.82544L0.299846 3.53962C0.109853 3.38322 0 3.15153 0 2.90722V1.64639C0 0.737115 0.746192 0 1.66667 0H13.3333ZM13.3333 1.2348H1.66667C1.45299 1.2348 1.27687 1.39369 1.2528 1.59839L1.25 1.64639V2.64062C1.25 2.68766 1.26988 2.73251 1.30473 2.7641L6.19527 7.19748C6.23012 7.22907 6.25 7.27392 6.25 7.32096V14.8751C6.25 14.9672 6.32462 15.0418 6.41667 15.0418C6.43678 15.0418 6.45673 15.0381 6.47555 15.031L8.54771 14.2484C8.65752 14.1834 8.73004 14.0726 8.74646 13.9491L8.75 13.8955V7.32095C8.75 7.27392 8.76987 7.22907 8.80472 7.19748L13.6953 2.76369C13.7301 2.7321 13.75 2.68725 13.75 2.64022V1.64639C13.75 1.43531 13.5892 1.26134 13.3819 1.23756L13.3333 1.2348ZM15 13.3429V14.2443C15 14.3364 14.9254 14.411 14.8333 14.411H11.8333C11.7413 14.411 11.6667 14.3364 11.6667 14.2443V13.3429C11.6667 13.2508 11.7413 13.1762 11.8333 13.1762H14.8333C14.9254 13.1762 15 13.2508 15 13.3429ZM15 10.8733V11.7748C15 11.8668 14.9254 11.9414 14.8333 11.9414H11.8333C11.7413 11.9414 11.6667 11.8668 11.6667 11.7748V10.8733C11.6667 10.7812 11.7413 10.7066 11.8333 10.7066H14.8333C14.9254 10.7066 15 10.7812 15 10.8733ZM15 8.4037V9.30516C15 9.39721 14.9254 9.47183 14.8333 9.47183H11.8333C11.7413 9.47183 11.6667 9.39721 11.6667 9.30516V8.4037C11.6667 8.31165 11.7413 8.23704 11.8333 8.23704H14.8333C14.9254 8.23704 15 8.31165 15 8.4037Z" fill="currentColor" />
              </svg>
            </button>
            <div className={`flex-1 min-w-0 flex items-center overflow-hidden ${!filterExpanded ? 'opacity-0 pointer-events-none w-0' : ''}`}>
              <input
                ref={keywordInputRef}
                type="text"
                placeholder="키워드 입력"
                value={keyword}
                onChange={(e) => onKeywordChange?.(e.target.value)}
                className="flex-1 min-w-0 h-full pl-4 pr-2 py-2 text-sm bg-transparent border-0 shadow-none focus:outline-none focus:ring-0 placeholder:text-gray-400"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 달력모드: 달력 그리드 | 일반모드: 일정 카드 */}
      <div className={`flex-1 overflow-hidden flex pb-4 gap-4 ${viewMode === 'split' && !calendarMode ? 'pl-4 pr-[10px]' : 'px-0'}`}>
        {calendarMode ? (
          <div className="flex-1 overflow-hidden flex min-w-0 min-h-0">
            <div className="w-full h-full bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-[#282929] p-4 flex flex-col min-h-0">
              <div className="grid grid-cols-7 gap-1 mb-2 shrink-0">
                {WEEKDAYS.map((w, i) => (
                  <div
                    key={i}
                    className={`text-center text-xs font-bold py-1 ${i === 0 || i === 6 ? 'text-red-500 dark:text-red-400' : 'text-gray-500 dark:text-gray-400'}`}
                  >
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 min-h-0 flex-1 gap-1 auto-rows-fr">
                {calendarDays.map((d, i) => {
                  if (!d) return <div key={i} />
                  const key = formatDateKey(d)
                  const items = (scheduleData[key] ?? []).filter((item) => matchesScheduleKeyword(keyword, item) && !item.cancelled)
                  const dayOfWeek = d.getDay()
                  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
                  const holidayName = holidayMap.get(key)
                  const isHoliday = !!holidayName
                  const isRed = isWeekend || isHoliday
                  const today = new Date()
                  const isToday = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate()

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSchedulePopupDate(key)}
                      title={holidayName}
                      className={`
                        w-full h-full min-h-0 py-0.5 flex flex-col items-center justify-start rounded-lg text-left
                        ${isToday ? 'ring-1 ring-primary bg-primary/5' : ''}
                        ${!isToday ? 'hover:bg-gray-100 dark:hover:bg-[#0E0E0E]' : ''}
                        ${isRed ? 'text-red-500 dark:text-red-400' : 'text-gray-700 dark:text-gray-200'}
                      `}
                    >
                      <span className="text-sm leading-tight shrink-0">{d.getDate()}</span>
                      {items.length > 0 && (
                        <div className="mt-0.5 w-full overflow-hidden space-y-0.5">
                          {items.slice(0, 2).map((item) => (
                            <div key={item.id} className={`${viewMode === 'full' ? 'text-[11px]' : 'text-[10px]'} leading-tight truncate p-[5px] text-gray-600 bg-gray-100 dark:bg-[#0E0E0E] dark:text-[#E5E5E5] rounded`}>
                              {item.content || item.type || '일정'}
                            </div>
                          ))}
                          {items.length > 2 && (
                            <div className="text-[8px] text-gray-400 px-0.5">+{items.length - 2}</div>
                          )}
                        </div>
                      )}
                      {holidayName && items.length === 0 && (
                        <span className={`${viewMode === 'full' ? 'text-[11px]' : 'text-[10px]'} leading-tight mt-0.5 truncate max-w-full px-0.5 text-red-500 dark:text-red-400`}>
                          {holidayName}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        ) : scheduleContent ?? (viewMode === 'split' ? (
          <div className="flex-1 overflow-y-auto space-y-4">
            {(() => {
              const dayItems = (scheduleData[formatDateKey(selectedDate)] ?? [])
                .filter((item) => matchesScheduleKeyword(keyword, item))
                .sort((a, b) => (pinnedIds.has(a.id) && !pinnedIds.has(b.id) ? -1 : pinnedIds.has(b.id) && !pinnedIds.has(a.id) ? 1 : 0))
              return dayItems.length > 0 ? (
                dayItems.map(renderScheduleCard)
              ) : (
                <div className="flex flex-col items-center justify-center py-12 px-4 bg-white rounded-[15px] border border-gray-100 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
                  <p className="text-sm text-gray-500 text-center">해당 날짜에 일정이 없습니다</p>
                </div>
              )
            })()}
          </div>
        ) : (
          <div className="flex-1 overflow-hidden min-w-0 flex justify-center">
            <div
              onAnimationEnd={(e) => {
                if (e.animationName?.includes('schedule-slide-spring') && slideDir) handleSlideTransitionEnd()
              }}
              className="flex flex-nowrap h-full min-w-0 shrink-0"
              style={{
                width: '200%',
                transform: slideDir ? undefined : `translate3d(${(slideOffset === 0 ? 10 : slideOffset === 1 ? 0 : -20)}%, 0, 0)`,
                animation: slideDir === 'left'
                  ? 'schedule-slide-spring-left 550ms linear forwards'
                  : slideDir === 'right'
                    ? 'schedule-slide-spring-right 550ms linear forwards'
                    : 'none',
                willChange: slideDir ? 'transform' : undefined,
              }}
            >
              {dateWindow.map((dateKey) => (
                <div
                  key={dateKey}
                  className="w-1/5 flex-shrink-0 flex flex-col overflow-hidden min-w-0 px-[10px]"
                >
                  {renderDayColumn(dateKey, false)}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* 일정 목록 팝업 (달력모드에서 날짜 클릭 시) */}
      {schedulePopupDate && (() => {
        const [y, m, day] = schedulePopupDate.split('-').map(Number)
        const popupDate = new Date(y, m - 1, day)
        const dayOfWeek = popupDate.getDay()
        const weekDayName = WEEKDAYS_FULL[dayOfWeek]
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
        const popupHolidayName = holidayMap.get(schedulePopupDate)
        const isHoliday = !!popupHolidayName
        const isRed = isWeekend || isHoliday
        const dateLabel = `${y}년 ${m}월 ${day}일 ${weekDayName}`
        return (
        <div
          className={`z-50 flex items-center justify-center p-4 bg-black/30 ${viewMode === 'split' ? 'absolute inset-0' : 'fixed inset-0'}`}
          onClick={() => setSchedulePopupDate(null)}
        >
          <div
            data-schedule-popup
            className={`bg-white rounded-2xl shadow-xl border border-gray-200 overflow-hidden flex flex-col max-h-[70vh] ${
              viewMode === 'split' ? 'w-full max-w-full' : 'w-[80%] max-w-[80vw]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between shrink-0 gap-2">
              <span className="font-medium text-gray-800 shrink-0">
                <span className={isRed ? 'text-red-500' : ''}>{dateLabel}</span> 일정
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {popupHolidayName && (
                  <span className="text-sm font-medium text-red-500">{popupHolidayName}</span>
                )}
                <button
                type="button"
                onClick={() => setSchedulePopupDate(null)}
                className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-primary rounded transition-colors"
                title="닫기"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                  <line x1="8.75" y1="0.75" x2="0.81" y2="8.69" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  <line x1="0.75" y1="0.75" x2="8.69" y2="8.69" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {((scheduleData[schedulePopupDate] ?? []).filter((item) => matchesScheduleKeyword(keyword, item))
                .sort((a, b) => (pinnedIds.has(a.id) && !pinnedIds.has(b.id) ? -1 : pinnedIds.has(b.id) && !pinnedIds.has(a.id) ? 1 : a.datetime.localeCompare(b.datetime)))
                .map(renderScheduleCard))}
              {(scheduleData[schedulePopupDate] ?? []).filter((item) => matchesScheduleKeyword(keyword, item)).length === 0 && (
                <p className="text-sm text-gray-500 text-center py-8">해당 날짜에 일정이 없습니다.</p>
              )}
            </div>
          </div>
        </div>
        )
      })()}
    </div>
  )
}
