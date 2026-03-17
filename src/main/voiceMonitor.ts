import { app, BrowserWindow, ipcMain } from 'electron'
import { mkdirSync, writeFileSync, readdirSync, existsSync, unlinkSync, statSync, readFileSync } from 'fs'
import { join } from 'path'
import { setVoskDebugSender } from './voiceBridge'
import {
  initVosk,
  releaseVosk,
  processVoskAudio,
  resetVoskRecognizer,
  isVoskReady,
  getVoskStatusDetail,
  switchVoskPhrases
} from './voiceVosk'

let mainWindowRef: BrowserWindow | null = null

export function setMainWindowForVoice(win: BrowserWindow | null) {
  mainWindowRef = win
  setVoskDebugSender(win ? (t) => {
    const msg = String(t).slice(0, 80)
    console.log('[voiceBridge] → renderer:', msg)
    for (const w of BrowserWindow.getAllWindows()) {
      if (!w.isDestroyed() && w.webContents) {
        try {
          w.webContents.send('voice:vosk-debug', t)
        } catch (e) {
          console.warn('[voiceBridge] send 실패:', e)
        }
      }
    }
  } : () => {})
}

let currentConfig: VoiceMonitorConfig = {
  voiceMonitoringEnabled: false,
  inputDeviceId: '',
  wakeWords: '',
  workWords: '',
  endingWords: '',
  noiseFloorDb: -40,
  inputVolume: 100,
  voiceAmplification: 100
}

export interface VoiceMonitorConfig {
  voiceMonitoringEnabled: boolean
  inputDeviceId: string
  wakeWords: string
  workWords: string
  endingWords: string
  /** 개발 모드에서만 사용. 지정 시 해당 WebSocket URL로 VOSK 연결 */
  voskServerUrl?: string
  noiseFloorDb: number
  inputVolume: number
  voiceAmplification: number
}

const RECORDINGS_DIR = join(app.getPath('temp'), 'dubridge-recordings')
const RECORDING_MAX_AGE_MS = 5 * 60 * 1000  // 5분 지난 파일 자동 삭제

