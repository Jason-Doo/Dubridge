import { useEffect, useRef } from 'react'
import { useSettingsContext } from '../contexts/SettingsContext'
import { float32ToWav16k, float32ToInt16Pcm16k } from '../lib/audioStreamUtils'

/** VOSK: 16kHz 16-bit PCM. 배치 크기 (약 0.25초) */
const VOSK_CHUNK_SAMPLES = 4096
const VOSK_SAMPLE_RATE = 16000

const VAD_CONTENT_END_SILENCE_MS = 3000  // 녹음 종료 (3초 무음)
const ROLLING_BUFFER_SEC = 3
/** VOSK: 소리 끊김 후에도 이 시간(ms)까지는 계속 전송 (인식 안정화) */
const VOSK_SILENCE_GRACE_MS = 2000

type VoiceMode = 'wake-check' | 'content-analysis'

function rmsToDb(rms: number): number {
  if (rms <= 0) return -60
  const ratio = Math.min(rms / 128, 1)
  return 20 * Math.log10(ratio)
}

export function VoiceCaptureBridge() {
  const { settings, voskReady = false } = useSettingsContext()
  const voskReadyRef = useRef(voskReady)
  voskReadyRef.current = voskReady
  const streamRef = useRef<MediaStream | null>(null)
  const processedStreamRef = useRef<MediaStream | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null)
  const vadSilenceStartRef = useRef(0)
  const modeRef = useRef<VoiceMode>('wake-check')
  const isSavingRef = useRef(false)
  const saveBufferRef = useRef<Float32Array[]>([])
  const rollingBufferRef = useRef<Float32Array>(new Float32Array(0))
  const rollingWritePosRef = useRef(0)
  const sampleRateRef = useRef(44100)
  const exitingContentAnalysisRef = useRef(false)
  const voskFloatBufferRef = useRef<number[]>([])
  /** 호출체크: db >= noiseFloor 또는 grace 기간 내에만 VOSK 전송 */
  const voskSendActiveRef = useRef(false)
  const lastVoskSoundTimeRef = useRef(0)
  const prevVoskActiveRef = useRef(false)
  const voskSendCountRef = useRef(0)

  const enabled = settings.voiceMonitoringEnabled
  const deviceId = settings.inputDeviceId
  const noiseFloor = settings.noiseFloorDb ?? -40
  const inputVolume = (settings.inputVolume ?? 100) / 100
  const voiceAmp = (settings.voiceAmplification ?? 100) / 100
  const useVosk = Boolean(
    settings.voiceMonitoringEnabled &&
    ((settings.wakeWords ?? '').trim() || (settings.endingWords ?? '').trim())
  )

  useEffect(() => {
    if (!enabled) return

    let cancelled = false
    let tickTimerId: ReturnType<typeof setInterval> | null = null

    const resetVadState = () => {
      vadSilenceStartRef.current = 0
    }

    const flushSaveBuffer = (sendComplete = false) => {
      const chunks = saveBufferRef.current
      if (chunks.length === 0) {
        if (sendComplete) {
          exitingContentAnalysisRef.current = false
          window.electronAPI?.sendVoiceRecordingComplete?.('vad', false)
          window.electronAPI?.sendVoiceContentAnalysisEnd?.()
        }
        return
      }
      const totalLen = chunks.reduce((a, c) => a + c.length, 0)
      const merged = new Float32Array(totalLen)
      let offset = 0
      for (const c of chunks) {
        merged.set(c, offset)
        offset += c.length
      }
      saveBufferRef.current = []
      try {
        const wav = float32ToWav16k(merged, sampleRateRef.current)
        window.electronAPI?.sendVoiceAudioChunk?.(wav.buffer as ArrayBuffer)
        if (sendComplete) {
          // 루틴 종료: chunk가 메인에서 먼저 처리되도록 complete는 다음 틱에 전송
          setTimeout(() => {
            window.electronAPI?.sendVoiceRecordingComplete?.('vad', false)
            exitingContentAnalysisRef.current = false
            window.electronAPI?.sendVoiceContentAnalysisEnd?.()
          }, 0)
        } else {
          window.electronAPI?.sendVoiceRecordingComplete?.('vad', true)
        }
      } catch (err) {
        window.electronAPI?.sendVoiceError?.('WAV conversion failed: ' + (err instanceof Error ? err.message : String(err)))
      }
    }

    const appendToRollingBuffer = (samples: Float32Array) => {
      const buf = rollingBufferRef.current
      const len = buf.length
      if (len === 0) return
      let writePos = rollingWritePosRef.current
      for (let i = 0; i < samples.length; i++) {
        buf[writePos % len] = samples[i]
        writePos++
      }
      rollingWritePosRef.current = writePos
    }

    const getRollingSamples = (numSamples: number): Float32Array => {
      const buf = rollingBufferRef.current
      const len = buf.length
      const w = rollingWritePosRef.current
      if (len === 0 || numSamples <= 0) return new Float32Array(0)
      const take = Math.min(numSamples, len, w)
      const out = new Float32Array(take)
      for (let i = 0; i < take; i++) {
        out[i] = buf[(w - take + i + len) % len]
      }
      return out
    }

    let unsubRecord: (() => void) | undefined
    let unsubStop: (() => void) | undefined
    let unsubEnterContent: (() => void) | undefined
    let unsubEndingWord: (() => void) | undefined

    const run = async () => {
      try {
        const constraints: MediaStreamConstraints = {
          audio: deviceId ? { deviceId: { exact: deviceId } } : true,
          video: false
        }
        const stream = await navigator.mediaDevices.getUserMedia(constraints)
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream

        const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
        if (ctx.state === 'suspended') await ctx.resume()
        if (cancelled) {
          ctx.close()
          return
        }
        audioContextRef.current = ctx
        sampleRateRef.current = ctx.sampleRate

        const source = ctx.createMediaStreamSource(stream)
        const gainInput = ctx.createGain()
        const gainAmp = ctx.createGain()
        gainInput.gain.value = inputVolume
        gainAmp.gain.value = voiceAmp

        const dest = ctx.createMediaStreamDestination()
        source.connect(gainInput)
        gainInput.connect(gainAmp)
        gainAmp.connect(dest)
        processedStreamRef.current = dest.stream

        const analyser = ctx.createAnalyser()
        analyser.fftSize = 2048
        analyser.smoothingTimeConstant = 0.3
        gainAmp.connect(analyser)
        analyserRef.current = analyser

        const muteOutput = ctx.createGain()
        muteOutput.gain.value = 0

        const rollSize = Math.floor(sampleRateRef.current * ROLLING_BUFFER_SEC)
        rollingBufferRef.current = new Float32Array(rollSize)
        rollingWritePosRef.current = 0

        const scriptNode = ctx.createScriptProcessor(4096, 1, 1)
        scriptNode.onaudioprocess = (e) => {
          if (cancelled) return
          const input = e.inputBuffer.getChannelData(0)
          appendToRollingBuffer(input)
          if (isSavingRef.current) {
            saveBufferRef.current.push(new Float32Array(input))
          }
          if (useVosk && voskReadyRef.current && voskSendActiveRef.current && input.length > 0) {
            const buf = voskFloatBufferRef.current
            for (let i = 0; i < input.length; i++) buf.push(input[i])
            const sr = sampleRateRef.current
            const floatsNeeded = Math.ceil(VOSK_CHUNK_SAMPLES * (sr / VOSK_SAMPLE_RATE))
            while (buf.length >= floatsNeeded) {
              const chunk = new Float32Array(buf.splice(0, floatsNeeded))
              const pcm = float32ToInt16Pcm16k(chunk, sr)
              if (pcm.length >= VOSK_CHUNK_SAMPLES) {
                const frame = pcm.subarray(0, VOSK_CHUNK_SAMPLES)
                const toSend = frame.byteOffset === 0 && frame.byteLength === frame.buffer.byteLength
                  ? frame.buffer
                  : frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength)
                try {
                  window.electronAPI?.sendVoiceVoskAudio?.(toSend)
                  voskSendCountRef.current++
                  if (voskSendCountRef.current <= 5 || voskSendCountRef.current % 20 === 0) {
                    console.log('[VOSK] 오디오 전송:', voskSendCountRef.current)
                  }
                } catch { /* ignore */ }
              }
            }
          }
        }
        gainAmp.connect(scriptNode)
        scriptNode.connect(muteOutput)
        muteOutput.connect(ctx.destination)
        scriptNodeRef.current = scriptNode

        const dataArray = new Uint8Array(2048)
        const TICK_INTERVAL_MS = 50

        const tick = () => {
          if (cancelled) return
          const an = analyserRef.current
          if (!an) return

          an.getByteTimeDomainData(dataArray)
          let sumSq = 0
          for (let i = 0; i < dataArray.length; i++) {
            const d = dataArray[i] - 128
            sumSq += d * d
          }
          const rms = Math.sqrt(sumSq / dataArray.length) || 0
          const db = rmsToDb(rms)
          const now = Date.now()
          const mode = modeRef.current

          if (mode === 'content-analysis') {
            voskSendActiveRef.current = true
            if (db <= noiseFloor) {
              if (vadSilenceStartRef.current === 0) vadSilenceStartRef.current = now
              const silenceMs = now - vadSilenceStartRef.current
              if (silenceMs >= VAD_CONTENT_END_SILENCE_MS) {
                console.log('[음성모니터링] 루틴 종료 (3초 무음, 녹음 종료)')
                exitingContentAnalysisRef.current = true
                flushSaveBuffer(true)
                modeRef.current = 'wake-check'
                isSavingRef.current = false
                resetVadState()
                voskSendActiveRef.current = false
                prevVoskActiveRef.current = false
                lastVoskSoundTimeRef.current = 0
              }
            } else {
              vadSilenceStartRef.current = 0
            }
          } else {
            const active = db >= noiseFloor
            if (active) {
              lastVoskSoundTimeRef.current = now
            }
            /* 2초 grace: 소리 끊긴 뒤에도 짧은 무음 구간에서 전송 유지 (인식 안정화) */
            const inGrace = now - lastVoskSoundTimeRef.current < VOSK_SILENCE_GRACE_MS
            const shouldSend = active || inGrace
            if (shouldSend !== prevVoskActiveRef.current) {
              prevVoskActiveRef.current = shouldSend
              console.log('[음성모니터링]', shouldSend ? '호출체크 모드 진입' : '모니터링 모드 진입 (대기)')
            }
            voskSendActiveRef.current = shouldSend
          }
        }
        if (!cancelled) {
          console.log('[음성모니터링] 모니터링 모드 진입 (시작)')
          tickTimerId = setInterval(tick, TICK_INTERVAL_MS)
        }

        const onRecordButton = () => {
          if (!processedStreamRef.current) return
          if (modeRef.current === 'content-analysis') {
            console.log('[음성모니터링] 모니터링 모드 진입 (녹음 아이콘 클릭, 녹음 종료)')
            exitingContentAnalysisRef.current = true
            flushSaveBuffer(true)
            modeRef.current = 'wake-check'
            isSavingRef.current = false
            resetVadState()
            voskSendActiveRef.current = false
            prevVoskActiveRef.current = false
            lastVoskSoundTimeRef.current = 0
          } else if (modeRef.current === 'wake-check') {
            console.log('[음성모니터링] 종료단어 체크 모드 진입 (녹음 아이콘 클릭, 녹음 시작)')
            window.electronAPI?.sendVoiceManualEnterContentAnalysis?.()
          }
        }

        const onStopRecording = () => {
          if (modeRef.current === 'content-analysis') {
            console.log('[음성모니터링] 모니터링 모드 진입 (녹음 중지 버튼)')
            exitingContentAnalysisRef.current = true
            flushSaveBuffer(true)
            modeRef.current = 'wake-check'
            isSavingRef.current = false
            resetVadState()
            voskSendActiveRef.current = false
            prevVoskActiveRef.current = false
            lastVoskSoundTimeRef.current = 0
          }
        }

        const onEnterContentAnalysis = () => {
          console.log('[음성모니터링] 종료단어 체크 모드 진입 (호출단어 감지, 녹음 시작)')
          modeRef.current = 'content-analysis'
          vadSilenceStartRef.current = 0
          isSavingRef.current = true
          const rollSamples = getRollingSamples(Math.floor(sampleRateRef.current * ROLLING_BUFFER_SEC))
          if (rollSamples.length > 0) {
            saveBufferRef.current = [rollSamples]
          }
          window.electronAPI?.sendVoiceRecordingStarted?.()
        }

        const onEndingWordDetected = () => {
          if (modeRef.current === 'content-analysis' && isSavingRef.current) {
            flushSaveBuffer(false)
          }
        }

        unsubRecord = window.electronAPI?.onVoiceRecordButton?.(onRecordButton)
        unsubStop = window.electronAPI?.onVoiceStopRecording?.(onStopRecording)
        unsubEnterContent = window.electronAPI?.onVoiceEnterContentAnalysis?.(onEnterContentAnalysis)
        unsubEndingWord = window.electronAPI?.onVoiceEndingWordDetected?.(onEndingWordDetected)
      } catch (err) {
        window.electronAPI?.sendVoiceError?.('Mic error: ' + (err instanceof Error ? err.message : String(err)))
      }
    }

    run()

    return () => {
      cancelled = true
      if (tickTimerId) clearInterval(tickTimerId)
      unsubRecord?.()
      unsubStop?.()
      unsubEnterContent?.()
      unsubEndingWord?.()
      scriptNodeRef.current?.disconnect()
      scriptNodeRef.current = null
      processedStreamRef.current = null
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
        streamRef.current = null
      }
      audioContextRef.current?.close()
      audioContextRef.current = null
      analyserRef.current = null
    }
  }, [enabled, deviceId, noiseFloor, inputVolume, voiceAmp, useVosk])

  return null
}
