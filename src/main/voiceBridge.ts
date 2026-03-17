/** voiceVosk ↔ renderer 간 IPC 브릿지 (순환 의존성 방지) */
let sendVoskDebug: ((text: string) => void) | null = null

export function setVoskDebugSender(fn: (text: string) => void) {
  sendVoskDebug = fn
}

export function sendVoskDebugToRenderer(text: string) {
  sendVoskDebug?.(text)
}
