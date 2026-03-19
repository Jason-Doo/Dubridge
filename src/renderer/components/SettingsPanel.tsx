import { useCallback, useEffect, useRef, useState } from 'react'
import { useSettingsContext } from '../contexts/SettingsContext'
import {
  FONT_OPTIONS,
  NOTIFICATION_POSITIONS,
  SOUND_ACCEPT,
  type NotificationSound,
  type NotificationPosition
} from '../lib/settings'
import { useDefaultSounds } from '../hooks/useDefaultSounds'
import NotificationOverlayPreview from './NotificationOverlayPreview'
import HotkeyPicker from './HotkeyPicker'

const MIN_SYSTEM = 50
const MAX_SYSTEM = 150
const MIN_CHAT = 50
const MAX_CHAT = 150
const MIN_NOTIFICATION_SIZE = 70
const MAX_NOTIFICATION_SIZE = 150
const MIN_TIMER = 3
const MAX_TIMER = 20
const MIN_NOISE_FLOOR = -50
const MAX_NOISE_FLOOR = 10
const MIN_INPUT_VOLUME = 0
const MAX_INPUT_VOLUME = 100
const MIN_VOICE_AMP = 50
const MAX_VOICE_AMP = 300

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v))
}

function VoskStatusDisplay() {
  const { voskReady, voskLoadError } = useSettingsContext()
  const hasResult = voskReady || voskLoadError
  if (!hasResult) {
    return (
      <span className="text-sm text-gray-500 dark:text-gray-400">확인 대기 중</span>
    )
  }
  if (voskReady) {
    return (
      <span className="text-sm text-green-600 dark:text-green-400 font-medium">정상</span>
    )
  }
  return (
    <span className="text-sm text-red-600 dark:text-red-400" title={voskLoadError ?? undefined}>
      {voskLoadError || '오류'}
    </span>
  )
}

function PositionIcon({ id }: { id: NotificationPosition }) {
  const svgs: Record<NotificationPosition, React.ReactElement> = {
    'top-left': (
      <svg width="23" height="23" viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-23">
        <rect x="-1" y="1" width="21" height="21" rx="3" transform="matrix(-1 0 0 1 21 0)" stroke="currentColor" strokeWidth="2"/>
        <rect x="-0.75" y="0.75" width="9.5" height="3.5" rx="1.25" transform="matrix(-1 0 0 1 12.5 3)" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    ),
    'top-center': (
      <svg width="23" height="23" viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-23">
        <rect x="1" y="1" width="21" height="21" rx="3" stroke="currentColor" strokeWidth="2"/>
        <rect x="6.75" y="3.75" width="9.5" height="3.5" rx="1.25" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    ),
    'top-right': (
      <svg width="23" height="23" viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-23">
        <rect x="1" y="1" width="21" height="21" rx="3" stroke="currentColor" strokeWidth="2"/>
        <rect x="9.75" y="3.75" width="9.5" height="3.5" rx="1.25" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    ),
    'bottom-left': (
      <svg width="23" height="23" viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-23">
        <rect x="-1" y="1" width="21" height="21" rx="3" transform="matrix(-1 0 0 1 21 0)" stroke="currentColor" strokeWidth="2"/>
        <rect x="-0.75" y="0.75" width="9.5" height="3.5" rx="1.25" transform="matrix(-1 0 0 1 12.5 15)" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    ),
    'bottom-center': (
      <svg width="23" height="23" viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-23">
        <rect x="1" y="1" width="21" height="21" rx="3" stroke="currentColor" strokeWidth="2"/>
        <rect x="6.75" y="15.75" width="9.5" height="3.5" rx="1.25" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    ),
    'bottom-right': (
      <svg width="23" height="23" viewBox="0 0 23 23" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-23">
        <rect x="1" y="1" width="21" height="21" rx="3" stroke="currentColor" strokeWidth="2"/>
        <rect x="9.75" y="15.75" width="9.5" height="3.5" rx="1.25" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    )
  }
  return (
    <span className="inline-flex items-center justify-center" title={id}>
      {svgs[id]}
    </span>
  )
}

interface SettingsPanelProps {
  viewMode?: 'split' | 'full'
}

