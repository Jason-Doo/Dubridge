/** 1차 저역통과 필터 (에일리어싱 감소, 16kHz Nyquist=8kHz 대비) */
function lowpass8k(samples: Float32Array, sampleRate: number): void {
  const cutoff = 7000
  const rc = 1 / (2 * Math.PI * cutoff)
  const dt = 1 / sampleRate
  const alpha = dt / (rc + dt)
  let y = samples[0]
  for (let i = 0; i < samples.length; i++) {
    y = alpha * samples[i] + (1 - alpha) * y
    samples[i] = y
  }
}

/** Float32 mono PCM → 16kHz Int16 mono (리샘플링, WAV 헤더 없음) */
export function float32ToInt16Pcm16k(
  samples: Float32Array,
  sourceSampleRate: number,
  targetSampleRate = 16000
): Int16Array {
  const work = new Float32Array(samples)
  if (sourceSampleRate > targetSampleRate * 1.5) {
    lowpass8k(work, sourceSampleRate)
  }
  const ratio = sourceSampleRate / targetSampleRate
  const outLen = Math.floor(work.length / ratio)
  const out = new Int16Array(outLen)
  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio
    const idx = Math.floor(srcIdx)
    const frac = srcIdx - idx
    const s = idx + 1 < work.length
      ? work[idx] * (1 - frac) + work[idx + 1] * frac
      : work[idx]
    const clamped = Math.max(-1, Math.min(1, s))
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff
  }
  return out
}

/** Float32 mono PCM → 16kHz 16-bit WAV (리샘플링 포함) */
export function float32ToWav16k(
  samples: Float32Array,
  sourceSampleRate: number,
  targetSampleRate = 16000
): Uint8Array {
  const pcm = float32ToInt16Pcm16k(samples, sourceSampleRate, targetSampleRate)
  return createWavHeader(pcm, targetSampleRate)
}

function createWavHeader(samples: Int16Array, sampleRate: number): Uint8Array {
  const len = samples.length * 2
  const arr = new ArrayBuffer(44 + len)
  const view = new DataView(arr)
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
  }
  writeStr(0, 'RIFF')
  view.setUint32(4, 36 + len, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeStr(36, 'data')
  view.setUint32(40, len, true)
  new Int16Array(arr, 44).set(samples)
  return new Uint8Array(arr)
}
