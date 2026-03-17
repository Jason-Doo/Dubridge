import { useState, useEffect, useCallback } from 'react'
import { fetchSchedules, rowToSchedule, type Schedule, type FetchSchedulesOptions, type RealtimePayload, type DbScheduleRow } from '../lib/schedules'

export function useSchedules(options: {
  startDate?: string
  endDate?: string
} = {}) {
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const opts: FetchSchedulesOptions = {
      startDate: options.startDate,
      endDate: options.endDate
    }
    try {
      const { data, error: err } = await fetchSchedules(opts)
      if (err) setError(err)
      else setSchedules(data)
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)))
    } finally {
      setLoading(false)
    }
  }, [options.startDate, options.endDate])

  useEffect(() => {
    load()
  }, [load])

  const applyRealtimeChange = useCallback((payload: RealtimePayload<DbScheduleRow>) => {
    const { eventType, new: rowNew, old: rowOld } = payload
    if (eventType === 'INSERT' && rowNew) {
      try {
        const schedule = rowToSchedule(rowNew)
        if (options.startDate || options.endDate) {
          const dt = schedule.datetime ? new Date(schedule.datetime).getTime() : 0
          const start = options.startDate ? new Date(options.startDate + 'T00:00:00').getTime() : 0
          const end = options.endDate ? new Date(options.endDate + 'T23:59:59').getTime() : Infinity
          if (dt < start || dt > end) return
        }
        setSchedules((prev) => [...prev, schedule].sort((a, b) => a.datetime.localeCompare(b.datetime)))
      } catch (e) {
      }
    } else if (eventType === 'UPDATE' && rowNew) {
      try {
        const schedule = rowToSchedule(rowNew)
        setSchedules((prev) =>
          prev.map((s) => (s.id === schedule.id ? schedule : s)).sort((a, b) => a.datetime.localeCompare(b.datetime))
        )
      } catch (e) {
      }
    } else if (eventType === 'DELETE' && rowOld) {
      const id = (rowOld as DbScheduleRow).id
      if (id) setSchedules((prev) => prev.filter((s) => s.id !== id))
    }
  }, [options.startDate, options.endDate])

  return { schedules, loading, error, refetch: load, applyRealtimeChange }
}