/** 5분 이상 지난 녹음/임시 파일 삭제 */
function deleteOldRecordings(): void {
  try {
    if (!existsSync(RECORDINGS_DIR)) return
    const now = Date.now()
    for (const name of readdirSync(RECORDINGS_DIR)) {
      const filePath = join(RECORDINGS_DIR, name)
      try {
        const stat = statSync(filePath)
        if (now - stat.mtimeMs > RECORDING_MAX_AGE_MS) {
          unlinkSync(filePath)
        }
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

/** 쉼표·줄바꿈으로 구분된 단어 목록 (전각 쉼표 포함) */
function parseWordList(s: string): string[] {
  return s
    .split(/[\n,\uff0c]+/)  // 쉼표, 전각쉼표(，), 줄바꿈
    .map((w) => w.trim())
    .filter(Boolean)
}

function ensureRecordingsDir(): void {
  if (!existsSync(RECORDINGS_DIR)) {
    mkdirSync(RECORDINGS_DIR, { recursive: true })
  }
  deleteOldRecordings()
}

/** MM분SS초 포맷 (현재 시각) */
function formatMinSec(d: Date): string {
  const m = d.getMinutes()
  const s = d.getSeconds()
  return `${String(m).padStart(2, '0')}분${String(s).padStart(2, '0')}초`
}

let recordSeq = 1
let voskSeq = 1

/** 루틴 시작 시 seq 초기화 */
function resetRoutineSeq(): void {
  recordSeq = 1
  voskSeq = 1
}

/** record_MM분SS초_NN.wav 경로 생성 (Whisper STT용) */
function nextRecordPath(): string {
  const now = new Date()
  const nn = String(recordSeq).padStart(2, '0')
  const name = `record_${formatMinSec(now)}_${nn}.wav`
  recordSeq = Math.min(recordSeq + 1, 99)
  ensureRecordingsDir()
  return join(RECORDINGS_DIR, name)
}

/** vosk_MM분SS초_NN.wav 경로 생성 (VOSK 종료단어 체크용) */
function nextVoskPath(): string {
  const now = new Date()
  const nn = String(voskSeq).padStart(2, '0')
  const name = `vosk_${formatMinSec(now)}_${nn}.wav`
  voskSeq = Math.min(voskSeq + 1, 99)
  ensureRecordingsDir()
  return join(RECORDINGS_DIR, name)
}

/** record_* 파이프라인: 통 녹음용 (Whisper STT) */
let pendingChunks: (ArrayBuffer | Buffer)[] = []
let isRecording = false
let recordPathsThisRoutine: string[] = []

/** vosk_* 파이프라인: VOSK 종료단어 체크용 (record와 별도) */
let voskPendingChunks: Buffer[] = []

const VOSK_SAMPLE_RATE = 16000

/** raw PCM(Int16 16kHz mono)에 WAV 헤더 추가 */
function pcmToWavBuffer(pcm: Buffer): Buffer {
  const len = pcm.length
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + len, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(VOSK_SAMPLE_RATE, 24)
  header.writeUInt32LE(VOSK_SAMPLE_RATE * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(len, 40)
  return Buffer.concat([header, pcm])
}

/** vosk 버퍼 저장 → vosk_MM분SS초_NN.wav (종료단어 구간별 분할) */
function saveVoskBuffer(): void {
  if (voskPendingChunks.length === 0) return
  try {
    const chunks = [...voskPendingChunks]
    voskPendingChunks = []
    const totalLen = chunks.reduce((a, c) => a + c.length, 0)
    if (totalLen < 1000) return
    const pcm = Buffer.alloc(totalLen)
    let offset = 0
    for (const c of chunks) {
      c.copy(pcm, offset)
      offset += c.length
    }
    const wav = pcmToWavBuffer(pcm)
    const outPath = nextVoskPath()
    writeFileSync(outPath, wav)
  } catch (err) {
    console.error('[voiceMonitor] vosk save failed:', err)
  }
}

/** record_* 파일들 → 렌더러로 전달 (암호화 업로드 + is_security) → 서버에서 OpenClova STT 분석 */
function processRoutineRecordings(): void {
  const paths = [...recordPathsThisRoutine]
  recordPathsThisRoutine = []
  if (paths.length === 0) return

  const files: { base64: string; filename: string }[] = []
  for (const p of paths) {
    try {
      const buf = readFileSync(p)
      const base64 = buf.toString('base64')
      const filename = p.split(/[/\\]/).pop() ?? 'record.wav'
      files.push({ base64, filename })
    } catch (err) {
      console.error('[voiceMonitor] record read failed:', p, err)
    }
  }
  for (const p of paths) {
    try {
      unlinkSync(p)
    } catch {
      /* ignore */
    }
  }
  if (files.length > 0 && mainWindowRef?.webContents) {
    mainWindowRef.webContents.send('voice:recordings-to-upload', { files })
  }
}

async function saveRecordingFromChunks(isRoutineEnd = false): Promise<void> {
  if (pendingChunks.length === 0) {
    if (isRoutineEnd) {
      isRecording = false
      void processRoutineRecordings()
    }
    return
  }
  const chunks = [...pendingChunks]
  pendingChunks = []

  try {
    const totalLen = chunks.reduce((a, c) => a + (c.byteLength || (c as Buffer).length), 0)
    const buf = Buffer.alloc(totalLen)
    let offset = 0
    for (const c of chunks) {
      const b = c instanceof ArrayBuffer ? Buffer.from(c) : (c as Buffer)
      b.copy(buf, offset)
      offset += b.length
    }
    const outPath = nextRecordPath()
    writeFileSync(outPath, buf)
    recordPathsThisRoutine.push(outPath)

    if (isRoutineEnd) {
      isRecording = false
      void processRoutineRecordings()
    }
  } catch (err) {
    console.error('[voiceMonitor] Save failed:', err)
    if (isRoutineEnd) void processRoutineRecordings()
  }
}

let voskInitTimeout: ReturnType<typeof setTimeout> | null = null
const VOSK_INIT_DEBOUNCE_MS = 800
let lastVoskConfigKey = ''
let voskInitInProgress = false
let lastVoskSuccessTime = 0
const VOSK_REINIT_COOLDOWN_MS = 4000

export function initVoiceMonitor(): void {
  app.on('before-quit', async () => {
    await releaseVosk()
  })

  ipcMain.on('voice:settings-sync', async (_e, config: Partial<VoiceMonitorConfig>) => {
    const wasEnabled = currentConfig.voiceMonitoringEnabled
    currentConfig = { ...currentConfig, ...config }

    if (!currentConfig.voiceMonitoringEnabled && wasEnabled) {
      if (voskInitTimeout) clearTimeout(voskInitTimeout)
      voskInitTimeout = null
      await releaseVosk()
      return
    }

    const wakeWords = parseWordList(currentConfig.wakeWords ?? '')
    const endingWords = parseWordList(currentConfig.endingWords ?? '')

    const doInit = async () => {
      voskInitTimeout = null
      if (voskInitInProgress) return
      voskInitInProgress = true
      let loadOk: boolean | null = null
      let loadError: string | null = null

      try {
        if (wakeWords.length > 0 || endingWords.length > 0) {
          console.log('[voiceMonitor] VOSK init 시작', !app.isPackaged ? '(서버·개발)' : '(내장 exe)')
          const result = await initVosk(
            { wakeWords, endingWords, serverUrl: currentConfig.voskServerUrl },
            {
              onWakeWord: () => {
                resetVoskRecognizer()
                mainWindowRef?.webContents.send('voice:enter-content-analysis')
              },
              onEndingWord: () => {
                saveVoskBuffer()
                mainWindowRef?.webContents.send('voice:ending-word-detected')
              }
            }
          )
          loadOk = result.ok
          if (!result.ok) loadError = result.error
          if (result.ok) lastVoskSuccessTime = Date.now()
          console.log('[voiceMonitor] VOSK init 완료:', result.ok ? '성공' : '실패', loadError ?? '', result.ok ? '| isVoskReady=' + isVoskReady() : '')
        }

        mainWindowRef?.webContents?.send('voice:vosk-check-result', {
          loadOk,
          loadError
        })

        if (wakeWords.length === 0 && endingWords.length === 0) {
          await releaseVosk()
        }
      } finally {
        voskInitInProgress = false
      }
    }

    if (voskInitTimeout) clearTimeout(voskInitTimeout)
    const hasVoskConfig = wakeWords.length > 0 || endingWords.length > 0
    const configKey = hasVoskConfig ? `builtin|${wakeWords.join(',')}|${endingWords.join(',')}` : ''
    const configUnchanged = configKey === lastVoskConfigKey

    if (hasVoskConfig && currentConfig.voiceMonitoringEnabled) {
      const now = Date.now()
      const recentlySucceeded = now - lastVoskSuccessTime < VOSK_REINIT_COOLDOWN_MS
      if (configUnchanged && isVoskReady()) {
        lastVoskConfigKey = configKey
        if (!recentlySucceeded) {
          mainWindowRef?.webContents?.send('voice:vosk-check-result', { loadOk: true, loadError: null })
        }
      } else if (!recentlySucceeded || !isVoskReady()) {
        lastVoskConfigKey = configKey
        void doInit()
      }
    } else if (!hasVoskConfig) {
      lastVoskConfigKey = ''
      void doInit()
    } else {
      voskInitTimeout = setTimeout(() => void doInit(), VOSK_INIT_DEBOUNCE_MS)
    }
  })

  ipcMain.on('voice:recording-started', () => {
    resetRoutineSeq()
    isRecording = true
    const ending = parseWordList(currentConfig.endingWords ?? '')
    if (ending.length > 0) switchVoskPhrases('ending-only')
    mainWindowRef?.webContents.send('voice:recording-state', true)
  })

  ipcMain.on('record-button-press', () => {
    mainWindowRef?.webContents?.send('voice:record-button')
  })

  ipcMain.on('record-stop', () => {
    mainWindowRef?.webContents?.send('voice:stop-recording')
  })

  ipcMain.on('voice:audio-chunk', (_e, data: ArrayBuffer | string) => {
    if (typeof data === 'string') {
      pendingChunks.push(Buffer.from(data, 'base64'))
    } else {
      pendingChunks.push(data)
    }
  })

  /** 루틴 종료 시 마지막 chunk가 먼저 도착하도록 대기 (ms) */
  const ROUTINE_END_CHUNK_DELAY_MS = 80
  ipcMain.on('voice:recording-complete', (_e, _trigger?: 'button' | 'vad', isSegment?: boolean) => {
    const isRoutineEnd = !isSegment
    if (isRoutineEnd) {
      mainWindowRef?.webContents.send('voice:recording-state', false)
      // 렌더러가 chunk 직후 complete를 보내므로, 인도 중인 audio-chunk가 먼저 처리되도록 짧게 지연
      setTimeout(() => void saveRecordingFromChunks(true), ROUTINE_END_CHUNK_DELAY_MS)
    } else {
      void saveRecordingFromChunks(false)
    }
  })

  ipcMain.on('voice:error', (_e, message: string) => {
    console.error('[voiceMonitor]', message)
  })

  ipcMain.on('voice:manual-enter-content-analysis', () => {
    resetRoutineSeq()
    if (parseWordList(currentConfig.endingWords ?? '').length > 0) switchVoskPhrases('ending-only')
    mainWindowRef?.webContents.send('voice:enter-content-analysis')
  })

  ipcMain.on('voice:content-analysis-end', () => {
    voskPendingChunks = []
    if (parseWordList(currentConfig.wakeWords ?? '').length > 0) switchVoskPhrases('wake-only')
    try {
      if (existsSync(RECORDINGS_DIR)) {
        for (const name of readdirSync(RECORDINGS_DIR)) {
          if (name.startsWith('vosk_') && name.endsWith('.wav')) {
            unlinkSync(join(RECORDINGS_DIR, name))
          }
        }
      }
    } catch { /* ignore */ }
  })

  ipcMain.on('voice:vosk-connect', async () => {
    const wakeWords = parseWordList(currentConfig.wakeWords ?? '')
    const endingWords = parseWordList(currentConfig.endingWords ?? '')
    if (wakeWords.length === 0 && endingWords.length === 0) return
    if (voskInitInProgress) return
    voskInitInProgress = true
    let loadOk: boolean | null = null
    let loadError: string | null = null
    try {
      const result = await initVosk(
        { wakeWords, endingWords, serverUrl: currentConfig.voskServerUrl },
        {
          onWakeWord: () => {
            resetVoskRecognizer()
            mainWindowRef?.webContents.send('voice:enter-content-analysis')
          },
          onEndingWord: () => mainWindowRef?.webContents.send('voice:ending-word-detected')
        }
      )
      loadOk = result.ok
      loadError = result.ok ? null : result.error
    } finally {
      voskInitInProgress = false
      mainWindowRef?.webContents.send('voice:vosk-check-result', { loadOk, loadError })
    }
  })

  ipcMain.on('voice:vosk-disconnect', async () => {
    await releaseVosk()
    mainWindowRef?.webContents.send('voice:vosk-check-result', {
      loadOk: false,
      loadError: null
    })
  })

  let voskAudioCount = 0
  let voskNotReadyLogged = false
  let voskIpcReceived = 0
  ipcMain.on('voice:vosk-audio', (_e, data: ArrayBuffer) => {
    voskIpcReceived++
    const ready = isVoskReady()
    if (voskIpcReceived <= 10) {
      mainWindowRef?.webContents.send('voice:vosk-audio-acked', { count: voskIpcReceived, ready })
    }
    if (!ready) {
      if (!voskNotReadyLogged) {
        voskNotReadyLogged = true
        console.warn('[voiceMonitor] VOSK 미준비:', getVoskStatusDetail(), '- 오디오 무시됨')
      }
      return
    }
    voskNotReadyLogged = false
    const buf = Buffer.from(data)
    if (buf.length < 2) return
    if (isRecording) voskPendingChunks.push(buf)
    voskAudioCount++
    if (voskAudioCount <= 5 || voskAudioCount % 30 === 0) {
      console.log('[voiceMonitor] VOSK 오디오 수신:', voskAudioCount, '청크')
    }
    processVoskAudio(buf)
  })
}

export function getRecordingsDir(): string {
  return RECORDINGS_DIR
}
