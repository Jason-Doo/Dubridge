import { getSupabase } from './supabase'
import { decryptWithEnvelope } from './crypto'
import { getUserId } from './tasks'
import type { RealtimePayload } from './tasks'

const REALTIME_CONFIG = { schema: 'public', table: 'user_data_project' } as const

export type { RealtimePayload }

/** user_data_project Realtime 구독 - payload 전달 */
export function subscribeToProjectChanges(options: {
  onInsert?: (payload: RealtimePayload<DbProjectRow>) => void
  onUpdate?: (payload: RealtimePayload<DbProjectRow>) => void
  onDelete?: (payload: RealtimePayload<DbProjectRow>) => void
  onAnyChange?: (payload: RealtimePayload<DbProjectRow>) => void
}): () => void {
  const userId = getUserId()
  const client = getSupabase()
  const channelName = `user_data_project:${userId}`
  const filter = `user_id=eq.${userId}`

  const toPayload = (event: 'INSERT' | 'UPDATE' | 'DELETE', p: { new?: Record<string, unknown>; old?: Record<string, unknown> }): RealtimePayload<DbProjectRow> => ({
    eventType: event,
    new: p.new as DbProjectRow | undefined,
    old: p.old as DbProjectRow | undefined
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
        // Realtime 구독 오류: user_data_project를 supabase_realtime publication에 추가했는지 확인
      }
    })

  return () => client.removeChannel(channel)
}

/** 프로젝트 status 한글 표시 레이블 */
export const PROJECT_STATUS_LABEL: Record<string, string> = {
  active: '활성화',
  todo: '진행필요',
  in_progress: '진행중',
  done: '완료',
  reviewing: '검토중',
  canceled: '취소',
}

export function getProjectStatusLabel(status: string): string {
  return PROJECT_STATUS_LABEL[status] ?? status
}

export interface DbProjectRow {
  id: string
  user_id: string | null
  status: string | null
  type: string | null
  encrypted_dek: string | null
  encrypted_title: string | null
  encrypted_goal: string | null
  encrypted_overview: string | null
  due_date: string | null
  created_at: string
  updated_at: string | null
}

export interface Project {
  id: string
  status: string
  type: string
  title: string
  goal: string
  overview: string
  dueDate: string | null
  createdAt: string
  updatedAt: string | null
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

function formatDateOnly(iso: string | null): string | null {
  if (!iso) return null
  try {
    const d = new Date(iso)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  } catch {
    return iso
  }
}

export function rowToProject(row: DbProjectRow): Project {
  const dek = row.encrypted_dek
  return {
    id: row.id,
    status: row.status ?? '',
    type: row.type ?? '',
    title: decryptField(row.encrypted_title, dek),
    goal: decryptField(row.encrypted_goal, dek),
    overview: decryptField(row.encrypted_overview, dek),
    dueDate: formatDateOnly(row.due_date),
    createdAt: formatDateOnly(row.created_at) ?? '',
    updatedAt: formatDateOnly(row.updated_at)
  }
}

const SELECT_COLS =
  'id, user_id, status, type, encrypted_dek, encrypted_title, encrypted_goal, encrypted_overview, due_date, created_at, updated_at'

/** id로 프로젝트 조회 후 encrypted_title 복호화하여 타이틀 반환 */
export async function fetchProjectTitleById(projectId: string): Promise<string> {
  try {
    const client = getSupabase()
    const { data: row, error } = await client
      .from('user_data_project')
      .select('encrypted_dek, encrypted_title')
      .eq('id', projectId)
      .maybeSingle()

    if (error || !row) return ''
    const decrypted = decryptField(
      (row as { encrypted_title?: string | null }).encrypted_title ?? null,
      (row as { encrypted_dek?: string | null }).encrypted_dek ?? null
    )
    return decrypted
  } catch {
    return ''
  }
}

export async function fetchProjects(): Promise<{
  data: Project[]
  error: Error | null
}> {
  try {
    const userId = getUserId()
    const client = getSupabase()

    const { data: rows, error } = await client
      .from('user_data_project')
      .select(SELECT_COLS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (error) return { data: [], error }

    const rowList = (rows as DbProjectRow[] | null) ?? []
    const projects = rowList.map((row) => rowToProject(row))
    return { data: projects, error: null }
  } catch (e) {
    return {
      data: [],
      error: e instanceof Error ? e : new Error(String(e))
    }
  }
}
