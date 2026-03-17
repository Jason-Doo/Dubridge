import { useEffect, useCallback } from 'react'
import { subscribeToEmailChanges, type RealtimePayload, type DbEmailRow } from '../lib/emails'

export function useMailNotifications(options: {
  currentPage: string
  onNewMail: () => void
}) {
  const handleInsert = useCallback(
    (payload: RealtimePayload<DbEmailRow>) => {
      if (payload.eventType !== 'INSERT') return
      if (options.currentPage === '메일') return
      options.onNewMail()
    },
    [options.currentPage, options.onNewMail]
  )

  useEffect(() => {
    return subscribeToEmailChanges({
      onInsert: handleInsert
    })
  }, [handleInsert])
}