export default function SettingsPanel({ viewMode: _viewMode = 'split' }: SettingsPanelProps) {
  const { settings, update } = useSettingsContext()
  const [appVersion, setAppVersion] = useState<string>('3.0.1')
  const [updateStatus, setUpdateStatus] = useState<string | null>(null)
  const [updateErrorMessage, setUpdateErrorMessage] = useState<string | null>(null)
  const [updateProgress, setUpdateProgress] = useState<number | null>(null)
  const [systemInput, setSystemInput] = useState(String(settings.systemFontSize))
  const [chatInput, setChatInput] = useState(String(settings.chatFontSize))
  const [showOverlayPreview, setShowOverlayPreview] = useState(false)
  const soundInputRef = useRef<HTMLInputElement | null>(null)
  const [defaultScreenshotFolder, setDefaultScreenshotFolder] = useState('')
  const [cacheClearMessage, setCacheClearMessage] = useState<string | null>(null)
  const [inputDevices, setInputDevices] = useState<MediaDeviceInfo[]>([])
  const [liveInputDb, setLiveInputDb] = useState<number | null>(null)
  const [showVolumeMonitor, setShowVolumeMonitor] = useState(false)

  useEffect(() => {
    window.electronAPI?.getDefaultScreenshotFolder?.().then((p) => setDefaultScreenshotFolder(p ?? ''))
  }, [])

  useEffect(() => {
    window.electronAPI?.getAppVersion?.().then((v) => {
      if (v) setAppVersion(v)
    })
    const off = window.electronAPI?.onUpdateStatus?.((d) => {
      setUpdateStatus(d.status)
      setUpdateProgress(typeof d.progress === 'number' ? d.progress : null)
      setUpdateErrorMessage(
        (d.status === 'error' || d.status === 'dev-mode') && d.message ? d.message : null
      )
    })
    return () => off?.()
  }, [])

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    const load = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        setInputDevices(devices.filter((d) => d.kind === 'audioinput'))
      } catch {
        setInputDevices([])
      }
    }
    load()
  }, [])

  useEffect(() => {
    if (!showVolumeMonitor) {
      setLiveInputDb(null)
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) return
    let stream: MediaStream | null = null
    let ctx: AudioContext | null = null
    let rafId = 0
    const inputVol = (settings.inputVolume ?? 100) / 100
    const amp = (settings.voiceAmplification ?? 100) / 100
    const run = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: settings.inputDeviceId ? { exact: settings.inputDeviceId } : undefined }
        })
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        ctx = new Ctx()
        const source = ctx.createMediaStreamSource(stream)
        const gainInput = ctx.createGain()
        const gainAmp = ctx.createGain()
        gainInput.gain.value = inputVol
        gainAmp.gain.value = amp
        source.connect(gainInput)
        gainInput.connect(gainAmp)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 2048
        analyser.smoothingTimeConstant = 0.3
        gainAmp.connect(analyser)
        const data = new Uint8Array(analyser.fftSize)
        const tick = () => {
          if (!ctx) return
          analyser.getByteTimeDomainData(data)
          let sumSq = 0
          for (let i = 0; i < data.length; i++) {
            const d = data[i] - 128
            sumSq += d * d
          }
          const rms = Math.sqrt(sumSq / data.length) || 0
          const db = rms <= 0 ? MIN_NOISE_FLOOR : Math.round(20 * Math.log10(Math.min(rms / 128, 1)) * 10) / 10
          const level = Math.min(MAX_NOISE_FLOOR, Math.max(MIN_NOISE_FLOOR, db))
          setLiveInputDb(level)
          rafId = requestAnimationFrame(tick)
        }
        if (ctx.state === 'suspended') await ctx.resume()
        rafId = requestAnimationFrame(tick)
      } catch {
        setLiveInputDb(null)
      }
    }
    run()
    return () => {
      cancelAnimationFrame(rafId)
      ctx?.close()
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [
    showVolumeMonitor,
    settings.inputDeviceId ?? '',
    settings.inputVolume ?? 100,
    settings.voiceAmplification ?? 100
  ])

  useEffect(() => setSystemInput(String(settings.systemFontSize)), [settings.systemFontSize])
  useEffect(() => setChatInput(String(settings.chatFontSize)), [settings.chatFontSize])

  const handleSystemBlur = useCallback(() => {
    const n = parseInt(systemInput, 10)
    if (!isNaN(n)) {
      const v = clamp(n, MIN_SYSTEM, MAX_SYSTEM)
      update('systemFontSize', v)
      setSystemInput(String(v))
    } else {
      setSystemInput(String(settings.systemFontSize))
    }
  }, [systemInput, settings.systemFontSize, update])

  const handleChatBlur = useCallback(() => {
    const n = parseInt(chatInput, 10)
    if (!isNaN(n)) {
      const v = clamp(n, MIN_CHAT, MAX_CHAT)
      update('chatFontSize', v)
      setChatInput(String(v))
    } else {
      setChatInput(String(settings.chatFontSize))
    }
  }, [chatInput, settings.chatFontSize, update])

  const playBeep = useCallback(async (volume: number) => {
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
  }, [])

  const playSound = useCallback((sound: NotificationSound | undefined, volume: number, muted: boolean) => {
    if (muted || volume === 0) return
    if (sound?.path) {
      const audio = new Audio(sound.path)
      audio.volume = volume / 100
      audio.play().catch(() => playBeep(volume))
    } else {
      void playBeep(volume)
    }
  }, [playBeep])

  const defaultSounds = useDefaultSounds()
  const allSounds = [...defaultSounds, ...(settings.customNotificationSounds ?? [])]

  const handleAddSound = useCallback(() => {
    soundInputRef.current?.click()
  }, [])

  const handleSoundFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      const name = file.name.replace(/\.[^/.]+$/, '')
      const id = `custom-${Date.now()}`
      const path = URL.createObjectURL(file)
      const custom = settings.customNotificationSounds ?? []
      update('customNotificationSounds', [...custom, { id, name, path }])
      e.target.value = ''
    },
    [settings.customNotificationSounds, update]
  )

  const displayScreenshotFolder = settings.captureScreenshotFolder || defaultScreenshotFolder || '(기본 폴더 미설정)'

  const handleSelectFolder = useCallback(async () => {
    const defaultPath = settings.captureScreenshotFolder || defaultScreenshotFolder || undefined
    const path = await window.electronAPI?.selectScreenshotFolder?.(defaultPath)
    if (path) update('captureScreenshotFolder', path)
  }, [update, settings.captureScreenshotFolder, defaultScreenshotFolder])

  const handleOpenFolder = useCallback(async () => {
    const folder = settings.captureScreenshotFolder || defaultScreenshotFolder
    if (!folder) return
    await window.electronAPI?.openScreenshotFolder?.(folder)
  }, [settings.captureScreenshotFolder, defaultScreenshotFolder])

  const handleClearCache = useCallback(async () => {
    setCacheClearMessage(null)
    const folder = settings.captureScreenshotFolder || defaultScreenshotFolder
    if (!folder) {
      setCacheClearMessage('저장 폴더가 지정되지 않았습니다.')
      return
    }
    const result = await window.electronAPI?.clearScreenshotCache?.(folder)
    if (result?.ok) {
      setCacheClearMessage(`캐시 ${result.deleted ?? 0}개 항목 삭제됨`)
    } else {
      setCacheClearMessage(result?.error ?? '캐시 정리 실패')
    }
    setTimeout(() => setCacheClearMessage(null), 3000)
  }, [settings.captureScreenshotFolder, defaultScreenshotFolder])

  const sectionClass = 'mb-8 w-full'

  return (
    <div className="flex-1 min-h-0 overflow-auto p-6 text-[#282828] dark:text-gray-200 flex flex-col">
      <h2 className="text-lg font-semibold mb-6 shrink-0">설정</h2>

      {/* 입력 장치 */}
      <section className={sectionClass}>
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-1px_rgba(0,0,0,0.06)] settings-divide-y-80 text-sm">
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">음성 모니터링</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.voiceMonitoringEnabled}
              onClick={() => update('voiceMonitoringEnabled', !settings.voiceMonitoringEnabled)}
              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                settings.voiceMonitoringEnabled ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-600'
              }`}
            >
              <span
                className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  settings.voiceMonitoringEnabled ? 'left-6' : 'left-1'
                }`}
              />
            </button>
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">마이크</span>
            <select
              value={settings.inputDeviceId}
              onChange={(e) => update('inputDeviceId', e.target.value)}
              className="border border-gray-200 dark:border-gray-600 rounded px-3 py-1.5 bg-white dark:bg-gray-800 text-[#282828] dark:text-gray-200 min-w-[200px] flex-1 max-w-md"
            >
              <option value="">기본 장치</option>
              {inputDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `마이크 ${d.deviceId.slice(0, 8)}...`}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-3 px-5 py-4">
            <div className="flex items-center justify-between gap-4">
              <span className="settings-item-title shrink-0">입력강도</span>
              <div className="flex items-center gap-3 min-w-0 flex-1 max-w-md">
                <div className="settings-slider-wrap flex items-center gap-3 min-w-0 flex-1">
                  <input
                    type="range"
                    min={MIN_NOISE_FLOOR}
                    max={MAX_NOISE_FLOOR}
                    value={Math.max(MIN_NOISE_FLOOR, Math.min(MAX_NOISE_FLOOR, settings.noiseFloorDb))}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10)
                      if (!isNaN(v)) update('noiseFloorDb', clamp(v, MIN_NOISE_FLOOR, MAX_NOISE_FLOOR))
                    }}
                    className="settings-slider flex-1 min-w-0"
                  />
                  <span className="shrink-0 w-10 text-right text-gray-600 dark:text-gray-400">{Math.max(MIN_NOISE_FLOOR, Math.min(MAX_NOISE_FLOOR, settings.noiseFloorDb))}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowVolumeMonitor((v) => !v)}
                  className={`shrink-0 p-2 rounded-lg transition-colors ${
                    showVolumeMonitor
                      ? 'bg-primary text-white'
                      : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-500'
                  }`}
                  title={showVolumeMonitor ? '음량보기 끄기' : '음량보기 켜기'}
                >
                  <svg width="18" height="22" viewBox="0 0 18 22" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
                    <path d="M16.75 9C17.1642 9 17.5 9.33579 17.5 9.75C17.5 14.3298 13.9813 18.0853 9.5 18.4658V20.75C9.5 21.1642 9.16421 21.5 8.75 21.5C8.33579 21.5 8 21.1642 8 20.75V18.4658C3.5187 18.0853 0 14.3298 0 9.75C0 9.33579 0.335786 9 0.75 9C1.16421 9 1.5 9.33579 1.5 9.75C1.5 13.7541 4.74594 17 8.75 17C12.7541 17 16 13.7541 16 9.75C16 9.33579 16.3358 9 16.75 9ZM8.75 0C11.3734 0 13.5 2.12665 13.5 4.75V9.75C13.5 12.3734 11.3734 14.5 8.75 14.5C6.12665 14.5 4 12.3734 4 9.75V4.75C4 2.12665 6.12665 0 8.75 0ZM8.75 1.5C6.95507 1.5 5.5 2.95507 5.5 4.75V9.75C5.5 11.5449 6.95507 13 8.75 13C10.5449 13 12 11.5449 12 9.75V4.75C12 2.95507 10.5449 1.5 8.75 1.5Z" fill="currentColor" />
                  </svg>
                </button>
              </div>
            </div>
            {showVolumeMonitor && (
              <div className="flex items-center gap-4">
                <span className="settings-item-title shrink-0 invisible" aria-hidden>입력강도</span>
                <div className="flex-1 max-w-md min-w-0 flex flex-col gap-1">
                  <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
                    <div
                      className="h-full bg-primary/60 rounded-full transition-all duration-75"
                      style={{ width: `${((liveInputDb ?? MIN_NOISE_FLOOR) - MIN_NOISE_FLOOR) / (MAX_NOISE_FLOOR - MIN_NOISE_FLOOR) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    현재: {liveInputDb !== null ? `${liveInputDb} dB` : '—'}
                  </span>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <span className="settings-item-title shrink-0">입력 볼륨</span>
              <div className="settings-slider-wrap flex items-center gap-3 min-w-0 flex-1 max-w-md">
                <input
                  type="range"
                  min={MIN_INPUT_VOLUME}
                  max={MAX_INPUT_VOLUME}
                  value={Math.max(MIN_INPUT_VOLUME, Math.min(MAX_INPUT_VOLUME, settings.inputVolume ?? 100))}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10)
                    if (!isNaN(v)) update('inputVolume', clamp(v, MIN_INPUT_VOLUME, MAX_INPUT_VOLUME))
                  }}
                  className="settings-slider flex-1 min-w-0"
                />
                <span className="shrink-0 w-10 text-right text-gray-600 dark:text-gray-400">{Math.max(MIN_INPUT_VOLUME, Math.min(MAX_INPUT_VOLUME, settings.inputVolume ?? 100))}%</span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="settings-item-title shrink-0">음성 증폭</span>
              <div className="settings-slider-wrap flex items-center gap-3 min-w-0 flex-1 max-w-md">
                <input
                  type="range"
                  min={MIN_VOICE_AMP}
                  max={MAX_VOICE_AMP}
                  value={Math.max(MIN_VOICE_AMP, Math.min(MAX_VOICE_AMP, settings.voiceAmplification ?? 100))}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10)
                    if (!isNaN(v)) update('voiceAmplification', clamp(v, MIN_VOICE_AMP, MAX_VOICE_AMP))
                  }}
                  className="settings-slider flex-1 min-w-0"
                />
                <span className="shrink-0 w-10 text-right text-gray-600 dark:text-gray-400">{Math.max(MIN_VOICE_AMP, Math.min(MAX_VOICE_AMP, settings.voiceAmplification ?? 100))}%</span>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">호칭</span>
            <input
              type="text"
              value={settings.wakeWords}
              onChange={(e) => update('wakeWords', e.target.value)}
              placeholder="쉼표로 구분하여 입력 (예: 뚜브릿지, 듀브리지)"
              className="border border-gray-200 dark:border-gray-600 rounded px-3 py-1.5 bg-white dark:bg-gray-800 text-[#282828] dark:text-gray-200 min-w-[200px] flex-1 max-w-md"
            />
          </div>
          <div className="flex items-start justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0 pt-2">업무판단 단어</span>
            <textarea
              value={settings.workWords}
              onChange={(e) => update('workWords', e.target.value)}
              placeholder="쉼표로 구분 (예: 일정, 미팅, 확인)"
              rows={5}
              className="border border-gray-200 dark:border-gray-600 rounded px-3 py-2 bg-white dark:bg-gray-800 text-[#282828] dark:text-gray-200 min-w-[200px] flex-1 max-w-md resize-y"
            />
          </div>
          <div className="flex items-start justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0 pt-2">종료단어</span>
            <textarea
              value={settings.endingWords}
              onChange={(e) => update('endingWords', e.target.value)}
              placeholder="쉼표로 구분 (예: 알았어, 오케이, 응)"
              rows={3}
              className="border border-gray-200 dark:border-gray-600 rounded px-3 py-2 bg-white dark:bg-gray-800 text-[#282828] dark:text-gray-200 min-w-[200px] flex-1 max-w-md resize-y"
            />
          </div>
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-t border-gray-100 dark:border-gray-700">
            <span className="settings-item-title shrink-0">VOSK연결</span>
            <VoskStatusDisplay />
          </div>
        </div>
      </section>

      {/* [일반] */}
      <section className={sectionClass}>
        <h3 className="font-medium text-[#282828] dark:text-gray-300 mb-4">일반</h3>
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-1px_rgba(0,0,0,0.06)] settings-divide-y-80 text-sm">

          {/* 테마 */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">테마</span>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="theme"
                  checked={settings.theme === 'light'}
                  onChange={() => update('theme', 'light')}
                  className="theme-radio w-4 h-4 accent-primary"
                />
                <span>라이트 모드</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="theme"
                  checked={settings.theme === 'dark'}
                  onChange={() => update('theme', 'dark')}
                  className="theme-radio w-4 h-4 accent-primary"
                />
                <span>다크 모드</span>
              </label>
            </div>
          </div>

          {/* 시스템 폰트 */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">시스템 폰트</span>
            <select
              value={settings.systemFont}
              onChange={(e) => update('systemFont', e.target.value)}
              className="border border-gray-200 dark:border-gray-600 rounded px-3 py-1.5 bg-white dark:bg-gray-800 text-[#282828] dark:text-gray-200 min-w-[140px]"
            >
              {FONT_OPTIONS.map((o) => (
                <option key={o.id} value={o.value} style={{ fontFamily: o.value }}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>

          {/* 채팅 폰트 */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">채팅 폰트</span>
            <select
              value={settings.chatFont}
              onChange={(e) => update('chatFont', e.target.value)}
              className="border border-gray-200 dark:border-gray-600 rounded px-3 py-1.5 bg-white dark:bg-gray-800 text-[#282828] dark:text-gray-200 min-w-[140px]"
            >
              {FONT_OPTIONS.map((o) => (
                <option key={o.id} value={o.value} style={{ fontFamily: o.value }}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>

          {/* 시스템 폰트 크기 */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">시스템 폰트 크기</span>
            <div className="settings-slider-wrap flex items-center gap-3 min-w-0">
              <input
                type="text"
                value={systemInput}
                onChange={(e) => setSystemInput(e.target.value)}
                onBlur={handleSystemBlur}
                className="w-14 border border-gray-200 dark:border-gray-600 rounded px-2 py-1 text-center bg-white dark:bg-gray-800 text-[#282828] dark:text-gray-200 shrink-0"
              />
              <span className="shrink-0">%</span>
              <input
                type="range"
                min={MIN_SYSTEM}
                max={MAX_SYSTEM}
                value={settings.systemFontSize}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10)
                  update('systemFontSize', v)
                  setSystemInput(String(v))
                }}
                className="settings-slider flex-1 min-w-0"
              />
            </div>
          </div>

          {/* 채팅 폰트 크기 */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">채팅 폰트 크기</span>
            <div className="settings-slider-wrap flex items-center gap-3 min-w-0">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onBlur={handleChatBlur}
                className="w-14 border border-gray-200 dark:border-gray-600 rounded px-2 py-1 text-center bg-white dark:bg-gray-800 text-[#282828] dark:text-gray-200 shrink-0"
              />
              <span className="shrink-0">%</span>
              <input
                type="range"
                min={MIN_CHAT}
                max={MAX_CHAT}
                value={settings.chatFontSize}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10)
                  update('chatFontSize', v)
                  setChatInput(String(v))
                }}
                className="settings-slider flex-1 min-w-0"
              />
            </div>
          </div>

          {/* 윈도우 자동 실행 */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">윈도우 자동 실행</span>
            <div className="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={settings.launchAtLogin}
              onClick={() => update('launchAtLogin', !settings.launchAtLogin)}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                settings.launchAtLogin
                  ? 'bg-primary'
                  : 'bg-gray-300 dark:bg-gray-600'
              }`}
            >
              <span
                className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  settings.launchAtLogin ? 'left-6' : 'left-1'
                }`}
              />
            </button>
            {settings.launchAtLogin && (
              <span className="text-[#282828] dark:text-gray-400">시작 프로그램에 등록됨</span>
            )}
            </div>
          </div>
        </div>
      </section>

      {/* [알림] */}
      <section className={sectionClass}>
        <h3 className="font-medium text-[#282828] dark:text-gray-300 mb-4">알림</h3>
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-1px_rgba(0,0,0,0.06)] settings-divide-y-80 text-sm">

          {/* 알림 활성화 */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">알림 활성화</span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.notificationEnabled}
              onClick={() => update('notificationEnabled', !settings.notificationEnabled)}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                settings.notificationEnabled ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-600'
              }`}
            >
              <span
                className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                  settings.notificationEnabled ? 'left-6' : 'left-1'
                }`}
              />
            </button>
          </div>

          {settings.notificationEnabled && (
            <>
              {/* 알림 방식 */}
              <div className="flex items-start justify-between gap-4 px-5 py-4">
                <span className="settings-item-title shrink-0 pt-0.5">알림 방식</span>
                <div className="flex flex-wrap gap-6 justify-end">
                  <div className="flex items-center gap-2">
                    <span>오버레이 알림</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.overlayNotification}
                      onClick={() => {
                        const next = !settings.overlayNotification
                        update('overlayNotification', next)
                        if (next) {
                          setShowOverlayPreview(true)
                          const sel = allSounds.find((s) => s.id === settings.notificationSoundId)
                          if (sel && !settings.notificationMuted && settings.notificationVolume > 0) {
                            playSound(sel, settings.notificationVolume, false)
                          }
                        }
                      }}
                      className={`relative w-11 h-6 rounded-full transition-colors ${
                        settings.overlayNotification ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-600'
                      }`}
                    >
                      <span
                        className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          settings.overlayNotification ? 'left-6' : 'left-1'
                        }`}
                      />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span>네이티브 토스트</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.toastNotification}
                      onClick={() => {
                        const next = !settings.toastNotification
                        update('toastNotification', next)
                        if (next) {
                          if ('Notification' in window && Notification.permission === 'granted') {
                            new Notification('업무 등록 알림', {
                              body: '새로운 <회의 일정> 업무가 등록되었습니다.'
                            })
                          } else if ('Notification' in window && Notification.permission !== 'denied') {
                            Notification.requestPermission().then((p) => {
                              if (p === 'granted')
                                new Notification('업무 등록 알림', {
                                  body: '새로운 <회의 일정> 업무가 등록되었습니다.'
                                })
                            })
                          }
                          const sel = allSounds.find((s) => s.id === settings.notificationSoundId)
                          if (sel && !settings.notificationMuted && settings.notificationVolume > 0) {
                            playSound(sel, settings.notificationVolume, false)
                          }
                        }
                      }}
                      className={`relative w-11 h-6 rounded-full transition-colors ${
                        settings.toastNotification ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-600'
                      }`}
                    >
                      <span
                        className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                          settings.toastNotification ? 'left-6' : 'left-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* 알림창 위치 */}
              <div className="flex items-start justify-between gap-4 px-5 py-4">
                <span className="settings-item-title shrink-0 pt-1">알림창 위치</span>
                <div className="flex flex-wrap gap-2 min-w-0 flex-1 justify-end">
                  {NOTIFICATION_POSITIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => update('notificationPosition', p.id)}
                      className={`icon-fixed-40 rounded flex items-center justify-center transition-colors shrink-0 ${
                        settings.notificationPosition === p.id
                          ? 'bg-primary text-white'
                          : 'bg-transparent text-[#686868] dark:text-gray-300 hover:text-primary'
                      }`}
                    >
                      <PositionIcon id={p.id} />
                    </button>
                  ))}
                </div>
              </div>

              {/* 알림창 크기 */}
              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <span className="settings-item-title shrink-0">알림창 크기</span>
                <div className="settings-slider-wrap flex items-center gap-3 min-w-0">
                  <span className="w-8 shrink-0">{settings.notificationSize}%</span>
                  <input
                    type="range"
                    min={MIN_NOTIFICATION_SIZE}
                    max={MAX_NOTIFICATION_SIZE}
                    value={settings.notificationSize}
                    onChange={(e) => update('notificationSize', parseInt(e.target.value, 10))}
                    className="settings-slider flex-1 min-w-0"
                  />
                </div>
              </div>

              {/* 알림창 지속시간 */}
              <div className="space-y-2 px-5 py-4">
                <div className="flex items-center justify-between gap-4">
                  <span className="settings-item-title shrink-0">알림창 지속시간</span>
                  <div className="flex gap-4">
                    <button
                      type="button"
                      onClick={() => update('notificationDuration', 'persistent')}
                      className={`px-3 py-1 rounded-full ${
                        settings.notificationDuration === 'persistent'
                          ? 'bg-primary text-white'
                          : 'bg-white border border-gray-200 dark:border-gray-500 text-[#282828] dark:text-gray-200'
                      }`}
                    >
                      지속
                    </button>
                    <button
                      type="button"
                      onClick={() => update('notificationDuration', 'timer')}
                      className={`px-3 py-1 rounded-full ${
                        settings.notificationDuration === 'timer'
                          ? 'bg-primary text-white'
                          : 'bg-white border border-gray-200 dark:border-gray-500 text-[#282828] dark:text-gray-200'
                      }`}
                    >
                      타이머
                    </button>
                  </div>
                </div>
                {settings.notificationDuration === 'timer' && (
                  <div className="flex justify-end ml-[25%] min-w-0">
                    <div className="settings-slider-wrap flex items-center gap-3 min-w-0">
                      <span className="w-8 shrink-0">{settings.notificationTimerSeconds}초</span>
                      <input
                        type="range"
                        min={MIN_TIMER}
                        max={MAX_TIMER}
                        value={settings.notificationTimerSeconds}
                        onChange={(e) =>
                          update('notificationTimerSeconds', parseInt(e.target.value, 10))
                        }
                        className="settings-slider flex-1 min-w-0"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 알림 효과음 */}
              <div className="flex flex-col sm:flex-row sm:items-start gap-4 px-5 py-4">
                <span className="settings-item-title shrink-0 pt-0.5">알림 효과음</span>
                <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap gap-2">
                  {allSounds.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center gap-2 p-2 rounded shrink-0"
                    >
                      <input
                        type="radio"
                        name="notificationSound"
                        checked={settings.notificationSoundId === s.id}
                        onChange={() => {
                          update('notificationSoundId', s.id)
                          playSound(s, settings.notificationVolume, settings.notificationMuted)
                        }}
                      />
                      <span className={`truncate text-xs max-w-[120px] ${settings.notificationSoundId === s.id ? 'text-primary font-medium' : 'text-[#282828] dark:text-gray-200'}`}>{s.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          playSound(s, settings.notificationVolume, settings.notificationMuted)
                        }
                        className="p-1 text-primary shrink-0 hover:opacity-80 transition-opacity"
                        title="재생"
                      >
                        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-primary icon-fixed-22">
                          <path d="M11 0C17.0751 0 22 4.92487 22 11C22 17.0751 17.0751 22 11 22C4.92487 22 0 17.0751 0 11C0 4.92487 4.92487 0 11 0ZM11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11C20 6.02944 15.9706 2 11 2ZM8 7.53613C8 6.76633 8.83333 6.28502 9.5 6.66992L15.5 10.1338C16.1667 10.5187 16.1667 11.4813 15.5 11.8662L9.5 15.3301C8.83333 15.715 8 15.2337 8 14.4639V7.53613Z" fill="currentColor"/>
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
                <input
                  ref={soundInputRef}
                  type="file"
                  accept={SOUND_ACCEPT}
                  className="hidden"
                  onChange={handleSoundFileSelect}
                />
                <div className="flex justify-end">
                <button type="button" onClick={handleAddSound} className="text-primary text-xs">
                  + 효과음 추가
                </button>
                </div>
                </div>
              </div>

              {/* 알림 음량 */}
              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <span className="settings-item-title shrink-0">알림 음량</span>
                <div className="settings-slider-wrap flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() =>
                      update('notificationMuted', !settings.notificationMuted)
                    }
                    className="icon-fixed-36 flex items-center justify-center rounded text-[#282828] dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                    title={settings.notificationMuted ? '음소거 해제' : '음소거'}
                  >
                    {settings.notificationMuted || settings.notificationVolume === 0 ? (
                      <svg width="22" height="18" viewBox="0 0 22 18" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-22x18 text-primary">
                        <path d="M10.1191 0.497443C10.9086 0.0924747 11.7735 -0.180334 12.668 0.141974C12.9509 0.243978 13.2213 0.38947 13.4629 0.568732C14.198 1.11439 14.4896 1.95216 14.6436 2.82752C14.7387 3.3712 14.3757 3.89013 13.832 3.98572C13.2883 4.08122 12.7697 3.71685 12.6738 3.17322C12.5473 2.45377 12.3789 2.25569 12.2705 2.17518C12.1838 2.11084 12.0861 2.05871 11.9893 2.02381C11.8925 1.989 11.6707 1.94926 11.0322 2.27674C10.3926 2.60491 9.57236 3.17302 8.36719 4.01209L8.16406 4.15369C7.79512 4.41056 7.51495 4.60889 7.20508 4.7533C6.91603 4.88797 6.61135 4.98548 6.29785 5.04139C5.96051 5.10153 5.61981 5.09803 5.17871 5.09803C3.80645 5.09803 3.44773 5.1213 3.14746 5.26795C2.84059 5.41794 2.48713 5.76443 2.31641 6.09901C2.14188 6.44144 2.10276 6.79346 2.03027 8.0492C2.01083 8.38623 2 8.7086 2 9.00037C2.00001 9.29215 2.01082 9.61453 2.03027 9.95154C2.10277 11.2074 2.14175 11.5592 2.31641 11.9017C2.48723 12.2363 2.84066 12.5829 3.14746 12.7328C3.44769 12.8794 3.80674 12.9027 5.17871 12.9027C5.61985 12.9027 5.96048 12.8992 6.29785 12.9594C6.61139 13.0153 6.916 13.1127 7.20508 13.2474C7.51494 13.3919 7.79507 13.5902 8.16406 13.8471L8.36719 13.9887C9.57235 14.8277 10.3926 15.3959 11.0322 15.724C11.6702 16.0512 11.8924 16.0117 11.9893 15.9769C12.086 15.9421 12.1838 15.8899 12.2705 15.8256C12.3788 15.7452 12.5472 15.5471 12.6738 14.8275C12.7695 14.2836 13.2881 13.9195 13.832 14.015C14.3758 14.1107 14.739 14.6294 14.6436 15.1732C14.4896 16.0485 14.1981 16.8865 13.4629 17.432C13.2213 17.6112 12.9509 17.7568 12.668 17.8588C11.7737 18.181 10.9085 17.9082 10.1191 17.5033C9.33064 17.0988 8.38003 16.4337 7.22461 15.6293L7.02051 15.4887C6.59586 15.193 6.4777 15.1147 6.36035 15.0599C6.22715 14.9979 6.08787 14.9534 5.94629 14.9281C5.82319 14.9062 5.68792 14.9027 5.17871 14.9027C3.99971 14.9027 3.08222 14.9266 2.26953 14.5297C1.55963 14.1829 0.895937 13.5178 0.535156 12.8109C0.1285 12.0139 0.0984152 11.1798 0.0341797 10.0668C0.0131732 9.70285 1.20273e-05 9.34057 0 9.00037C0 8.66018 0.0131792 8.29791 0.0341797 7.93397C0.0984237 6.82087 0.128623 5.98689 0.535156 5.18983C0.895863 4.48292 1.55958 3.81798 2.26953 3.47108C3.08227 3.07404 3.99963 3.09803 5.17871 3.09803C5.68781 3.09803 5.82322 3.09453 5.94629 3.07264C6.08783 3.0474 6.22718 3.00282 6.36035 2.9408C6.47774 2.8861 6.59582 2.80777 7.02051 2.51209L7.22461 2.37147C8.38004 1.56703 9.33062 0.902011 10.1191 0.497443ZM20.293 5.28943C20.6835 4.89894 21.3165 4.89892 21.707 5.28943C22.0974 5.67997 22.0975 6.31303 21.707 6.7035L19.4141 8.99647L21.707 11.2894C22.0973 11.68 22.0975 12.313 21.707 12.7035C21.3166 13.0938 20.6834 13.0937 20.293 12.7035L18 10.4105L15.707 12.7035C15.3166 13.0938 14.6834 13.0938 14.293 12.7035C13.9025 12.313 13.9026 11.68 14.293 11.2894L16.5859 8.99647L14.293 6.7035C13.9025 6.31303 13.9026 5.67997 14.293 5.28943C14.6835 4.89892 15.3165 4.89891 15.707 5.28943L18 7.5824L20.293 5.28943Z" fill="currentColor"/>
                      </svg>
                    ) : (
                      <svg width="22" height="19" viewBox="0 0 22 19" fill="none" xmlns="http://www.w3.org/2000/svg" className="icon-fixed-22x19 text-[#686868] dark:text-gray-400">
                        <path d="M10.876 0.494429C11.7207 0.0841564 12.6107 -0.173444 13.5234 0.137984C13.8174 0.23835 14.1003 0.38226 14.3545 0.560836C15.1419 1.11423 15.4582 1.98013 15.624 2.90068C15.7889 3.81665 15.8434 5.02812 15.9121 6.50712C15.9639 7.62108 16 8.60071 16 9.15947C16 9.7181 15.9639 10.697 15.9121 11.8108C15.8434 13.2898 15.7889 14.5012 15.624 15.4173C15.4583 16.338 15.142 17.2036 14.3545 17.7571C14.1002 17.9358 13.8176 18.0805 13.5234 18.181C12.6105 18.4925 11.7209 18.2339 10.876 17.8235C10.0336 17.4143 9.01458 16.7405 7.76758 15.9183L7.54883 15.7737C7.09432 15.4741 6.95996 15.3893 6.82422 15.3294C6.67261 15.2625 6.51301 15.2144 6.34961 15.1868C6.20333 15.1621 6.04442 15.1595 5.5 15.1595C4.21914 15.1595 3.26592 15.1808 2.41992 14.7894C1.67622 14.4452 0.966887 13.7783 0.578125 13.0569C0.138427 12.2407 0.106283 11.3833 0.0371094 10.2483C0.0144696 9.87677 5.6665e-06 9.50722 0 9.15947C1.0132e-05 8.8116 0.0144555 8.44131 0.0371094 8.06962C0.106255 6.935 0.138433 6.07812 0.578125 5.26201C0.966938 4.54056 1.67614 3.87273 2.41992 3.52861C3.26587 3.13731 4.21925 3.15947 5.5 3.15947C6.04461 3.15947 6.20329 3.15585 6.34961 3.13115C6.51304 3.10354 6.67258 3.05549 6.82422 2.98857C6.95988 2.92866 7.09446 2.84382 7.54883 2.54423L7.76758 2.40068C9.01457 1.57849 10.0336 0.903622 10.876 0.494429ZM12.877 2.03056C12.7226 1.97797 12.4418 1.95771 11.749 2.29423C11.0533 2.63229 10.1644 3.21561 8.86914 4.06962L8.64941 4.21416C8.24931 4.47796 7.95613 4.67549 7.63184 4.81865C7.32854 4.9525 7.0095 5.0486 6.68262 5.1038C6.33298 5.16283 5.9794 5.15947 5.5 5.15947C4.03336 5.15947 3.61236 5.18096 3.25977 5.34404C2.90867 5.50648 2.52258 5.86966 2.33887 6.21025C2.15226 6.55658 2.11136 6.90939 2.0332 8.19169C2.01228 8.53497 2.00001 8.86274 2 9.15947C2.00001 9.45614 2.01229 9.78404 2.0332 10.1272C2.11133 11.4089 2.15247 11.7615 2.33887 12.1077C2.52241 12.4483 2.90857 12.8113 3.25977 12.9739C3.6124 13.1371 4.03314 13.1595 5.5 13.1595C5.97941 13.1595 6.33298 13.1561 6.68262 13.2151C7.00945 13.2703 7.32859 13.3655 7.63184 13.4993C7.95612 13.6424 8.24942 13.8401 8.64941 14.1038L8.86914 14.2483C10.1646 15.1025 11.0532 15.6866 11.749 16.0247C12.4423 16.3615 12.7226 16.3401 12.877 16.2874C12.9919 16.2482 13.1057 16.1912 13.2051 16.1214C13.3401 16.0264 13.5203 15.8123 13.6553 15.0628C13.7911 14.3081 13.8426 13.2557 13.9141 11.7181C13.9661 10.5981 14 9.66451 14 9.15947C14 8.65431 13.9661 7.71996 13.9141 6.5999C13.8426 5.0622 13.7911 4.00976 13.6553 3.25517C13.5204 2.50618 13.3401 2.29255 13.2051 2.19755C13.1057 2.12775 12.9919 2.06978 12.877 2.03056ZM18.8594 2.39091C19.2835 2.0376 19.915 2.09491 20.2686 2.51884L19.6094 3.06865C20.23 2.55152 20.2661 2.52116 20.2686 2.51982L20.2715 2.52275C20.2726 2.52407 20.2741 2.52607 20.2754 2.52763C20.2779 2.53073 20.281 2.53443 20.2842 2.53837C20.2907 2.54651 20.2985 2.5569 20.3076 2.56865C20.3261 2.59255 20.3501 2.62448 20.3779 2.66337C20.4338 2.74165 20.5075 2.85103 20.5918 2.9915C20.7607 3.27307 20.9745 3.68216 21.1836 4.22587C21.6028 5.31597 22 6.93785 22 9.15947C22 11.3811 21.6028 13.0029 21.1836 14.0931C20.9745 14.6368 20.7607 15.0458 20.5918 15.3274C20.5075 15.4679 20.4339 15.5773 20.3779 15.6556C20.3502 15.6944 20.3261 15.7264 20.3076 15.7503C20.2985 15.762 20.2907 15.7724 20.2842 15.7806C20.281 15.7845 20.2779 15.7882 20.2754 15.7913C20.2741 15.7928 20.2726 15.7948 20.2715 15.7962L20.2686 15.7991C20.2646 15.7965 20.2132 15.7538 19.5 15.1595L20.2686 15.8001C19.915 16.2243 19.2836 16.2816 18.8594 15.928C18.4366 15.5754 18.3784 14.9469 18.7285 14.5227C18.7329 14.517 18.7409 14.5066 18.751 14.4925C18.7771 14.4559 18.821 14.3914 18.877 14.2981C18.9892 14.111 19.1507 13.8062 19.3164 13.3753C19.6471 12.5154 20 11.1371 20 9.15947C20 7.18182 19.6471 5.80344 19.3164 4.94365C19.1506 4.51269 18.9892 4.20787 18.877 4.0208C18.821 3.92753 18.777 3.86294 18.751 3.82646C18.738 3.80836 18.729 3.79665 18.7256 3.79228L18.7246 3.7913C18.379 3.36718 18.4381 2.74208 18.8594 2.39091ZM17.0146 5.28544C17.4973 5.01754 18.1058 5.19165 18.374 5.67412L17.5 6.15947L18.375 5.67509L18.3779 5.68095C18.3793 5.68348 18.3812 5.6868 18.3828 5.68974C18.3862 5.69601 18.3904 5.70411 18.3945 5.7122C18.4029 5.72848 18.4135 5.74911 18.4248 5.77275C18.4475 5.82038 18.4756 5.88322 18.5068 5.96123C18.5697 6.11828 18.6455 6.3379 18.7188 6.62334C18.8654 7.19536 19 8.0295 19 9.15947C19 10.2894 18.8654 11.1235 18.7188 11.6956C18.6456 11.981 18.5697 12.2006 18.5068 12.3577C18.4756 12.4357 18.4475 12.4985 18.4248 12.5462C18.4136 12.5698 18.4029 12.5904 18.3945 12.6067C18.3904 12.6148 18.3862 12.6229 18.3828 12.6292C18.3812 12.6321 18.3793 12.6354 18.3779 12.638L18.375 12.6438C18.3748 12.6443 18.3742 12.6451 17.5 12.1595L18.374 12.6448C18.1058 13.1275 17.4974 13.3016 17.0146 13.0335C16.5323 12.7654 16.3585 12.1577 16.626 11.6751H16.625L16.624 11.677C16.6235 11.678 16.6226 11.6791 16.6221 11.68C16.6212 11.6816 16.6207 11.6836 16.6201 11.6849C16.6188 11.6873 16.6178 11.6896 16.6172 11.6907C16.6174 11.6899 16.6175 11.6882 16.6182 11.6868C16.6228 11.677 16.6341 11.6528 16.6494 11.6145C16.6803 11.5373 16.7296 11.4 16.7812 11.1985C16.8845 10.7956 17 10.129 17 9.15947C17 8.18985 16.8845 7.52327 16.7812 7.12041C16.7295 6.91881 16.6803 6.78157 16.6494 6.70439C16.634 6.66592 16.6227 6.64172 16.6182 6.63212C16.6176 6.63065 16.6175 6.62895 16.6172 6.62822C16.6177 6.62929 16.6188 6.63152 16.6201 6.63408C16.6208 6.63534 16.6212 6.63733 16.6221 6.63896C16.6225 6.63979 16.6235 6.64097 16.624 6.64189L16.625 6.64384L16.626 6.64287C16.3593 6.16039 16.5325 5.5533 17.0146 5.28544Z" fill="currentColor"/>
                      </svg>
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={settings.notificationMuted ? 0 : settings.notificationVolume}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10)
                      update('notificationVolume', v)
                      if (v === 0) update('notificationMuted', true)
                      else update('notificationMuted', false)
                    }}
                    className="settings-slider flex-1 min-w-0 w-24"
                  />
                  <span className="w-8 text-xs">
                    {settings.notificationMuted ? 0 : settings.notificationVolume}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* [캡처 설정] */}
      <section className={sectionClass}>
        <h3 className="font-medium text-[#282828] dark:text-gray-300 mb-4">캡처 설정</h3>
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-1px_rgba(0,0,0,0.06)] settings-divide-y-80 text-sm">

          {/* 임시저장폴더 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">임시저장폴더</span>
            <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial sm:max-w-md">
              <span className="truncate flex-1 text-[#686868] dark:text-gray-400 text-xs" title={displayScreenshotFolder}>
                {displayScreenshotFolder}
              </span>
              <button
                type="button"
                onClick={handleSelectFolder}
                className="shrink-0 px-3 py-1.5 rounded border border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                폴더 찾기
              </button>
              <button
                type="button"
                onClick={handleOpenFolder}
                disabled={!(settings.captureScreenshotFolder || defaultScreenshotFolder)}
                className="shrink-0 px-3 py-1.5 rounded border border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent"
              >
                폴더 열기
              </button>
            </div>
          </div>

          {/* 캐시정리 */}
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">캐시정리</span>
            <div className="flex items-center gap-2">
              {cacheClearMessage && (
                <span className="text-xs text-[#686868] dark:text-gray-400">{cacheClearMessage}</span>
              )}
              <button
                type="button"
                onClick={handleClearCache}
                className="px-3 py-1.5 rounded border border-gray-200 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                캐시 삭제
              </button>
            </div>
          </div>

          {/* 부분캡처 핫키 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">부분캡처 핫키</span>
            <HotkeyPicker
              value={settings.capturePartialHotkey}
              onChange={(v) => update('capturePartialHotkey', v)}
              minKeys={2}
              maxKeys={3}
            />
          </div>

          {/* 활성창 캡처 핫키 */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4">
            <span className="settings-item-title shrink-0">활성창 캡처 핫키</span>
            <HotkeyPicker
              value={settings.captureWindowHotkey}
              onChange={(v) => update('captureWindowHotkey', v)}
              minKeys={2}
              maxKeys={3}
            />
          </div>
        </div>
      </section>

      {/* [업데이트] */}
      <section className={sectionClass}>
        <h3 className="font-medium text-[#282828] dark:text-gray-300 mb-4">업데이트</h3>
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-1px_rgba(0,0,0,0.06)] text-sm">
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="flex flex-col">
              <span className="settings-item-title">현재 버전</span>
              <span className="text-xs text-[#686868] dark:text-gray-400 mt-0.5">
                v{appVersion}
              </span>
              {updateStatus && (
                <span className="text-[11px] text-[#686868] dark:text-gray-400 mt-1">
                  {updateStatus === 'checking' && '업데이트 확인 중...'}
                  {updateStatus === 'available' && '업데이트 다운로드 중...'}
                  {updateStatus === 'downloading' && `다운로드 중...${updateProgress != null ? ` (${Math.round(updateProgress)}%)` : ''}`}
                  {updateStatus === 'downloaded' && '다운로드 완료. 재시작하여 적용하세요.'}
                  {updateStatus === 'not-available' && '현재 버전이 최신버전입니다.'}
                  {updateStatus === 'dev-mode' && (updateErrorMessage || '개발 모드에서는 업데이트 확인을 지원하지 않습니다.')}
                  {updateStatus === 'error' && (
                    <>
                      업데이트 오류
                      {updateErrorMessage && (
                        <span className="block mt-1 text-red-600 dark:text-red-400 break-all">
                          {updateErrorMessage}
                        </span>
                      )}
                    </>
                  )}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {updateStatus === 'downloaded' ? (
                <button
                  type="button"
                  onClick={() => window.electronAPI?.installUpdate?.()}
                  className="px-4 py-2 rounded bg-primary text-white text-xs hover:opacity-90 transition-opacity"
                >
                  재시작하여 적용
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => window.electronAPI?.checkForUpdates?.()}
                  className="px-4 py-2 rounded border border-gray-200 dark:border-gray-600 text-xs text-[#282828] dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                >
                  업데이트 확인
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {showOverlayPreview && (
        <NotificationOverlayPreview
          settings={settings}
          onClose={() => setShowOverlayPreview(false)}
        />
      )}
    </div>
  )
}
