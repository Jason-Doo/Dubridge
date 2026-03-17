import { useEffect, useCallback } from 'react'
import { subscribeToScheduleChanges, type RealtimePayload, type DbScheduleRow } from '../lib/schedules'

export function useScheduleNotifications(options: {
  currentPage: string
  onNewSchedule: () => void
  setUnreadSchedule?: (value: boolean) => void
}) {
  const handleNewSchedule = useCallback((payload: RealtimePayload<DbScheduleRow>) => {
    if (options.currentPage === '일정목록') return
    options.setUnreadSchedule?.(true)
    options.onNewSchedule()
  }, [options.currentPage, options.onNewSchedule, options.setUnreadSchedule])

  const handleAnyChange = useCallback((payload: RealtimePayload<DbScheduleRow>) => {
    window.dispatchEvent(new CustomEvent('app:schedule-changed', { detail: payload }))
    if (options.currentPage !== '일정목록') options.setUnreadSchedule?.(true)
  }, [options.currentPage, options.setUnreadSchedule])

  useEffect(() => {
    return subscribeToScheduleChanges({
      onInsert: handleNewSchedule,
      onAnyChange: handleAnyChange,
    })
  }, [handleNewSchedule, handleAnyChange])
}
