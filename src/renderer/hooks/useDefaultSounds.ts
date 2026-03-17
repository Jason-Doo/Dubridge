import { useState, useEffect } from 'react'
import type { NotificationSound } from '../lib/settings'

export function useDefaultSounds(): NotificationSound[] {
  const [sounds, setSounds] = useState<NotificationSound[]>([])

  useEffect(() => {
    window.electronAPI?.getDefaultSounds?.().then((list) => {
      setSounds(list.map((s) => ({ id: s.id, name: s.name, path: s.path })))
    })
  }, [])

  return sounds
}
