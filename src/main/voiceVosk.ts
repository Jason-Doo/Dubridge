/**
 * VOSK STT - WebSocket 서버 연동 (ffi 없음)
 * - vosk-server (Python)에 WebSocket으로 연결해 호칭·종료 단어 인식
 * - processVoskAudio: 스트리밍 오디오 전송
 * - transcribeWavWithVosk: WAV 파일 스트리밍 전송 후 결과 수신
 * - serverUrl "builtin": 번들된 vosk_server.exe 자동 실행
 */
import { app, BrowserWindow } from 'electron'
import { createReadStream } from 'fs'
import WebSocket from 'ws'
import { sendVoskDebugToRenderer } from './voiceBridge'
import { startBundledVosk, stopBundledVosk } from './voiceVoskSpawn'

const VOSK_SAMPLE_RATE = 16000
const BUILTIN_URL = 'ws://127.0.0.1:2700'

export type VoskConfig = {
  wakeWords: string[]
  endingWords: string[]
  /** 개발 모드에서만 사용. 지정 시 해당 WebSocket URL로 연결(내장 exe 미사용) */
  serverUrl?: string
}

export type VoskCallbacks = {
  onWakeWord: () => void
  onEndingWord: () => void
}

export type VoskPhraseMode = 'wake-only' | 'ending-only'

let ws: WebSocket | null = null
let config: VoskConfig | null = null
let callbacks: VoskCallbacks | null = null
let currentPhraseMode: VoskPhraseMode = 'wake-only'

const ENDING_WORD_DEBOUNCE_MS = 5000  // 종료단어 연속 트리거 방지
let lastEndingWordTime = 0

type VoskWord = {
  word: string
  conf?: number
  start?: number
  end?: number
}

/** 호칭/종료 트리거 오탐 방지용 최소 confidence (0~1) */
const MIN_WAKE_WORD_CONF = 0.65

/** 정규화된 텍스트가 너무 짧으면 단일 음절/노이즈 오인 가능 → 무시 */
const MIN_MATCH_LENGTH = 2

/** 정규화: 공백·문장부호 제거, NFC */
function normalizeForMatch(s: string): string {
  return s.replace(/\s+/g, '').replace(/[.,!?。、！？]/g, '').normalize('NFC')
}

/** 호출/종료 모두: 정확히 일치만 (포함 매칭 시 '다','해' 등 흔한 음절 오인 방지) */
function textExactMatchesAny(text: string, words: string[]): boolean {
  const t = normalizeForMatch(text)
  if (t.length < MIN_MATCH_LENGTH) return false
  return words.some((w) => t === normalizeForMatch(w))
}

/** 현재 모드에서 대상 단어에 해당하는지 (피드백은 매칭 시에만) */
function matchesCurrentPhrase(text: string): boolean {
  if (!config || !text.trim()) return false
  if (currentPhraseMode === 'wake-only' && config.wakeWords.length > 0) {
    return textExactMatchesAny(text, config.wakeWords)
  }
  if (currentPhraseMode === 'ending-only' && config.endingWords.length > 0) {
    return textExactMatchesAny(text, config.endingWords)
  }
  return false
}

function getMaxConf(words: VoskWord[] | undefined): number | null {
  if (!words || words.length === 0) return null
  let hasAny = false
  let max = -Infinity
  for (const w of words) {
    if (typeof w?.conf === 'number' && !Number.isNaN(w.conf)) {
      hasAny = true
      max = Math.max(max, w.conf)
    }
  }
  return hasAny ? max : null
}

function handleVoskMessage(text: string, isFinal: boolean, wordResult?: VoskWord[]): void {
  if (!config || !callbacks || !text) return
  const normalized = normalizeForMatch(text)
  if (normalized.length < MIN_MATCH_LENGTH) return

  /** 호출단어: final 결과만 + 정확 일치 (partial 포함 매칭 시 비슷한 소리 오탐 방지) */
  if (currentPhraseMode === 'wake-only' && config.wakeWords.length > 0 && isFinal && textExactMatchesAny(text, config.wakeWords)) {
    const maxConf = getMaxConf(wordResult)
    // conf 정보가 있는 경우만 오탐을 줄이기 위해 필터링
    if (maxConf !== null && maxConf < MIN_WAKE_WORD_CONF) {
      console.log('[voiceVosk] 호칭 후보 무시 (conf 낮음):', text.trim(), 'maxConf=', maxConf.toFixed(2))
      return
    }
    console.log('[voiceVosk] 호칭 인식 (final):', text.trim())
    callbacks.onWakeWord()
    return
  }
  /** 종료단어: final + 정확일치 + 디바운스 */
  if (currentPhraseMode === 'ending-only' && config.endingWords.length > 0 && isFinal && textExactMatchesAny(text, config.endingWords)) {
    const maxConf = getMaxConf(wordResult)
    if (maxConf !== null && maxConf < MIN_WAKE_WORD_CONF) {
      console.log('[voiceVosk] 종료 후보 무시 (conf 낮음):', text.trim(), 'maxConf=', maxConf.toFixed(2))
      return
    }
    const now = Date.now()
    if (now - lastEndingWordTime < ENDING_WORD_DEBOUNCE_MS) return
    lastEndingWordTime = now
    console.log('[voiceVosk] 종료단어 인식 (final):', text.trim())
    callbacks.onEndingWord()
  }
}

