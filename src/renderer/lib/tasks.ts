import { getSupabase } from './supabase'
import { decryptWithEnvelope } from './crypto'

const USER_ID = import.meta.env.VITE_USER_ID as string | undefined

/** DB 저장 값 */
export const TASK_STATUS = {
  TODO: 'todo',
  DONE: 'done',
  IN_PROGRESS: 'in_progress',
  REVIEWING: 'reviewing',
  CANCELED: 'canceled',
} as const

export type TaskStatusValue = (typeof TASK_STATUS)[keyof typeof TASK_STATUS]

/** 한글 표시 레이블 */
export const TASK_STATUS_LABEL: Record<TaskStatusValue, string> = {
  [TASK_STATUS.TODO]: '처리필요',
  [TASK_STATUS.DONE]: '완료',
  [TASK_STATUS.IN_PROGRESS]: '처리중',
  [TASK_STATUS.REVIEWING]: '검토중',
  [TASK_STATUS.CANCELED]: '취소됨',
}

/** DB 값 → 한글 */
export function getStatusLabel(status: string): string {
  return TASK_STATUS_LABEL[status as TaskStatusValue] ?? status
}

export interface DbTaskRow {
  id: string
  user_id: string
  status: string | null
  parent_project?: string | null
  parent_task?: string | null
  encrypted_dek: string
  encrypted_overview?: string | null
  encrypted_client?: string | null
  encrypted_category?: string | null
  encrypted_title?: string | null
  encrypted_channel?: string | null
  encrypted_target?: string | null
  encrypted_goal?: string | null
  encrypted_item?: string | null
  encrypted_description?: string | null
  created_at: string
  remind_at?: string | null
  updated_at?: string | null
}

export interface Task {
  id: string
  status: string
  overview: string
  client: string
  category: string
  title: string
  channel: string
  target: string
  goal: string
  item: string
  description: string
  createdAt: string
  remindAt: string | null
  updatedAt: string | null
  parentProject?: string | null
}

/** encrypted_dek(마스터키로 암호화된 DEK)로 봉투 복호화 */
function decryptField(
  encrypted: string | null,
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

function formatDateOnly(iso: string | null): string {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  } catch {
    return iso ?? ''
  }
}

export function getUserId(): string {
  return USER_ID || 'a4ff5a42-3805-4ba9-9176-73b2900bc76e'
}

export function rowToTask(row: DbTaskRow): Task {
  const dek = row.encrypted_dek
  return {
    id: row.id,
    status: row.status ?? '',
    overview: decryptField(row.encrypted_overview ?? null, dek ?? null, 'overview'),
    client: decryptField(row.encrypted_client ?? null, dek ?? null, 'client'),
    category: decryptField(row.encrypted_category ?? null, dek ?? null, 'category'),
    title: decryptField(row.encrypted_title ?? null, dek ?? null, 'title'),
    channel: decryptField(row.encrypted_channel ?? null, dek ?? null, 'channel'),
    target: decryptField(row.encrypted_target ?? null, dek ?? null, 'target'),
    goal: decryptField(row.encrypted_goal ?? null, dek ?? null, 'goal'),
    item: decryptField(row.encrypted_item ?? null, dek ?? null, 'item'),
    description: decryptField(row.encrypted_description ?? null, dek ?? null, 'description'),
    createdAt: formatDateOnly(row.created_at),
    remindAt: row.remind_at ? formatDateOnly(row.remind_at) : null,
    updatedAt: row.updated_at ? formatDateOnly(row.updated_at) : null,
    parentProject: row.parent_project ?? null,
  }
}

export type TaskStatusFilter = 'all' | string

const SELECT_COLS =
  'id, user_id, status, parent_project, parent_task, encrypted_dek, encrypted_overview, encrypted_client, encrypted_category, encrypted_title, encrypted_channel, encrypted_target, encrypted_goal, encrypted_item, encrypted_description, created_at, remind_at, updated_at'

export interface FetchTasksOptions {
  statusFilter?: TaskStatusFilter
  startDate?: string
  endDate?: string
  /** 프로젝트별 필터: 특정 프로젝트 선택 시 parent_project = id, 미선택(undefined/null)이면 모든 업무 */
  parentProjectId?: string | null
}

