#!/usr/bin/env node
/**
 * VOSK 서버를 단일 exe로 빌드 (PyInstaller)
 * 필수: pip install pyinstaller vosk websockets
 * 필수: resources/vosk-model-small-ko-0.22 폴더
 */
import { existsSync, mkdirSync, copyFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { spawnSync } from 'child_process'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const MODEL_DIR = join(ROOT, 'resources', 'vosk-model-small-ko-0.22')
const MODEL_DIR_LOCAL = join(ROOT, '.local-only', 'vosk-model-small-ko-0.22')
const DIST_VOSK = join(ROOT, 'dist-vosk')
const SCRIPT = join(ROOT, 'scripts', 'vosk_server.py')

const modelPath = existsSync(MODEL_DIR) ? MODEL_DIR : (existsSync(MODEL_DIR_LOCAL) ? MODEL_DIR_LOCAL : null)
if (!modelPath) {
  console.error('[오류] VOSK 모델 폴더가 없습니다.')
  console.error('- resources/vosk-model-small-ko-0.22 또는 .local-only/vosk-model-small-ko-0.22 경로에 모델을 준비하세요.')
  console.error('- https://alphacephei.com/vosk/models 에서 vosk-model-small-ko-0.22.zip 다운로드 후 압축 해제')
  process.exit(1)
}

if (!existsSync(DIST_VOSK)) {
  mkdirSync(DIST_VOSK, { recursive: true })
}

const addData = process.platform === 'win32'
  ? `${modelPath};vosk-model-small-ko-0.22`
  : `${modelPath}:vosk-model-small-ko-0.22`

const result = spawnSync(
  'python',
  [
    '-m', 'PyInstaller',
    '--noconfirm',
    '--onefile',
    '--name', 'vosk_server',
    '--add-data', addData,
    '--hidden-import=vosk',
    '--hidden-import=websockets',
    '--hidden-import=websockets.legacy.server',
    '--collect-all', 'vosk',
    SCRIPT
  ],
  { cwd: ROOT, stdio: 'inherit', shell: true }
)

if (result.status !== 0) {
  console.error('[오류] PyInstaller 빌드 실패')
  process.exit(1)
}

const src = join(ROOT, 'dist', 'vosk_server.exe')
const dest = join(DIST_VOSK, 'vosk_server.exe')
if (existsSync(src)) {
  copyFileSync(src, dest)
  console.log('\n[완료] dist-vosk/vosk_server.exe')
} else {
  console.error('[오류] dist/vosk_server.exe 생성 실패')
  process.exit(1)
}
