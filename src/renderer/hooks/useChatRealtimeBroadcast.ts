import { useEffect } from 'react'
import { getChatId } from '../lib/messages'
import { createChatBroadcastChannel } from '../lib/messages'

/**
 * 분할모드 또는 팝업채팅창 열림 시 Supabase Realtime Broadcast 채널 연결
 * 상대(AI)가 메시지 보낼 때 broadcast로 수신하여 onCounterpartMessage 콜백 호출
 */
export function useChatRealtimeBroadcast(
  enabled: boolean,
  onCounterpartMessage?: (payload: Record<string, unknown>) => void
) {
  useEffect(() => {
    if (!enabled || !onCounterpartMessage) return
    const chatId = getChatId()
    const { subscribe } = createChatBroadcastChannel(chatId)
    return subscribe(onCounterpartMessage)
  }, [enabled, onCounterpartMessage])
}
