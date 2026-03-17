import { contextBridge, ipcRenderer } from 'electron'

ipcRenderer.on('view-mode:split', () => {
  window.dispatchEvent(new CustomEvent('electron:view-mode', { detail: 'split' }))
})
ipcRenderer.on('view-mode:full', () => {
  window.dispatchEvent(new CustomEvent('electron:view-mode', { detail: 'full' }))
})

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowMaximize: () => ipcRenderer.send('window:maximize'),
  windowClose: () => ipcRenderer.send('window:close'),
  focusWindow: () => ipcRenderer.send('window:focus'),
  fetchHolidays: (year: string, year2?: string) => ipcRenderer.invoke('fetch-holidays', year, year2),
  getDefaultSounds: () => ipcRenderer.invoke('get-default-sounds') as Promise<{ id: string; name: string; path: string }[]>,
  setLaunchAtLogin: (openAtLogin: boolean) => ipcRenderer.invoke('set-launch-at-login', openAtLogin),
  getSettings: () => ipcRenderer.invoke('get-settings') as Promise<Record<string, unknown> | null>,
  saveSettings: (s: Record<string, unknown>) => ipcRenderer.invoke('save-settings', s),
  selectScreenshotFolder: (defaultPath?: string) => ipcRenderer.invoke('select-screenshot-folder', defaultPath) as Promise<string | null>,
  openScreenshotFolder: (folderPath: string) => ipcRenderer.invoke('open-screenshot-folder', folderPath) as Promise<{ ok: boolean; error?: string }>,
  getDefaultScreenshotFolder: () => ipcRenderer.invoke('get-default-screenshot-folder') as Promise<string>,
  clearScreenshotCache: (folderPath: string) => ipcRenderer.invoke('clear-screenshot-cache', folderPath) as Promise<{ ok: boolean; deleted?: number; error?: string }>,
  onViewModeHotkey: (callback: (mode: 'split' | 'full') => void) => {
    const handler = (e: CustomEvent<'split' | 'full'>) => callback(e.detail)
    window.addEventListener('electron:view-mode', handler as EventListener)
    return () => window.removeEventListener('electron:view-mode', handler as EventListener)
  },
  registerCaptureHotkeys: (payload: { capturePartialHotkey: string; captureWindowHotkey: string }) =>
    ipcRenderer.invoke('register-capture-hotkeys', payload),
  onCaptureImageReceived: (callback: (data: { base64: string; mimeType: string }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, data: { base64: string; mimeType: string }) => callback(data)
    ipcRenderer.on('capture:image-received', handler)
    return () => ipcRenderer.removeListener('capture:image-received', handler)
  },
  onCaptureError: (callback: (message: string) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, message: string) => callback(message)
    ipcRenderer.on('capture:error', handler)
    return () => ipcRenderer.removeListener('capture:error', handler)
  },
  onVoiceRecordingState: (callback: (isRecording: boolean) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, isRecording: boolean) => callback(isRecording)
    ipcRenderer.on('voice:recording-state', handler)
    return () => ipcRenderer.removeListener('voice:recording-state', handler)
  },
  onVoiceSendMessage: (callback: (content: string) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, content: string) => callback(content)
    ipcRenderer.on('voice:send-message', handler)
    return () => ipcRenderer.removeListener('voice:send-message', handler)
  },
  onVoiceRecordingsToUpload: (callback: (data: { files: { base64: string; filename: string }[] }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, data: { files: { base64: string; filename: string }[] }) => callback(data)
    ipcRenderer.on('voice:recordings-to-upload', handler)
    return () => ipcRenderer.removeListener('voice:recordings-to-upload', handler)
  },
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
  }) => ipcRenderer.send('voice:settings-sync', config),
  sendRecordButtonPress: () => ipcRenderer.send('record-button-press'),
  sendRecordStop: () => ipcRenderer.send('record-stop'),
  sendVoiceRecordingStarted: () => ipcRenderer.send('voice:recording-started'),
  sendVoiceAudioChunk: (data: ArrayBuffer) => ipcRenderer.send('voice:audio-chunk', data),
  sendVoiceRecordingComplete: (trigger?: 'button' | 'vad', isSegment?: boolean) =>
    ipcRenderer.send('voice:recording-complete', trigger ?? 'vad', isSegment),
  sendVoiceError: (message: string) => ipcRenderer.send('voice:error', message),
  onVoiceRecordButton: (callback: () => void) => {
    const handler = () => callback()
    ipcRenderer.on('voice:record-button', handler)
    return () => ipcRenderer.removeListener('voice:record-button', handler)
  },
  onVoiceStopRecording: (callback: () => void) => {
    const handler = () => callback()
    ipcRenderer.on('voice:stop-recording', handler)
    return () => ipcRenderer.removeListener('voice:stop-recording', handler)
  },
  onVoiceEnterContentAnalysis: (callback: () => void) => {
    const handler = () => callback()
    ipcRenderer.on('voice:enter-content-analysis', handler)
    return () => ipcRenderer.removeListener('voice:enter-content-analysis', handler)
  },
  onVoiceEndingWordDetected: (callback: () => void) => {
    const handler = () => callback()
    ipcRenderer.on('voice:ending-word-detected', handler)
    return () => ipcRenderer.removeListener('voice:ending-word-detected', handler)
  },
  onVoiceVoskCheckResult: (callback: (data: { serverUrl: string; loadOk: boolean | null; loadError: string | null }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, data: { serverUrl: string; loadOk: boolean | null; loadError: string | null }) => callback(data)
    ipcRenderer.on('voice:vosk-check-result', handler)
    return () => ipcRenderer.removeListener('voice:vosk-check-result', handler)
  },
  onVoiceVoskDebug: (callback: (text: string) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, text: string) => callback(text)
    ipcRenderer.on('voice:vosk-debug', handler)
    return () => ipcRenderer.removeListener('voice:vosk-debug', handler)
  },
  onVoiceVoskAudioAcked: (callback: (data: { count: number; ready: boolean }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, data: { count: number; ready: boolean }) => callback(data)
    ipcRenderer.on('voice:vosk-audio-acked', handler)
    return () => ipcRenderer.removeListener('voice:vosk-audio-acked', handler)
  },
  sendVoiceContentAnalysisEnd: () => ipcRenderer.send('voice:content-analysis-end'),
  sendVoiceVoskAudio: (data: ArrayBuffer) => ipcRenderer.send('voice:vosk-audio', data),
  sendVoiceManualEnterContentAnalysis: () => ipcRenderer.send('voice:manual-enter-content-analysis'),
  connectVosk: () => ipcRenderer.send('voice:vosk-connect'),
  disconnectVosk: () => ipcRenderer.send('voice:vosk-disconnect'),

  // 업데이트 (electron-updater)
  getAppVersion: () => ipcRenderer.invoke('update:get-version') as Promise<string>,
  checkForUpdates: () => ipcRenderer.invoke('update:check') as Promise<{ ok: boolean; error?: string }>,
  installUpdate: () => ipcRenderer.send('update:install'),
  onUpdateStatus: (callback: (data: { status: string; message?: string; progress?: number }) => void) => {
    const handler = (_e: Electron.IpcRendererEvent, data: { status: string; message?: string; progress?: number }) => callback(data)
    ipcRenderer.on('update:status', handler)
    return () => ipcRenderer.removeListener('update:status', handler)
  }
})
