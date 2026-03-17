import { useCallback } from 'react'
import { useSettingsContext } from '../contexts/SettingsContext'
import { useDefaultSounds } from './useDefaultSounds'
import type { NotificationSound } from '../lib/settings'

async function playBeep(volume: number) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    if (ctx.state === 'suspended') await ctx.resume()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.frequency.value = 800
    osc.type = 'sine'
    gain.gain.setValueAtTime((volume / 100) * 0.3, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 0.2)
  } catch {
    // ignore
  }
}

function playSoundFile(sound: NotificationSound, volume: number) {
  if (sound.path) {
    const audio = new Audio(sound.path)
    audio.volume = volume / 100
    audio.play().catch(() => playBeep(volume))
  } else {
    void playBeep(volume)
  }
}

export function useNotificationSound() {
  const { settings } = useSettingsContext()
  const defaultSounds = useDefaultSounds()
  const allSounds = [...defaultSounds, ...(settings.customNotificationSounds ?? [])]

  return useCallback(() => {
    if (settings.notificationMuted || settings.notificationVolume === 0) return
    const sel = allSounds.find((s) => s.id === settings.notificationSoundId)
    if (sel) playSoundFile(sel, settings.notificationVolume)
    else void playBeep(settings.notificationVolume)
  }, [
    settings.notificationSoundId,
    settings.notificationVolume,
    settings.notificationMuted,
    settings.customNotificationSounds,
    allSounds
  ])
}