/**
 * VOSK WebSocket 서버에 연결
 */
let lastConnectTime = 0
const RECONNECT_COOLDOWN_MS = 2000
let closingIntentionally = false

export async function initVosk(
  cfg: VoskConfig,
  cb: VoskCallbacks
): Promise<{ ok: true } | { ok: false; error: string }> {
  const now = Date.now()
  if (now - lastConnectTime < RECONNECT_COOLDOWN_MS && isVoskReady()) {
    return { ok: true }
  }
  closingIntentionally = true
  await releaseVosk()
  closingIntentionally = false

  const isDev = !app.isPackaged
  const explicitUrl = cfg.serverUrl?.trim() && cfg.serverUrl.trim().toLowerCase() !== 'builtin' ? cfg.serverUrl.trim() : ''
  const defaultUrlPattern = /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/i
  const useDefaultDevUrl = isDev && (!explicitUrl || defaultUrlPattern.test(explicitUrl.replace(/^http/, 'ws')))
  const useExternalServer = isDev || !!explicitUrl
  let url: string
  if (isDev) {
    // 개발 모드: 내장 exe 미사용(구버전 1011 이슈 방지). 설정 URL 또는 ws://127.0.0.1:2700
    url = explicitUrl
      ? explicitUrl.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:')
      : BUILTIN_URL
    if (!url.startsWith('ws')) url = `ws://${url}`
  } else {
    const spawnResult = await startBundledVosk()
    if (!spawnResult.ok) return spawnResult
    url = BUILTIN_URL
  }

  const wake = (cfg.wakeWords ?? []).filter(Boolean)
  const ending = (cfg.endingWords ?? []).filter(Boolean)
  if (wake.length === 0 && ending.length === 0) {
    return { ok: false, error: '호칭 또는 종료 단어가 하나 이상 필요합니다.' }
  }

  return new Promise<{ ok: true } | { ok: false; error: string }>((resolve) => {
    let resolved = false
    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true
        let err = 'VOSK 서버 연결 시간 초과 (5초)'
        if (isDev) err += useDefaultDevUrl ? '. 터미널에서 npm run vosk:server 실행 확인' : `. 설정 URL 확인 (연결 시도: ${url})`
        else err += ` (연결 시도: ${url})`
        resolve({ ok: false, error: err })
      }
    }, 5000)
    try {
      const socket = new WebSocket(url)
      socket.binaryType = 'arraybuffer'

      socket.on('open', () => {
        clearTimeout(timeout)
        if (resolved) return
        resolved = true
        closingIntentionally = false
        currentPhraseMode = wake.length > 0 ? 'wake-only' : 'ending-only'
        const phrases = wake.length > 0 ? wake : ending
        socket.send(JSON.stringify({ config: { sample_rate: VOSK_SAMPLE_RATE, phrases } }))
        ws = socket
        config = { wakeWords: wake, endingWords: ending }
        callbacks = cb
        lastConnectTime = Date.now()
        console.log('[voiceVosk] 연결됨, 호칭:', wake.join('|'))
        sendVoskDebugToRenderer('(VOSK 연결 테스트 - 이 메시지가 보이면 IPC 정상)')
        resolve({ ok: true })
      })

      let msgCount = 0
      socket.on('message', (data: WebSocket.Data) => {
        let str: string
        if (typeof data === 'string') {
          str = data
        } else {
          str = (data as Buffer).toString('utf8')
        }
        msgCount++
        try {
            const obj = JSON.parse(str) as { partial?: string; text?: string; result?: VoskWord[]; debug?: string; chunks?: number }
            if (obj.debug === 'audio_ok') {
              sendVoskDebugToRenderer(obj.chunks === 0 ? '(VOSK 연결됨)' : `(오디오 수신 중 ${obj.chunks}청크)`)
              return
            }
            const text = (obj.text ?? obj.partial ?? (obj.result && obj.result.map((r) => r.word).join(' ')) ?? '').trim()
            const isFinal = 'text' in obj && obj.text !== undefined
            if (text) {
              if (matchesCurrentPhrase(text)) {
                console.log('[voiceVosk]', isFinal ? '인식됨' : '실시간', ':', text)
                sendVoskDebugToRenderer(isFinal ? `[인식] ${text}` : `[실시간] ${text}`)
              }
              handleVoskMessage(text, isFinal, obj.result)
            }
          } catch (e) {
            if (msgCount <= 3) console.log('[voiceVosk] parse 오류:', e)
          }
      })

      socket.on('error', (err) => {
        clearTimeout(timeout)
        if (resolved) return
        resolved = true
        let msg = err?.message?.trim() || '서버에 연결할 수 없습니다.'
        if (isDev) {
          msg += useDefaultDevUrl ? ' 터미널에서 npm run vosk:server 를 실행하세요.' : ` 설정의 VOSK 서버 URL을 확인하세요. (연결 시도: ${url})`
        } else {
          msg += ` (연결 시도: ${url})`
        }
        resolve({ ok: false, error: msg })
      })

      socket.on('close', (code?: number, reason?: Buffer) => {
        const reasonStr = reason?.toString?.() || ''
        if (ws === socket) {
          ws = null
          config = null
          callbacks = null
          if (!closingIntentionally) {
            console.warn('[voiceVosk] 연결 끊김 code=', code, 'reason=', reasonStr)
            try {
              BrowserWindow.getAllWindows()[0]?.webContents?.send?.('voice:vosk-check-result', {
                loadOk: false,
                loadError: `VOSK 연결 끊김 (code=${code ?? '?'})`
              })
            } catch { /* ignore */ }
          }
        }
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      resolve({ ok: false, error: `WebSocket 오류: ${msg}` })
    }
  })
}

