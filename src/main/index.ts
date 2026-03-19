import './whisperEnv'
import { app, BrowserWindow, dialog, ipcMain, globalShortcut, shell } from 'electron'
import { autoUpdater } from 'electron-updater'

// 숨겨진 capture 창에서 AudioContext가 정상 동작하도록 autoplay 정책 완화
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, rmSync, writeFileSync } from 'fs'
import { dirname, join, resolve } from 'path'
import {
  setMainWindowRef,
  setupDisplayMediaHandler,
  runPartialCapture,
  runWindowCapture,
} from './capture'
import { initVoiceMonitor, setMainWindowForVoice } from './voiceMonitor'

let mainWindow: BrowserWindow | null = null

function sendUpdateStatus(data: { status: string; message?: string; progress?: number }) {
  try {
    mainWindow?.webContents?.send('update:status', data)
  } catch {
    // ignore
  }
}

/** 단축키 문자열을 Electron accelerator로 변환 */
function toAccelerator(s: string): string {
  return s.replace(/\bControl\b/gi, 'Ctrl')
}

let registeredPartial = ''
let registeredWindow = ''

function registerCaptureHotkeys(partial: string, winAcc: string) {
  if (registeredPartial) globalShortcut.unregister(registeredPartial)
  if (registeredWindow) globalShortcut.unregister(registeredWindow)
  registeredPartial = ''
  registeredWindow = ''
  const partialAcc = toAccelerator(partial || 'Ctrl+PrintScreen')
  const windowAcc = toAccelerator(winAcc || 'Shift+PrintScreen')
  if (globalShortcut.register(partialAcc, () => runPartialCapture())) registeredPartial = partialAcc
  if (globalShortcut.register(windowAcc, () => runWindowCapture())) registeredWindow = windowAcc
}

