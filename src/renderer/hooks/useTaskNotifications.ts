import { useState, useEffect, useCallback } from 'react'
import { subscribeToTaskChanges, type RealtimePayload, type DbTaskRow } from '../lib/tasks'

export function useTaskNotifications(options: {
  currentPage: string
  onNewTask: () => void
  setUnreadTask?: (value: boolean) => void
}) {
  const [newTaskCount, setNewTaskCount] = useState(0)

  const handleNewTask = useCallback((payload: RealtimePayload<DbTaskRow>) => {
    if (options.currentPage === '업무목록') return
    setNewTaskCount((c) => c + 1)
    options.setUnreadTask?.(true)
    options.onNewTask()
  }, [options.currentPage, options.onNewTask, options.setUnreadTask])

  const handleAnyChange = useCallback((payload: RealtimePayload<DbTaskRow>) => {
    window.dispatchEvent(new CustomEvent('app:task-changed', { detail: payload }))
    if (options.currentPage !== '업무목록') options.setUnreadTask?.(true)
  }, [options.currentPage, options.setUnreadTask])

  useEffect(() => {
    return subscribeToTaskChanges({
      onInsert: handleNewTask,
      onAnyChange: handleAnyChange,
    })
  }, [handleNewTask, handleAnyChange])

  const clearNewTaskCount = useCallback(() => {
    setNewTaskCount(0)
  }, [])

  return { newTaskCount, clearNewTaskCount }
}
