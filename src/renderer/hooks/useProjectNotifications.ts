import { useEffect, useCallback } from 'react'
import { subscribeToProjectChanges, type RealtimePayload, type DbProjectRow } from '../lib/projects'

export function useProjectNotifications(options: {
  currentPage: string
  onNewProject: () => void
  setUnreadProject?: (value: boolean) => void
}) {
  const handleNewProject = useCallback((payload: RealtimePayload<DbProjectRow>) => {
    if (options.currentPage === '프로젝트') return
    options.setUnreadProject?.(true)
    options.onNewProject()
  }, [options.currentPage, options.onNewProject, options.setUnreadProject])

  const handleAnyChange = useCallback((payload: RealtimePayload<DbProjectRow>) => {
    window.dispatchEvent(new CustomEvent('app:project-changed', { detail: payload }))
    if (options.currentPage !== '프로젝트') options.setUnreadProject?.(true)
  }, [options.currentPage, options.setUnreadProject])

  useEffect(() => {
    return subscribeToProjectChanges({
      onInsert: handleNewProject,
      onAnyChange: handleAnyChange,
    })
  }, [handleNewProject, handleAnyChange])
}