export async function releaseVosk(): Promise<void> {
  closingIntentionally = true
  if (ws) {
    try {
      ws.close()
    } catch {
      /* ignore */
    }
    ws = null
  }
  config = null
  callbacks = null
  stopBundledVosk()
  /* closingIntentionally stays true - reset in 'open' when new connection succeeds */
}

/**
 * 16kHz mono PCM (Int16) 청크 전송
 */
export function processVoskAudio(data: Buffer): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(data)
  }
}

/** 호출단어 인식 후 인식기 상태 초기화 (다음 구간 인식용) */
export function resetVoskRecognizer(): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ reset: 1 }))
  }
}

/** VOSK phrases 전환 (호출단어만 / 종료단어만) */
export function switchVoskPhrases(mode: VoskPhraseMode): void {
  if (!ws || ws.readyState !== WebSocket.OPEN || !config) return
  const phrases = mode === 'wake-only' ? config.wakeWords : config.endingWords
  if (phrases.length === 0) return
  currentPhraseMode = mode
  ws.send(JSON.stringify({ config: { sample_rate: VOSK_SAMPLE_RATE, phrases } }))
  ws.send(JSON.stringify({ reset: 1 }))
  console.log('[voiceVosk] 모드 전환:', mode, 'phrases:', phrases.join('|'))
}


export function isVoskReady(): boolean {
  return ws !== null && ws.readyState === WebSocket.OPEN && config !== null && callbacks !== null
}

export function getVoskStatusDetail(): string {
  if (!ws) return 'WebSocket 연결 안됨'
  if (ws.readyState !== WebSocket.OPEN) return `연결상태=${ws.readyState} (1=OPEN)`
  if (!config || !callbacks) return 'config/callbacks 없음'
  return '준비됨'
}

/** WAV 파일 → 텍스트 (WebSocket 서버로 스트리밍) */
export async function transcribeWavWithVosk(serverUrl: string, filePath: string): Promise<string> {
  const url = serverUrl?.trim()
  if (!url) return ''

  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url)
    socket.binaryType = 'arraybuffer'

    let finalText = ''

    socket.on('open', () => {
      socket.send(JSON.stringify({ config: { sample_rate: VOSK_SAMPLE_RATE } }))
      const stream = createReadStream(filePath, { highWaterMark: 8192 })
      let skipped = false
      stream.on('data', (chunk: Buffer) => {
        let offset = 0
        if (!skipped) {
          offset = Math.min(44, chunk.length)
          skipped = true
        }
        if (chunk.length > offset) socket.send(chunk.subarray(offset))
      })
      stream.on('end', () => {
        socket.send(JSON.stringify({ eof: 1 }))
      })
      stream.on('error', (err) => {
        socket.close()
        reject(err)
      })
    })

    socket.on('message', (data: WebSocket.Data) => {
      if (typeof data === 'string') {
        try {
          const obj = JSON.parse(data) as { text?: string; result?: { word: string }[] }
          const t = obj.text ?? (obj.result && obj.result.map((r) => r.word).join(' '))
          if (t) finalText = t
        } catch {
          /* ignore */
        }
      }
    })

    socket.on('close', () => {
      resolve(finalText.trim())
    })

    socket.on('error', (err) => {
      socket.close()
      reject(err)
    })
  })
}

export { VOSK_SAMPLE_RATE }