function createWindow(): void {
  const iconPath = join(app.getAppPath(), 'resources', 'dubridge_icon.png')
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    frame: false,
    titleBarStyle: 'hidden',
    icon: iconPath,
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  ipcMain.on('window:minimize', () => mainWindow?.minimize())
  ipcMain.on('window:maximize', () => mainWindow && (mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize()))
  ipcMain.on('window:close', () => mainWindow?.close())
  ipcMain.on('window:focus', () => {
    mainWindow?.show()
    mainWindow?.focus()
  })

  // 업데이트 IPC
  ipcMain.handle('update:get-version', () => app.getVersion())
  ipcMain.handle('update:check', async () => {
    const isDev =
      process.env.NODE_ENV === 'development' ||
      process.env.NODE_ENV_ELECTRON_VITE === 'development'
    if (isDev) {
      sendUpdateStatus({ status: 'dev-mode', message: '개발 모드에서는 업데이트 확인을 지원하지 않습니다.' })
      return { ok: false, error: '개발 모드에서는 업데이트 확인을 지원하지 않습니다.' }
    }
    try {
      sendUpdateStatus({ status: 'checking' })
      await autoUpdater.checkForUpdates()
      return { ok: true }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      const lower = msg.toLowerCase()
      if (
        lower.includes('no update available') ||
        lower.includes('no valid update') ||
        lower.includes('already up to date') ||
        lower.includes('up to date')
      ) {
        sendUpdateStatus({ status: 'not-available' })
        return { ok: true }
      }
      sendUpdateStatus({ status: 'error', message: msg })
      return { ok: false, error: msg }
    }
  })
  ipcMain.on('update:install', () => {
    try {
      autoUpdater.quitAndInstall()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      sendUpdateStatus({ status: 'error', message: msg })
    }
  })

  ipcMain.handle('set-launch-at-login', (_e, openAtLogin: boolean) => {
    app.setLoginItemSettings({ openAtLogin })
    return undefined
  })

  const SETTINGS_PATH = join(app.getPath('userData'), 'settings.dat')
  const SETTINGS_JSON_LEGACY = join(app.getPath('userData'), 'settings.json')
  ipcMain.handle('get-settings', () => {
    try {
      let path = SETTINGS_PATH
      if (!existsSync(path) && existsSync(SETTINGS_JSON_LEGACY)) {
        path = SETTINGS_JSON_LEGACY
      }
      if (existsSync(path)) {
        const raw = readFileSync(path, 'utf-8')
        return raw ? JSON.parse(raw) : null
      }
    } catch { /* ignore */ }
    return null
  })
  ipcMain.handle('save-settings', (_e, settings: Record<string, unknown>) => {
    try {
      const dir = dirname(SETTINGS_PATH)
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
      writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), 'utf-8')
    } catch (err) {
      console.error('[main] save-settings failed:', err)
    }
  })

  ipcMain.handle('get-default-sounds', () => {
    const soundsDir = app.isPackaged
      ? join(__dirname, '../renderer/sounds')
      : join(process.cwd(), 'public/sounds')
    if (!existsSync(soundsDir)) return []
    const files = readdirSync(soundsDir).filter((f) => f.toLowerCase().endsWith('.wav'))
    return files.map((f) => {
      const base = f.replace(/\.wav$/i, '')
      return { id: base, name: base, path: `sounds/${f}` }
    })
  })

  function resolveExistingDir(pathOrEmpty: string | undefined): string | undefined {
    if (!pathOrEmpty || typeof pathOrEmpty !== 'string') return undefined
    const p = resolve(pathOrEmpty)
    let cur = p
    while (cur && cur !== dirname(cur)) {
      if (existsSync(cur)) {
        try {
          if (statSync(cur).isDirectory()) return cur
        } catch { /* ignore */ }
      }
      cur = dirname(cur)
    }
    return undefined
  }

  ipcMain.handle('select-screenshot-folder', async (_e, defaultPath?: string) => {
    const win = BrowserWindow.getFocusedWindow() ?? mainWindow
    const opts: Electron.OpenDialogOptions = {
      properties: ['openDirectory'],
      title: '스크린샷 저장 폴더 선택'
    }
    const existingDir = resolveExistingDir(defaultPath) ?? resolveExistingDir(join(app.getPath('temp'), 'dubridge-screenshots'))
    if (existingDir) opts.defaultPath = existingDir
    const { canceled, filePaths } = await dialog.showOpenDialog(win!, opts)
    return canceled ? null : filePaths[0] ?? null
  })

  ipcMain.handle('open-screenshot-folder', async (_e, folderPath: string) => {
    if (!folderPath || typeof folderPath !== 'string') return { ok: false, error: 'Invalid path' }
    const p = resolve(folderPath)
    try {
      if (!existsSync(p)) mkdirSync(p, { recursive: true })
      const err = await shell.openPath(p)
      if (err === '') return { ok: true }
      const fileUrl = 'file:///' + p.replace(/\\/g, '/')
      try {
        await shell.openExternal(fileUrl)
        return { ok: true }
      } catch {
        return { ok: false, error: err }
      }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('get-default-screenshot-folder', () => {
    return join(app.getPath('temp'), 'dubridge-screenshots')
  })

  ipcMain.handle('clear-screenshot-cache', async (_e, folderPath: string) => {
    if (!folderPath || typeof folderPath !== 'string') return { ok: false, error: 'Invalid path' }
    try {
      if (!existsSync(folderPath)) return { ok: true, deleted: 0 }
      const entries = readdirSync(folderPath)
      let deleted = 0
      for (const name of entries) {
        const fullPath = join(folderPath, name)
        try {
          const stat = statSync(fullPath)
          if (stat.isFile()) {
            unlinkSync(fullPath)
            deleted++
          } else if (stat.isDirectory()) {
            rmSync(fullPath, { recursive: true })
            deleted++
          }
        } catch {
          // skip
        }
      }
      return { ok: true, deleted }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })

  ipcMain.handle('fetch-holidays', async (_e, year: string, year2?: string) => {
    const res = await fetch('https://scheduler-getholidaydate-lkny2xhv4a-du.a.run.app', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year, year2 })
    })
    const data = await res.json()
    return { success: res.ok, message: res.ok ? 'Success' : 'Failed', data: data?.data ?? [] }
  })

  setMainWindowRef(mainWindow)
  setMainWindowForVoice(mainWindow)
  mainWindow.on('closed', () => {
    setMainWindowRef(null)
    setMainWindowForVoice(null)
    mainWindow = null
  })

  ipcMain.handle('register-capture-hotkeys', (_e, payload: { capturePartialHotkey: string; captureWindowHotkey: string }) => {
    registerCaptureHotkeys(payload.capturePartialHotkey ?? '', payload.captureWindowHotkey ?? '')
  })

  const isDev =
    process.env.NODE_ENV === 'development' ||
    process.env.NODE_ENV_ELECTRON_VITE === 'development'
  if (isDev) {
    const url = process.env.ELECTRON_RENDERER_URL || 'http://localhost:5173'
    mainWindow.loadURL(url)
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // electron-updater 이벤트 → renderer로 전달
  autoUpdater.autoDownload = true
  autoUpdater.on('checking-for-update', () => sendUpdateStatus({ status: 'checking' }))
  autoUpdater.on('update-available', (info) =>
    sendUpdateStatus({ status: 'available', message: info?.version ? `v${info.version}` : undefined })
  )
  autoUpdater.on('update-not-available', () => sendUpdateStatus({ status: 'not-available' }))
  autoUpdater.on('download-progress', (p) => {
    const pct = typeof p?.percent === 'number' ? Math.max(0, Math.min(100, p.percent)) : undefined
    sendUpdateStatus({ status: 'downloading', progress: pct })
  })
  autoUpdater.on('update-downloaded', (info) =>
    sendUpdateStatus({ status: 'downloaded', message: info?.version ? `v${info.version}` : undefined })
  )
  autoUpdater.on('error', (err) => {
    const msg = err?.message ?? String(err)
    const lower = msg.toLowerCase()
    // "최신 버전" 의미의 오류는 not-available로 처리
    if (
      lower.includes('no update available') ||
      lower.includes('no valid update') ||
      lower.includes('already up to date') ||
      lower.includes('up to date')
    ) {
      sendUpdateStatus({ status: 'not-available' })
    } else {
      sendUpdateStatus({ status: 'error', message: msg })
    }
  })
}

app.whenReady().then(() => {
  initVoiceMonitor()
  setupDisplayMediaHandler()
  registerCaptureHotkeys('Ctrl+PrintScreen', 'Shift+PrintScreen')
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  globalShortcut.unregisterAll()
  if (process.platform !== 'darwin') app.quit()
})
