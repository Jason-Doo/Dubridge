/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_MASTER_KEY: string
  readonly VITE_USER_ID?: string
  readonly VITE_WORKER_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface ElectronAPI {
  platform: string
  windowMinimize: () => void
  windowMaximize: () => void
  windowClose: () => void
  focusWindow: () => void
  fetchHolidays: (year: string, year2?: string) => Promise<{ success: boolean; message: string; data: { date: number; name: string }[] }>
  getSettings: () => Promise<Record<string, unknown> | null>
  saveSettings: (s: Record<string, unknown>) => Promise<void>
  selectScreenshotFolder: (defaultPath?: string) => Promise<string | null>
  openScreenshotFolder: (folderPath: string) => Promise<{ ok: boolean; error?: string }>
  getDefaultScreenshotFolder: () => Promise<string>
  clearScreenshotCache: (folderPath: string) => Promise<{ ok: boolean; deleted?: number; error?: string }>
  setLaunchAtLogin: (openAtLogin: boolean) => Promise<void>
  getDefaultSounds: () => Promise<{ id: string; name: string; path: string }[]>
  onViewModeHotkey: (callback: (mode: 'split' | 'full') => void) => () => void
  registerCaptureHotkeys: (payload: { capturePartialHotkey: string; captureWindowHotkey: string }) => Promise<void>
  onCaptureImageReceived: (callback: (data: { base64: string; mimeType: string }) => void) => () => void
  onCaptureError: (callback: (message: string) => void) => () => void
  onVoiceRecordingState: (callback: (isRecording: boolean) => void) => () => void
  onVoiceSendMessage: (callback: (content: string) => void) => () => void
  onVoiceRecordingsToUpload: (callback: (data: { files: { base64: string; filename: string }[] }) => void) => () => void
  syncVoiceSettings: (config: {
    voiceMonitoringEnabled?: boolean
    inputDeviceId?: string
    wakeWords?: string
    workWords?: string
    endingWords?: string
    voskServerUrl?: string
    noiseFloorDb?: number
    inputVolume?: number
    voiceAmplification?: number
  }) => void
  sendRecordButtonPress: () => void
  sendRecordStop: () => void
  sendVoiceRecordingStarted: () => void
  sendVoiceAudioChunk: (data: ArrayBuffer) => void
  sendVoiceRecordingComplete: (trigger?: 'button' | 'vad', isSegment?: boolean) => void
  sendVoiceError: (message: string) => void
  onVoiceRecordButton: (callback: () => void) => () => void
  onVoiceStopRecording: (callback: () => void) => () => void
  onVoiceEnterContentAnalysis: (callback: () => void) => () => void
  onVoiceEndingWordDetected: (callback: () => void) => () => void
  onVoiceVoskCheckResult: (callback: (data: { loadOk: boolean | null; loadError: string | null }) => void) => () => void
  onVoiceVoskDebug: (callback: (text: string) => void) => () => void
  onVoiceVoskAudioAcked: (callback: (data: { count: number; ready: boolean }) => void) => () => void
  sendVoiceContentAnalysisEnd: () => void
  sendVoiceVoskAudio: (data: ArrayBuffer) => void
  sendVoiceManualEnterContentAnalysis: () => void
  connectVosk: () => void
  disconnectVosk: () => void

  // 업데이트 (electron-updater)
  getAppVersion?: () => Promise<string>
  checkForUpdates?: () => Promise<{ ok: boolean; error?: string }>
  installUpdate?: () => void
  onUpdateStatus?: (callback: (data: { status: string; message?: string; progress?: number }) => void) => () => void
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI
  }
}

export {}
