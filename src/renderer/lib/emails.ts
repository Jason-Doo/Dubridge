import { getSupabase } from './supabase'
import { decryptWithEnvelope } from './crypto'
import { getUserId } from './tasks'

const REALTIME_CONFIG = { schema: 'public', table: 'user_data_email' } as const

export interface RealtimePayload<T> {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE'
  new?: T
  old?: T
}

export interface DbEmailRow {
  uidl: string
  status: string | null
  safety: string | null
  encrypted_dek: string | null
  encrypted_from: string | null
  encrypted_title: string | null
  encrypted_contents: string | null
  is_attached: boolean | null
  is_replied: boolean | null
  received_language: string | null
  encrypted_contents_translation: string | null
  send_language: string | null
  encrypted_send_contents: string | null
  action: string | null
  created_at: string
  updated_at: string | null
  user_id: string | null
  worker_id: string | null
  received_at: string | null
}

export interface Email {
  uidl: string
  status: string
  safety: string
  from: string
  title: string
  contents: string
  contentsTranslation: string
  isAttached: boolean
  isReplied: boolean
  receivedLanguage: string | null
  sendLanguage: string | null
  sendContents: string
  action: string | null
  createdAt: string
  updatedAt: string | null
  receivedAt: string | null
}

function decryptField(
  encrypted: string | null,
  encryptedDek: string | null | undefined
): string {
  if (!encrypted || !encryptedDek) return ''
  try {
    const d = decryptWithEnvelope(encrypted, encryptedDek)
    return d ?? ''
  } catch {
    return ''
  }
}

function formatDateTime(iso: string | null): string {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const h = String(d.getHours()).padStart(2, '0')
    const min = String(d.getMinutes()).padStart(2, '0')
    return `${y}-${m}-${day} ${h}:${min}`
  } catch {
    return iso ?? ''
  }
}

export function rowToEmail(row: DbEmailRow): Email {
  const dek = row.encrypted_dek
  return {
    uidl: row.uidl,
    status: row.status ?? '',
    safety: row.safety ?? '',
    from: decryptField(row.encrypted_from, dek),
    title: decryptField(row.encrypted_title, dek),
    contents: decryptField(row.encrypted_contents, dek),
    contentsTranslation: decryptField(row.encrypted_contents_translation, dek),
    isAttached: row.is_attached ?? false,
    isReplied: row.is_replied ?? false,
    receivedLanguage: row.received_language ?? null,
    sendLanguage: row.send_language ?? null,
    sendContents: decryptField(row.encrypted_send_contents, dek),
    action: row.action ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? null,
    receivedAt: row.received_at ?? null
  }
}

const SELECT_COLS =
  'uidl, status, safety, encrypted_dek, encrypted_from, encrypted_title, encrypted_contents, is_attached, is_replied, received_language, encrypted_contents_translation, send_language, encrypted_send_contents, action, created_at, updated_at, user_id, worker_id, received_at'

export async function fetchEmails(): Promise<{
  data: Email[]
  error: Error | null
}> {
  try {
    const userId = getUserId()
    const client = getSupabase()

    const { data: rows, error } = await client
      .from('user_data_email')
      .select(SELECT_COLS)
      .eq('user_id', userId)
      // 메일 수가 매우 많을 때 statement timeout 방지용 상한 (최근 100개)
      .order('received_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(100)

    if (error) return { data: [], error }

    const rowList = (rows as DbEmailRow[] | null) ?? []
    const emails = rowList.map((row) => rowToEmail(row))
    return { data: emails, error: null }
  } catch (e) {
    return {
      data: [],
      error: e instanceof Error ? e : new Error(String(e))
    }
  }
}

/** 메일 읽음 처리: status를 'read'로 DB 업데이트 (제목 클릭 시 호출) */
export async function updateEmailStatus(uidl: string, status: string): Promise<boolean> {
  try {
    const userId = getUserId()
    const client = getSupabase()
    const { error } = await client
      .from('user_data_email')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('uidl', uidl)
      .eq('user_id', userId)
    return !error
  } catch {
    return false
  }
}

/** 메일 action 필드 업데이트 (차단: block, 삭제: delete) */
export async function updateEmailAction(uidl: string, action: string): Promise<boolean> {
  try {
    const userId = getUserId()
    const client = getSupabase()
    const { error } = await client
      .from('user_data_email')
      .update({ action, updated_at: new Date().toISOString() })
      .eq('uidl', uidl)
      .eq('user_id', userId)
    return !error
  } catch {
    return false
  }
}

/** user_data_email Realtime 구독 */
export function subscribeToEmailChanges(options: {
  onInsert?: (payload: RealtimePayload<DbEmailRow>) => void
  onUpdate?: (payload: RealtimePayload<DbEmailRow>) => void
  onDelete?: (payload: RealtimePayload<DbEmailRow>) => void
  onAnyChange?: (payload: RealtimePayload<DbEmailRow>) => void
}): () => void {
  const userId = getUserId()
  const client = getSupabase()
  const channelName = `user_data_email:${userId}`
  const filter = `user_id=eq.${userId}`

  const toPayload = (
    event: 'INSERT' | 'UPDATE' | 'DELETE',
    p: { new?: Record<string, unknown>; old?: Record<string, unknown> }
  ): RealtimePayload<DbEmailRow> => ({
    eventType: event,
    new: p.new as DbEmailRow | undefined,
    old: p.old as DbEmailRow | undefined
  })

  const channel = client
    .channel(channelName)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: REALTIME_CONFIG.schema, table: REALTIME_CONFIG.table, filter },
      (p) => {
        const payload = toPayload('INSERT', p)
        options.onInsert?.(payload)
        options.onAnyChange?.(payload)
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: REALTIME_CONFIG.schema, table: REALTIME_CONFIG.table, filter },
      (p) => {
        const payload = toPayload('UPDATE', p)
        options.onUpdate?.(payload)
        options.onAnyChange?.(payload)
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: REALTIME_CONFIG.schema, table: REALTIME_CONFIG.table, filter },
      (p) => {
        const payload = toPayload('DELETE', p)
        options.onDelete?.(payload)
        options.onAnyChange?.(payload)
      }
    )
    .subscribe((status, err) => {
      if (status === 'CHANNEL_ERROR' && err) {
        // Realtime 구독 오류: user_data_email을 supabase_realtime publication에 추가했는지 확인
      }
    })

  return () => client.removeChannel(channel)
}

export { formatDateTime as formatEmailDateTime }
