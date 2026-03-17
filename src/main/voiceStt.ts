import { readFileSync } from 'fs'
import { pipeline } from '@xenova/transformers'

let transcriber: Awaited<ReturnType<typeof pipeline>> | null = null

const SILENCE_RMS_THRESHOLD = 0.001  // 이하면 무음으로 간주 (Whisper 환각 방지)

/** 샘플이 무음인지 여부 */
function isSilent(samples: Float32Array): boolean {
  if (samples.length === 0) return true
  let sumSq = 0
  for (let i = 0; i < samples.length; i++) {
    sumSq += samples[i] * samples[i]
  }
  const rms = Math.sqrt(sumSq / samples.length)
  return rms < SILENCE_RMS_THRESHOLD
}

/** WAV(44바이트 헤더 + 16bit mono) → Float32Array. Whisper는 Float32Array 입력 필요 */
function wavToFloat32(buf: Buffer): Float32Array {
  const data = buf.subarray(44)
  const n = data.length / 2
  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const s = data.readInt16LE(i * 2)
    out[i] = s / (s < 0 ? 0x8000 : 0x7fff)
  }
  return out
}

export async function transcribeWav(filePath: string): Promise<string> {
  if (!transcriber) {
    transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-small')
  }
  const buf = readFileSync(filePath)
  const samples = wavToFloat32(buf)
  if (samples.length === 0 || isSilent(samples)) return ''
  const options = {
    language: 'ko' as const,
    task: 'transcribe' as const,
    num_beams: 1,
    temperature: 0,
    do_sample: false
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = await (transcriber as any)(samples, options) as { text?: string } | string
  if (typeof result === 'string') return result.trim()
  return (result?.text ?? '').trim()
}
