import { useState, useMemo, useEffect, useLayoutEffect } from 'react'
import { fetchHolidays } from '../lib/holidays'

const CALENDAR_WIDTH = 280
const CALENDAR_GAP = 4

interface DateRangePickerProps {
  isOpen: boolean
  onClose: () => void
  anchorRef?: React.RefObject<HTMLElement | null>
  startDate: Date | null
  endDate: Date | null
  onRangeChange: (start: Date | null, end: Date | null) => void
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const MONTH_NAMES = ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월']

function formatDateKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function isInRange(date: Date, start: Date | null, end: Date | null) {
  if (!start || !end) return false
  const d = date.getTime()
  const s = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()
  const e = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()
  return d > s && d < e
}

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

export default function DateRangePicker({
  isOpen,
  onClose,
  anchorRef,
  startDate,
  endDate,
  onRangeChange,
}: DateRangePickerProps) {
  const [viewDate, setViewDate] = useState(() => startDate || endDate || new Date())
  const [selectPhase, setSelectPhase] = useState<'start' | 'end'>('start')
  const [holidayMap, setHolidayMap] = useState<Map<string, string>>(new Map())
  const [position, setPosition] = useState({ top: 0, left: 0 })

  const year = viewDate.getFullYear()
  useEffect(() => {
    let cancelled = false
    fetchHolidays(String(year))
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
  }, [year])

  useEffect(() => {
    if (isOpen) {
      setSelectPhase('start')
      if (startDate) setViewDate(new Date(startDate))
      else if (endDate) setViewDate(new Date(endDate))
    }
  }, [isOpen])

  useLayoutEffect(() => {
    if (!isOpen) return
    const updatePosition = () => {
      const anchor = anchorRef?.current
      if (anchor) {
        const rect = anchor.getBoundingClientRect()
        const left = Math.max(8, Math.min(rect.right - CALENDAR_WIDTH, window.innerWidth - CALENDAR_WIDTH - 8))
        const top = rect.bottom + CALENDAR_GAP
        setPosition({ top, left })
      } else {
        setPosition({ top: 8, left: window.innerWidth - CALENDAR_WIDTH - 16 })
      }
    }
    updatePosition()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [isOpen, anchorRef])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  const month = viewDate.getMonth()

  const days = useMemo(() => {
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
  }, [year, month])

  const handlePrevMonth = () => setViewDate(new Date(year, month - 1))
  const handleNextMonth = () => setViewDate(new Date(year, month + 1))

  const handleDayClick = (d: Date) => {
    if (selectPhase === 'start') {
      onRangeChange(d, null)
      setSelectPhase('end')
    } else {
      const start = startDate!
      const dTime = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
      const sTime = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()
      if (dTime < sTime) {
        onRangeChange(d, null)
        setSelectPhase('end')
      } else {
        onRangeChange(start, d)
        setSelectPhase('start')
        onClose()
      }
    }
  }

  const handleClose = () => {
    setSelectPhase('start')
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      <div
        data-date-picker
        className="absolute w-[280px] bg-white rounded-lg shadow-xl border border-gray-200 p-4 pointer-events-auto"
        style={{ top: position.top, left: position.left }}
      >
        <div className="absolute top-2 right-2">
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-primary rounded transition-colors"
            title="닫기"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <line x1="8.75" y1="0.75" x2="0.81" y2="8.69" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              <line x1="0.75" y1="0.75" x2="8.69" y2="8.69" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="flex items-center justify-between mb-4 pr-8">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1.5 text-gray-500 hover:bg-gray-100 rounded"
              title="이전 달"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <span className="font-medium text-gray-900 text-sm min-w-[80px] text-center">
              {year}년 {MONTH_NAMES[month]}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1.5 text-gray-500 hover:bg-gray-100 rounded"
              title="다음 달"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 mb-2">
          {WEEKDAYS.map((w, i) => (
            <div
              key={i}
              className={`text-center text-xs font-medium py-1 ${i === 0 || i === 6 ? 'text-red-500' : 'text-gray-500'}`}
            >
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d, i) => {
            if (!d) return <div key={i} />
            const key = formatDateKey(d)
            const isStart = startDate && isSameDay(d, startDate)
            const isEnd = endDate && isSameDay(d, endDate)
            const inRange = isInRange(d, startDate, endDate)
            const isSelected = isStart || isEnd
            const dayOfWeek = d.getDay()
            const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
            const holidayName = holidayMap.get(key)
            const isHoliday = !!holidayName
            const isRed = isWeekend || isHoliday

            return (
              <button
                key={key}
                type="button"
                onClick={() => handleDayClick(d)}
                title={holidayName}
                className={`
                  w-9 min-h-[40px] py-0.5 flex flex-col items-center justify-center rounded-full
                  ${isSelected ? 'bg-[#1e40af] text-white' : ''}
                  ${inRange && !isSelected ? 'bg-blue-100' : ''}
                  ${!isSelected && !inRange ? 'hover:bg-gray-100' : ''}
                  ${isSelected ? '' : isRed ? (inRange ? 'text-red-600' : 'text-red-500') : 'text-gray-700'}
                `}
              >
                <span className="text-sm leading-tight">{d.getDate()}</span>
                {holidayName && (
                  <span className="text-[9px] leading-tight mt-0.5 truncate max-w-full px-0.5">
                    {holidayName}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
