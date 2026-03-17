import { useState, useCallback, useEffect } from 'react'
import {
  DEFAULT_SETTINGS,
  loadSettingsFromParsed,
  loadSettingsFromLocalStorage,
  saveSettings,
  type Settings,
  type Theme,
  type NotificationPosition
} from '../lib/settings'

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(() => DEFAULT_SETTINGS)
  const [loaded, setLoaded] = useState(false)
  const [voskReady, setVoskReady] = useState(false)
  const [voskLoadError, setVoskLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      let fromMain: Record<string, unknown> | null = null
      try {
        fromMain = await window.electronAPI?.getSettings?.() ?? null
      } catch {
        /* ignore */
      }
      if (cancelled) return
      if (fromMain && typeof fromMain === 'object') {
        setSettings(loadSettingsFromParsed(fromMain as Partial<Settings>))
      } else {
        const fromLocal = loadSettingsFromLocalStorage()
        setSettings(fromLocal)
        saveSettings(fromLocal)
      }
      if (!cancelled) setLoaded(true)
    }
    load()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark')
    document.documentElement.style.setProperty('--system-font-size', String(settings.systemFontSize))
    document.documentElement.style.setProperty('--chat-font-size', String(settings.chatFontSize))
    document.documentElement.style.setProperty('--system-font-family', settings.systemFont === 'system-ui' ? 'system-ui' : `"${settings.systemFont}", sans-serif`)
    document.documentElement.style.setProperty('--chat-font-family', settings.chatFont === 'system-ui' ? 'system-ui' : `"${settings.chatFont}", sans-serif`)
  }, [settings.theme, settings.systemFontSize, settings.chatFontSize, settings.systemFont, settings.chatFont])

  useEffect(() => {
    if (!loaded) return
    saveSettings(settings)
  }, [settings, loaded])

  useEffect(() => {
    // 윈도우 자동 실행 (Windows/macOS)
    window.electronAPI?.setLaunchAtLogin?.(settings.launchAtLogin)
  }, [settings.launchAtLogin])

  useEffect(() => {
    const unsub = window.electronAPI?.onVoiceVoskCheckResult?.((data: { loadOk: boolean | null; loadError: string | null }) => {
      console.log('[VOSK 체크] 내장')
      if (data.loadOk !== null) {
        setVoskReady(data.loadOk)
        setVoskLoadError(data.loadError ?? null)
        console.log('[VOSK 체크] 연결:', data.loadOk ? '✓ 성공' : '✗ 실패' + (data.loadError ? ` - ${data.loadError}` : ''))
      }
    })
    return () => unsub?.()
  }, [])

  useEffect(() => {
    const unsub = window.electronAPI?.onVoiceVoskDebug?.(() => {})
    return () => unsub?.()
  }, [])

  useEffect(() => {
    const unsub = window.electronAPI?.onVoiceVoskAudioAcked?.(({ count, ready }) => {
      console.log('[VOSK IPC] main 수신:', count, ready ? '→ VOSK로 전송됨' : '→ VOSK 연결 안됨, 오디오 무시됨 (서버 실행 확인)')
    })
    return () => unsub?.()
  }, [])

  useEffect(() => {
    const payload = {
      voiceMonitoringEnabled: settings.voiceMonitoringEnabled,
      inputDeviceId: settings.inputDeviceId,
      wakeWords: settings.wakeWords,
      workWords: settings.workWords,
      endingWords: settings.endingWords,
      voskServerUrl: settings.voskServerUrl,
      noiseFloorDb: settings.noiseFloorDb,
      inputVolume: settings.inputVolume,
      voiceAmplification: settings.voiceAmplification
    }
    const t = setTimeout(() => {
      window.electronAPI?.syncVoiceSettings?.(payload)
    }, 600)
    return () => clearTimeout(t)
  }, [
    settings.voiceMonitoringEnabled,
    settings.inputDeviceId,
    settings.wakeWords,
    settings.workWords,
    settings.endingWords,
    settings.voskServerUrl,
    settings.noiseFloorDb,
    settings.inputVolume,
    settings.voiceAmplification
  ])

  const update = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value }
      saveSettings(next)
      return next
    })
  }, [])

  return { settings, update, voskReady, voskLoadError }
}
