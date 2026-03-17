/**
 * 번들된 VOSK 서버 exe 실행/종료
 * PyInstaller로 빌드한 vosk_server.exe를 spawn
 */
import { spawn, ChildProcess } from 'child_process'
import { createConnection } from 'net'
import { existsSync } from 'fs'
import { dirname, join } from 'path'
import { app } from 'electron'

const VOSK_PORT = 2700

let child: ChildProcess | null = null

function getBundledExePath(): string | null {
  if (app.isPackaged) {
    const exePath = join(process.resourcesPath, 'vosk_server.exe')
    if (existsSync(exePath)) return exePath
    return null
  }
  // 개발 모드: dist-vosk가 있으면 사용 (빌드 테스트용)
  const devPath = join(app.getAppPath(), 'dist-vosk', 'vosk_server.exe')
  if (existsSync(devPath)) return devPath
  return null
}

export function canUseBundledVosk(): boolean {
  return getBundledExePath() !== null
}

export function stopBundledVosk(): void {
  if (child) {
    try {
      child.kill('SIGTERM')
      child.kill('SIGKILL')
    } catch {
      /* ignore */
    }
    child = null
  }
}

/** 포트 사용 가능 여부 확인 */
function isPortOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection(port, '127.0.0.1', () => {
      socket.destroy()
      resolve(true)
    })
    socket.on('error', () => resolve(false))
  })
}

/** 포트가 열릴 때까지 대기 (최대 timeout ms) */
async function waitForPort(port: number, timeoutMs: number): Promise<boolean> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (await isPortOpen(port)) return true
    await new Promise((r) => setTimeout(r, 200))
  }
  return false
}

export type StartBundledResult = { ok: true; didSpawn: boolean } | { ok: false; error: string }

export async function startBundledVosk(): Promise<StartBundledResult> {
  stopBundledVosk()

  const exePath = getBundledExePath()
  if (!exePath) {
    // 개발 모드: exe 없으면 localhost 직접 연결 (npm run vosk:server 별도 실행)
    return { ok: true, didSpawn: false }
  }

  return new Promise((resolve) => {
    try {
      child = spawn(exePath, ['--port', String(VOSK_PORT)], {
        stdio: ['ignore', 'pipe', 'pipe'],
        cwd: dirname(exePath),
        windowsHide: true
      } as import('child_process').SpawnOptions)

      child.on('error', (err) => {
        resolve({ ok: false, error: `VOSK 서버 실행 실패: ${err.message}` })
      })

      child.on('exit', (code, signal) => {
        child = null
        if (code !== 0 && code !== null && !signal) {
          console.warn('[voiceVoskSpawn] VOSK 서버 종료 code=', code)
        }
      })

      child.stderr?.on('data', (data: Buffer) => {
        const msg = data.toString().trim()
        if (msg) console.log('[VOSK]', msg)
      })

      // 서버가 포트를 열 때까지 대기
      waitForPort(VOSK_PORT, 15000).then((ready) => {
        if (ready) {
          resolve({ ok: true, didSpawn: true })
        } else {
          stopBundledVosk()
          resolve({ ok: false, error: 'VOSK 서버 시작 시간 초과 (15초)' })
        }
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      resolve({ ok: false, error: `VOSK 서버 실행 오류: ${msg}` })
    }
  })
}
