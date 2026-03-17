import { getSupabase } from './supabase'
import { decryptWithEnvelope } from './crypto'
import { getUserId } from './tasks'
import type { RealtimePayload } from './tasks'

const REALTIME_CONFIG = { schema: 'public', table: 'user_data_schedule' } as const

export type { RealtimePayload }

/** user_data_schedule Realtime 구독 - payload 전달 */
export function subscribeToScheduleChanges(options: {
  onInsert?: (payload: RealtimePayload<DbScheduleRow>) => void
  onUpdate?: (payload: RealtimePayload<DbScheduleRow>) => void
  onDelete?: (payload: RealtimePayload<DbScheduleRow>) => void
  onAnyChange?: (payload: RealtimePayload<DbScheduleRow>) => void
}): () => void {
  const userId = getUserId()
  const client = getSupabase()
  const channelName = `user_data_schedule:${userId}`
  const filter = `user_id=eq.${userId}`

  const toPayload = (event: 'INSERT' | 'UPDATE' | 'DELETE', p: { new?: Record<string, unknown>; old?: Record<string, unknown> }): RealtimePayload<DbScheduleRow> => ({
    eventType: event,
    new: p.new as DbScheduleRow | undefined,
    old: p.old as DbScheduleRow | undefined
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
        // Realtime 구독 오류: user_data_schedule를 supabase_realtime publication에 추가했는지 확인
      }
    })

  return () => client.removeChannel(channel)
}

/** 일정 (클라이언트용) */
export interface Schedule {
  id: string
  type: string
  datetime: string
  requester: string
  content: string
  location: string
  remark: string
  cancelled: boolean
}

/** DB row - user_data_schedule 실제 스키마 */
export interface DbScheduleRow {
  id: string
  user_id?: string | null
  worker_id?: string | null
  type?: string | null
  status?: string | null
  priority?: number | null
  encrypted_dek: string
  encrypted_start_time?: string | null
  encrypted_end_time?: string | null
  encrypted_category?: string | null
  encrypted_title?: string | null
  encrypted_description?: string | null
  encrypted_action?: string | null
  parent_task?: string | null
  is_remind?: boolean | null
  remind_at?: string | null
  created_at?: string | null
  updated_at?: string | null
}

function decryptField(
  encrypted: string | null | undefined,
  encryptedDek: string | null | undefined,
  _fieldName?: string
): string {
  if (!encrypted || !encryptedDek) return ''
  try {
    const d = decryptWithEnvelope(encrypted, encryptedDek)
    return d ?? ''
  } catch {
    return ''
  }
}

function toIsoLocal(d: string | null | undefined): string {
  if (!d) return ''
  try {
    const date = new Date(d)
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    const h = String(date.getHours()).padStart(2, '0')
    const min = String(date.getMinutes()).padStart(2, '0')
    return `${y}-${m}-${day}T${h}:${min}`
  } catch {
    return d
  }
}

export function rowToSchedule(row: DbScheduleRow): Schedule {
  const dek = row.encrypted_dek
  const dt = row.encrypted_start_time ?? row.encrypted_end_time ?? row.created_at ?? ''
  const cancelled = row.status === 'cancelled' || row.status === 'canceled' || row.status === 'completed'
  return {
    id: String(row.id),
    type: row.type ?? decryptField(row.encrypted_category, dek, 'category'),
    datetime: toIsoLocal(dt),
    requester: '',
    content: decryptField(row.encrypted_title, dek, 'title'),
    location: decryptField(row.encrypted_action, dek, 'action'),
    remark: decryptField(row.encrypted_description, dek, 'description'),
    cancelled
  }
}

const SELECT_COLS =
  'id, user_id, worker_id, type, status, priority, encrypted_dek, encrypted_start_time, encrypted_end_time, encrypted_category, encrypted_title, encrypted_description, encrypted_action, parent_task, is_remind, remind_at, created_at, updated_at'

export interface FetchSchedulesOptions {
  startDate?: string
  endDate?: string
}

/**
 * user_data_schedule 테이블에서 일정 조회
 * - startDate ~ endDate 범위 필터 (encrypted_start_time 기준)
 */
export async function fetchSchedules(
  options: FetchSchedulesOptions = {}
): Promise<{ data: Schedule[]; error: Error | null }> {
  try {
    const userId = getUserId()
    const client = getSupabase()

    let query = client
      .from('user_data_schedule')
      .select(SELECT_COLS)
      .eq('user_id', userId)

    query = query.order('created_at', { ascending: true })

    const { data: rows, error } = await query

    if (error) return { data: [], error }

    const list = (rows as DbScheduleRow[] | null) ?? []
    let schedules = list.map((r) => rowToSchedule(r))

    if (options.startDate || options.endDate) {
      const start = options.startDate ? new Date(options.startDate + 'T00:00:00').getTime() : 0
      const end = options.endDate ? new Date(options.endDate + 'T23:59:59').getTime() : Infinity
      schedules = schedules.filter((s) => {
        const t = new Date(s.datetime).getTime()
        if (Number.isNaN(t)) return true
        return t >= start && t <= end
      })
    }

    return { data: schedules, error: null }
  } catch (e) {
    return {
      data: [],
      error: e instanceof Error ? e : new Error(String(e))
    }
  }
}
