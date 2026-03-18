export type Theme = 'light' | 'dark'

export type NotificationPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'

export interface NotificationSound {
  id: string
  name: string
  path?: string // custom file path
}

export interface Settings {
  theme: Theme
  /** 음성 모니터링 기능 사용 여부 */
  voiceMonitoringEnabled: boolean
  /** 선택된 입력장치(마이크) deviceId. 빈 문자열이면 기본 장치 */
  inputDeviceId: string
  /** 웨이크 워드(호칭). 쉼표로 구분 */
  wakeWords: string
  /** 업무판단 단어. 쉼표로 구분 */
  workWords: string
  /** 종료단어. 쉼표로 구분 */
  endingWords: string
  /** VOSK WebSocket 서버 URL (ffi 없음, 예: ws://localhost:2700) */
  voskServerUrl: string
  /** 입력강도 임계값 (dB, -50~10). 이 값 미만의 마이크 입력은 무시 */
  noiseFloorDb: number
  /** 입력장치 볼륨 (0~100). raw 입력 신호 배율 */
  inputVolume: number
  /** 음성 증폭 (50~300). 100=1배, 200=2배 */
  voiceAmplification: number
  /** 채팅창 첫 진입 시 불러올 메시지 최대 개수 */
  chatInitialLoadLimit: number
  systemFont: string
  chatFont: string
  systemFontSize: number
  chatFontSize: number
  launchAtLogin: boolean
  notificationEnabled: boolean
  overlayNotification: boolean
  toastNotification: boolean
  notificationPosition: NotificationPosition
  notificationSize: number
  notificationDuration: 'persistent' | 'timer'
  notificationTimerSeconds: number
  notificationSoundId: string
  notificationVolume: number
  notificationMuted: boolean
  customNotificationSounds: NotificationSound[]
  captureScreenshotFolder: string
  capturePartialHotkey: string
  captureWindowHotkey: string
  /** 좌측 패널 비율 (0.25~0.75) */
  leftPanelRatio: number
  /** 프로젝트 패널 내 좌측 리스트 비율 */
  projectListRatio: number
  /** 프로젝트 패널 좌측 리스트(프로젝트 카드 목록) 열림 여부 */
  projectListOpen: boolean
  /** 메일 패널(전체모드) 좌측 리스트 비율 */
  mailListRatio: number
  /** 메일 패널(전체모드) 좌측 리스트 열림 여부 */
  mailListOpen: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  voiceMonitoringEnabled: false,
  inputDeviceId: '',
  wakeWords: '',
  workWords: '일정,약속,미팅,회의,참가,방문,면담,콜,통화,예약,확인,처리,답변,전달,메모,기록,오늘,내일,이번주,다음주,월요일,화요일,수요일,목요일,금요일',
  endingWords: '알았어,있다가,오케이,응,그러자,그래,하자,할게,했어,해줘,했다',
  voskServerUrl: 'ws://localhost:2700',
  noiseFloorDb: -40,
  inputVolume: 100,
  voiceAmplification: 100,
  chatInitialLoadLimit: 20,
  systemFont: 'Noto Sans KR',
  chatFont: 'Noto Sans KR',
  systemFontSize: 100,
  chatFontSize: 100,
  launchAtLogin: false,
  notificationEnabled: true,
  overlayNotification: true,
  toastNotification: true,
  notificationPosition: 'bottom-right',
  notificationSize: 100,
  notificationDuration: 'timer',
  notificationTimerSeconds: 3,
  notificationSoundId: 'alert',
  notificationVolume: 80,
  notificationMuted: false,
  customNotificationSounds: [],
  captureScreenshotFolder: '',
  capturePartialHotkey: 'Control+PrintScreen',
  captureWindowHotkey: 'Shift+PrintScreen',
  leftPanelRatio: 0.47,
  projectListRatio: 0.25,
  projectListOpen: true,
  mailListRatio: 0.28,
  mailListOpen: true
}

