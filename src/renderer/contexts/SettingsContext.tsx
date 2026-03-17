import { createContext, useContext, useMemo } from 'react'
import { useSettings } from '../hooks/useSettings'
import type { Settings } from '../lib/settings'

type UpdateFn = <K extends keyof Settings>(key: K, value: Settings[K]) => void

interface SettingsContextValue {
  settings: Settings
  update: UpdateFn
  voskReady: boolean
  voskLoadError: string | null
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const value = useSettings()
  const ctx = useMemo(() => value, [value.settings, value.update, value.voskReady, value.voskLoadError])
  return <SettingsContext.Provider value={ctx}>{children}</SettingsContext.Provider>
}

export function useSettingsContext() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettingsContext must be used within SettingsProvider')
  return ctx
}
