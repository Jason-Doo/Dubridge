import { getSupabase } from './supabase'
import { encryptWithEnvelope, decryptWithEnvelope, decrypt } from './crypto'

export interface DbMessage {
  id: string
  chat_id: string
  sender_id: string
  receiver_id: string | null
  encrypted_content: string
  encrypted_dek: string | null
  is_thought: boolean
  used_model: string | null
  total_tokens: number | null
  status?: string | null
  created_at: string
}

export interface InsertMessage {
  chat_id: string
  sender_id: string
  receiver_id?: string | null
  content: string
  is_thought?: boolean
  used_model?: string | null
  total_tokens?: number | null
}

const DEFAULT_CHAT_ID = 'f47ac10b-58cc-4372-a567-0e02b2c3d479'
const DEFAULT_SENDER_ID = 'a4ff5a42-3805-4ba9-9176-73b2900bc76e'
const DEFAULT_WORKER_ID = 'e22e29b5-2eb7-4242-926f-b6733b216f8d'

function generateUuid(): string {
  return crypto.randomUUID()
}

export function getChatId(): string {
  return DEFAULT_CHAT_ID
}

function encryptContentWithEnvelope(content: string): { encrypted: string; dek: string } | null {
  const result = encryptWithEnvelope(content)
  if (result) return { encrypted: result.encryptedContent, dek: result.encryptedDek }
  return null
}

function decryptContent(encrypted: string, encryptedDek: string | null): string {
  if (encryptedDek) {
    const decrypted = decryptWithEnvelope(encrypted, encryptedDek)
    if (decrypted) return decrypted
  }
  const fallback = decrypt(encrypted)
  return fallback ?? encrypted
}

/**
 * Realtime Broadcast 채널 (분할모드 또는 팝업채팅창 열림 시 사용)
 * - 채널: chat:{chatId}:broadcast
 * - 이벤트: message
 * - payload: { id, type: "partial"|"typing"|"done"|"error", text?, ... }
 * @returns { subscribe, send, unsubscribe }
 */
export function createChatBroadcastChannel(chatId: string) {
  const client = getSupabase()
  const channelName = `chat:${chatId}:broadcast`
  const channel = client.channel(channelName)

  return {
    subscribe: (onMessage?: (payload: Record<string, unknown>) => void) => {
      if (onMessage) {
        channel.on('broadcast', { event: 'message' }, ({ payload }) => onMessage(payload as Record<string, unknown>))
      }
      channel.subscribe(() => {})
      return () => client.removeChannel(channel)
    },
    send: (payload: Record<string, unknown>) => {
      channel.send({ type: 'broadcast', event: 'message', payload })
    },
    unsubscribe: () => client.removeChannel(channel)
  }
}

/**
 * messages 테이블 Realtime 구독 (chat_id 필터)
 * @returns unsubscribe 함수
 */
export function subscribeToMessages(
  chatId: string,
  onInsert: (row: DbMessage) => void
): () => void {
  const client = getSupabase()
  const channel = client
    .channel(`messages:${chatId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `chat_id=eq.${chatId}`
      },
      (payload) => {
        const row = payload.new as DbMessage
        if (row) onInsert(row)
      }
    )
    .subscribe()

  return () => {
    client.removeChannel(channel)
  }
}

export interface FetchMessagesOptions {
  /** 최대 개수 (기본값: 20) */
  limit?: number
  /** 이 시각 이전의 메시지만 조회 (오래된 메시지 추가 로드용, 오름차순 반환) */
  before?: string
}

/**
 * chat_id로 메시지 목록 조회
 * - options 없음: 최신 limit개 조회 후 오름차순으로 반환 (화면 표시용)
 * - before 지정: 해당 시각보다 이전 메시지 limit개 조회 (오래된 메시지 추가 로드)
 */
export async function fetchMessages(
  chatId: string,
  options?: FetchMessagesOptions
): Promise<{ data: DbMessage[]; error: Error | null }> {
  try {
    const client = getSupabase()
    const limit = options?.limit ?? 20

    if (options?.before) {
      const { data, error } = await client
        .from('messages')
        .select('*')
        .eq('chat_id', chatId)
        .lt('created_at', options.before)
        .order('created_at', { ascending: false })
        .limit(limit)

      if (error) return { data: [], error: new Error(error.message) }
      const rows = (data ?? []) as DbMessage[]
      return { data: rows.reverse(), error: null }
    }

    const { data, error } = await client
      .from('messages')
      .select('*')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (error) return { data: [], error: new Error(error.message) }
    const rows = (data ?? []) as DbMessage[]
    return { data: rows.reverse(), error: null }
  } catch (e) {
    return { data: [], error: e instanceof Error ? e : new Error(String(e)) }
  }
}

/**
 * 메시지 저장 (content는 암호화 후 저장)
 */
export async function insertMessage(
  msg: InsertMessage,
  options?: { senderId?: string; receiverId?: string; chatId?: string; workerManager?: string; isAssets?: boolean }
): Promise<{ data: DbMessage | null; error: Error | null }> {
  try {
    const enc = encryptContentWithEnvelope(msg.content)
    if (!enc)
      return {
        data: null,
        error: new Error('암호화 실패 (VITE_MASTER_KEY 확인, 개발자도구 콘솔 참고)')
      }
    const client = getSupabase()
    const row: Record<string, unknown> = {
      id: generateUuid(),
      chat_id: options?.chatId ?? msg.chat_id ?? DEFAULT_CHAT_ID,
      sender_id: options?.senderId ?? msg.sender_id ?? DEFAULT_SENDER_ID,
      receiver_id: options?.receiverId ?? msg.receiver_id ?? DEFAULT_WORKER_ID,
      encrypted_content: enc.encrypted,
      encrypted_dek: enc.dek,
      is_thought: msg.is_thought ?? false,
      used_model: msg.used_model ?? null,
      total_tokens: msg.total_tokens ?? null,
    }
    if (options?.workerManager != null) {
      row.worker_manager = options.workerManager
    }
    if (options?.isAssets === true) {
      row.is_assets = true
    }

    const { data, error } = await client.from('messages').insert(row as Record<string, unknown>).select().single()

    if (error) return { data: null, error: new Error(error.message + (error.details ? ` (${error.details})` : '')) }
    return { data: data as DbMessage, error: null }
  } catch (e) {
    return { data: null, error: e instanceof Error ? e : new Error(String(e)) }
  }
}

/**
 * DB 메시지를 UI용 ChatMessage 형식으로 변환
 */
export function dbToChatMessage(row: DbMessage, isUser: boolean): {
  id: string
  isUser: boolean
  content: string
  time: string
  read?: boolean
  isThought?: boolean
  usedModel?: string | null
  totalTokens?: number | null
  created_at?: string
} {
  const content = decryptContent(row.encrypted_content, row.encrypted_dek)
  const date = new Date(row.created_at)
  const timeStr = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

  return {
    id: row.id,
    isUser,
    content,
    time: timeStr,
    read: true,
    isThought: row.is_thought,
    usedModel: row.used_model,
    totalTokens: row.total_tokens,
    created_at: row.created_at,
  }
}
