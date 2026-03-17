import { useState, useEffect, useCallback } from 'react'
import {
  fetchEmails,
  subscribeToEmailChanges,
  rowToEmail,
  type Email,
  type RealtimePayload,
  type DbEmailRow
} from '../lib/emails'

export function useEmails() {
  const [emails, setEmails] = useState<Email[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await fetchEmails()
      if (err) setError(err)
      else setEmails(data)
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const applyRealtimeChange = useCallback((payload: RealtimePayload<DbEmailRow>) => {
    const { eventType, new: rowNew, old: rowOld } = payload
    if (eventType === 'INSERT' && rowNew) {
      try {
        const email = rowToEmail(rowNew)
        setEmails((prev) => [email, ...prev])
      } catch {
        // ignore
      }
    } else if (eventType === 'UPDATE' && rowNew) {
      try {
        const email = rowToEmail(rowNew)
        setEmails((prev) =>
          prev.map((e) => (e.uidl === email.uidl ? email : e))
        )
      } catch {
        // ignore
      }
    } else if (eventType === 'DELETE' && rowOld) {
      const uidl = (rowOld as DbEmailRow).uidl
      if (uidl) {
        setEmails((prev) => prev.filter((e) => e.uidl !== uidl))
      }
    }
  }, [])

  useEffect(() => {
    const unsub = subscribeToEmailChanges({
      onAnyChange: applyRealtimeChange
    })
    return unsub
  }, [applyRealtimeChange])

  return { emails, loading, error, refetch: load, applyRealtimeChange }
}