export async function fetchTasks(
  options: FetchTasksOptions = {}
): Promise<{ data: Task[]; error: Error | null }> {
  try {
    const userId = getUserId()
    const client = getSupabase()

    let query = client
      .from('user_data_task')
      .select(SELECT_COLS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (options.statusFilter && options.statusFilter !== 'all') {
      query = query.eq('status', options.statusFilter)
    }

    if (options.startDate) {
      query = query.gte('created_at', `${options.startDate}T00:00:00`)
    }
    if (options.endDate) {
      query = query.lte('created_at', `${options.endDate}T23:59:59`)
    }

    if (options.parentProjectId) {
      query = query.eq('parent_project', options.parentProjectId)
    }

    // 상위 업무만 조회 (parent_task가 null인 경우)
    query = query.is('parent_task', null)

    const { data: rows, error } = await query

    if (error) return { data: [], error }

    const rowList = (rows as DbTaskRow[] | null) ?? []
    const tasks = rowList.map((row) => rowToTask(row))
    return { data: tasks, error: null }
  } catch (e) {
    return {
      data: [],
      error: e instanceof Error ? e : new Error(String(e))
    }
  }
}

/** parent_task = parentTaskId 인 서브 업무 조회 */
export async function fetchSubTasks(parentTaskId: string): Promise<{ data: Task[]; error: Error | null }> {
  try {
    const userId = getUserId()
    const client = getSupabase()

    const { data: rows, error } = await client
      .from('user_data_task')
      .select(SELECT_COLS)
      .eq('user_id', userId)
      .eq('parent_task', parentTaskId)
      .order('created_at', { ascending: true })

    if (error) return { data: [], error }

    const rowList = (rows as DbTaskRow[] | null) ?? []
    const tasks = rowList.map((row) => rowToTask(row))
    return { data: tasks, error: null }
  } catch (e) {
    return {
      data: [],
      error: e instanceof Error ? e : new Error(String(e))
    }
  }
}

const REALTIME_CONFIG = {
  schema: 'public',
  table: 'user_data_task'
} as const

export type RealtimePayload<T> = { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new?: T; old?: T }

export interface SubscribeToTaskChangesOptions {
  onInsert?: (payload: RealtimePayload<DbTaskRow>) => void
  onUpdate?: (payload: RealtimePayload<DbTaskRow>) => void
  onDelete?: (payload: RealtimePayload<DbTaskRow>) => void
  onAnyChange?: (payload: RealtimePayload<DbTaskRow>) => void
}

const TASK_REALTIME_NO_FILTER =
  import.meta.env.DEV && (import.meta.env.VITE_TASK_REALTIME_DEBUG_NO_FILTER === '1' || import.meta.env.VITE_TASK_REALTIME_DEBUG_NO_FILTER === 'true')

/** user_data_task INSERT/UPDATE/DELETE Realtime 구독 (등록 시 알림 + 변경 시 카드 새로고침) */
export function subscribeToTaskChanges(
  options: SubscribeToTaskChangesOptions | (() => void)
): () => void {
  const opts: SubscribeToTaskChangesOptions =
    typeof options === 'function' ? { onAnyChange: options } : options
  const userId = getUserId()
  const client = getSupabase()
  const channelName = `user_data_task:${userId}`
  const filter = `user_id=eq.${userId}`
  const useFilter = !TASK_REALTIME_NO_FILTER
  const subConfig = {
    event: 'INSERT' as const,
    schema: REALTIME_CONFIG.schema,
    table: REALTIME_CONFIG.table,
    ...(useFilter && { filter }),
  }

  const toPayload = (event: 'INSERT' | 'UPDATE' | 'DELETE', p: { new?: Record<string, unknown>; old?: Record<string, unknown> }): RealtimePayload<DbTaskRow> => ({
    eventType: event,
    new: p.new as DbTaskRow | undefined,
    old: p.old as DbTaskRow | undefined
  })

  const channel = client
    .channel(channelName)
    .on(
      'postgres_changes',
      subConfig,
      (p) => {
        const payload = toPayload('INSERT', p)
        if (TASK_REALTIME_NO_FILTER) {
          const rowUserId = (payload.new as { user_id?: string })?.user_id
          if (rowUserId !== userId) return
        }
        opts.onInsert?.(payload)
        opts.onAnyChange?.(payload)
      }
    )
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: REALTIME_CONFIG.schema, table: REALTIME_CONFIG.table, filter },
      (p) => {
        const payload = toPayload('UPDATE', p)
        opts.onUpdate?.(payload)
        opts.onAnyChange?.(payload)
      }
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: REALTIME_CONFIG.schema, table: REALTIME_CONFIG.table, filter },
      (p) => {
        const payload = toPayload('DELETE', p)
        opts.onDelete?.(payload)
        opts.onAnyChange?.(payload)
      }
    )
    .subscribe((status, err) => {
      if (status === 'CHANNEL_ERROR' && err) {
        // Realtime 구독 오류: user_data_task를 supabase_realtime publication에 추가했는지 확인
      }
    })

  return () => client.removeChannel(channel)
}

/** @deprecated subscribeToTaskChanges 사용 */
export function subscribeToNewTasks(onInsert: (payload?: RealtimePayload<DbTaskRow>) => void): () => void {
  return subscribeToTaskChanges({ onInsert: onInsert as (p: RealtimePayload<DbTaskRow>) => void, onAnyChange: onInsert as (p: RealtimePayload<DbTaskRow>) => void })
}
