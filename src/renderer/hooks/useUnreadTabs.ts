import { useState, useEffect, useCallback } from 'react'

const UNREAD_STORAGE_KEY = 'dubridge_unread_tabs'

export interface UnreadTabsState {
  project: boolean
  task: boolean
  schedule: boolean
}

function loadFromStorage(): UnreadTabsState {
  try {
    const raw = localStorage.getItem(UNREAD_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UnreadTabsState>
      return {
        project: !!parsed.project,
        task: !!parsed.task,
        schedule: !!parsed.schedule
      }
    }
  } catch {
    // ignore
  }
  return { project: false, task: false, schedule: false }
}

function saveToStorage(state: UnreadTabsState) {
  try {
    localStorage.setItem(UNREAD_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore
  }
}

export function useUnreadTabs() {
  const [state, setState] = useState<UnreadTabsState>(loadFromStorage)

  useEffect(() => {
    setState(loadFromStorage())
  }, [])

  useEffect(() => {
    saveToStorage(state)
  }, [state])

  const setUnread = useCallback((tab: keyof UnreadTabsState, value: boolean) => {
    setState((prev) => {
      if (prev[tab] === value) return prev
      return { ...prev, [tab]: value }
    })
  }, [])

  const setUnreadProject = useCallback((value: boolean) => setUnread('project', value), [setUnread])
  const setUnreadTask = useCallback((value: boolean) => setUnread('task', value), [setUnread])
  const setUnreadSchedule = useCallback((value: boolean) => setUnread('schedule', value), [setUnread])

  const clearOnPageChange = useCallback((page: string) => {
    if (page === '프로젝트') setUnread('project', false)
    else if (page === '업무목록') setUnread('task', false)
    else if (page === '일정목록') setUnread('schedule', false)
  }, [setUnread])

  return {
    unreadProject: state.project,
    unreadTask: state.task,
    unreadSchedule: state.schedule,
    setUnreadProject,
    setUnreadTask,
    setUnreadSchedule,
    clearOnPageChange
  }
}