export const FONT_OPTIONS = [
  { id: 'system', name: '시스템 기본', value: 'system-ui' },
  { id: 'noto-sans', name: 'Noto Sans KR', value: 'Noto Sans KR' },
  { id: 'noto-serif', name: 'Noto Serif KR', value: 'Noto Serif KR' },
  { id: 'do-hyeon', name: 'Do Hyeon', value: 'Do Hyeon' },
  { id: 'jua', name: 'Jua', value: 'Jua' },
  { id: 'nanum-gothic', name: 'Nanum Gothic', value: 'Nanum Gothic' }
]

export const NOTIFICATION_POSITIONS: { id: NotificationPosition; gridCol: number; gridRow: number }[] = [
  { id: 'top-left', gridCol: 1, gridRow: 1 },
  { id: 'top-center', gridCol: 2, gridRow: 1 },
  { id: 'top-right', gridCol: 3, gridRow: 1 },
  { id: 'bottom-left', gridCol: 1, gridRow: 2 },
  { id: 'bottom-center', gridCol: 2, gridRow: 2 },
  { id: 'bottom-right', gridCol: 3, gridRow: 2 }
]

export const SOUND_EXTENSIONS = ['.wav', '.mp3', '.ogg', '.aac']
export const SOUND_ACCEPT = 'audio/wav,audio/mpeg,audio/ogg,audio/aac,.wav,.mp3,.ogg,.aac'

/** 기본 알림 효과음 - public/sounds 폴더의 wav 파일에서 동적 로드 (IPC getDefaultSounds) */
export const DEFAULT_SOUNDS: NotificationSound[] = []

const STORAGE_KEY = 'dubridge_settings'

/** 업그레이드 시에도 사용자 입력값을 절대 덮어쓰지 않을 키 */
const USER_CONTENT_KEYS: (keyof Settings)[] = ['wakeWords', 'workWords', 'endingWords']

/** 비어있을 때만 기본값 기입, 1글자라도 있으면 유지 */
const DEFAULT_WHEN_EMPTY_KEYS: (keyof Settings)[] = ['workWords', 'endingWords']

/** 제거된 키 (Porcupine→VOSK 전환 등) - 로드 시 무시 */
const DEPRECATED_KEYS = ['picovoiceAccessKey', 'wakeWordPpnPaths', 'endingWordPpnPaths']

function mergeParsedIntoMerged(parsed: Partial<Settings>, merged: Settings): void {
  for (const k of Object.keys(parsed) as (keyof Settings)[]) {
    if (DEPRECATED_KEYS.includes(k)) continue
    const v = parsed[k]
    if (USER_CONTENT_KEYS.includes(k)) {
      if (typeof v === 'string') {
        if (DEFAULT_WHEN_EMPTY_KEYS.includes(k) && v.trim() === '') {
          merged[k] = DEFAULT_SETTINGS[k]
        } else {
          merged[k] = v as Settings[typeof k]
        }
      }
    } else if (v !== undefined) {
      if (k === 'noiseFloorDb' && typeof v === 'number' && v > 0) {
        // (구버전) noiseFloorDb가 양수(0~100 같은 스케일)로 저장된 경우를 dB(-50~10)로 환산
        merged[k] = Math.round((-50 + (v * 60) / 100) * 10) / 10 as Settings[typeof k]
      } else {
        merged[k] = v as Settings[typeof k]
      }
    }
  }
}

/** 파싱된 객체를 기본값과 병합 */
export function loadSettingsFromParsed(parsed: Partial<Settings> | null): Settings {
  const merged = { ...DEFAULT_SETTINGS }
  if (parsed && typeof parsed === 'object') {
    mergeParsedIntoMerged(parsed, merged)
  }
  return merged
}

/** localStorage에서 로드 (마이그레이션용) */
export function loadSettingsFromLocalStorage(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Settings>
      return loadSettingsFromParsed(parsed)
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SETTINGS }
}

/** 동기 로드 - 기본값 반환 (초기 렌더용) */
export function loadSettings(): Settings {
  return loadSettingsFromLocalStorage()
}

/** 메인 프로세스 파일에 저장 (영구 보관) */
export function saveSettings(s: Settings) {
  try {
    window.electronAPI?.saveSettings?.(s as unknown as Record<string, unknown>)
  } catch {
    // ignore
  }
}
