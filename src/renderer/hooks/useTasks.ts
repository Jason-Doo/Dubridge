import { useState, useEffect, useCallback, useRef } from 'react'
import { fetchTasks, fetchSubTasks, rowToTask, type Task, type TaskStatusFilter, type RealtimePayload, type DbTaskRow } from '../lib/tasks'

export function useTasks(options: {
  keyword?: string
  startDate?: Date | null
  endDate?: Date | null
  statusFilter?: TaskStatusFilter
  /** 프로젝트별 필터 */
  parentProjectId?: string | null
}) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const startStr = options.startDate
      ? `${options.startDate.getFullYear()}-${String(options.startDate.getMonth() + 1).padStart(2, '0')}-${String(options.startDate.getDate()).padStart(2, '0')}`
      : undefined
    const endStr = options.endDate
      ? `${options.endDate.getFullYear()}-${String(options.endDate.getMonth() + 1).padStart(2, '0')}-${String(options.endDate.getDate()).padStart(2, '0')}`
      : undefined

    try {
      const { data, error: err } = await fetchTasks({
        statusFilter: options.statusFilter,
        startDate: startStr,
        endDate: endStr,
        parentProjectId: options.parentProjectId
      })
      if (err) setError(err)
      else setTasks(data)
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)))
    } finally {
      setLoading(false)
    }
  }, [options.startDate, options.endDate, options.statusFilter, options.parentProjectId])

  useEffect(() => {
    load()
  }, [load])

  const filteredTasks = (() => {
    const k = (options.keyword ?? '').trim().toLowerCase()
    if (!k) return tasks
    return tasks.filter(
      (t) =>
        t.overview.toLowerCase().includes(k) ||
        t.title.toLowerCase().includes(k) ||
        t.client.toLowerCase().includes(k) ||
        t.category.toLowerCase().includes(k) ||
        t.channel.toLowerCase().includes(k) ||
        t.target.toLowerCase().includes(k) ||
        t.goal.toLowerCase().includes(k) ||
        t.item.toLowerCase().includes(k) ||
        t.description.toLowerCase().includes(k) ||
        t.status.toLowerCase().includes(k)
    )
  })()

  const matchesFilters = useCallback(
    (row: DbTaskRow): boolean => {
      if (row.parent_task != null && row.parent_task !== '') return false
      if (options.parentProjectId != null) {
        if (row.parent_project !== options.parentProjectId) return false
      }
      if (options.statusFilter && options.statusFilter !== 'all' && row.status !== options.statusFilter) return false
      const startStr = options.startDate
        ? `${options.startDate.getFullYear()}-${String(options.startDate.getMonth() + 1).padStart(2, '0')}-${String(options.startDate.getDate()).padStart(2, '0')}`
        : undefined
      const endStr = options.endDate
        ? `${options.endDate.getFullYear()}-${String(options.endDate.getMonth() + 1).padStart(2, '0')}-${String(options.endDate.getDate()).padStart(2, '0')}`
        : undefined
      if (startStr && row.created_at < `${startStr}T00:00:00`) return false
      if (endStr && row.created_at > `${endStr}T23:59:59`) return false
      return true
    },
    [options.startDate, options.endDate, options.statusFilter, options.parentProjectId]
  )

  const applyRealtimeChange = useCallback(
    (payload: RealtimePayload<DbTaskRow>) => {
      const { eventType, new: rowNew, old: rowOld } = payload
      if (eventType === 'INSERT' && rowNew) {
        if (!matchesFilters(rowNew)) return
        try {
          const task = rowToTask(rowNew as DbTaskRow)
          setTasks((prev) => {
            if (prev.some((t) => t.id === task.id)) return prev
            return [task, ...prev]
          })
        } catch (e) {
        }
      } else if (eventType === 'UPDATE' && rowNew) {
        const row = rowNew as DbTaskRow
        const matches = matchesFilters(row)
        try {
          const task = rowToTask(row)
          setTasks((prev) => {
            const idx = prev.findIndex((t) => t.id === task.id)
            if (matches) {
              if (idx >= 0) return prev.map((t) => (t.id === task.id ? task : t))
              return [task, ...prev]
            }
            if (idx >= 0) return prev.filter((t) => t.id !== task.id)
            return prev
          })
        } catch (e) {
          setTasks((prev) => prev.filter((t) => t.id !== row.id))
        }
      } else if (eventType === 'DELETE' && rowOld) {
        const id = (rowOld as DbTaskRow).id
        if (id) setTasks((prev) => prev.filter((t) => t.id !== id))
      }
    },
    [matchesFilters]
  )

  return { tasks: filteredTasks, loading, error, refetch: load, applyRealtimeChange }
}

/** 펼쳐진 업무 카드의 서브 업무 조회 (Realtime 동기화 포함) */
export function useSubTasks(parentTaskIds: string[]) {
  const [subTasksByParent, setSubTasksByParent] = useState<Record<string, Task[]>>({})
  const expandedSetRef = useRef<Set<string>>(new Set())
  expandedSetRef.current = new Set(parentTaskIds)

  useEffect(() => {
    if (parentTaskIds.length === 0) {
      setSubTasksByParent({})
      return
    }
    const load = async () => {
      const results: Record<string, Task[]> = {}
      await Promise.all(
        parentTaskIds.map(async (id) => {
          const { data } = await fetchSubTasks(id)
          if (data.length > 0) results[id] = data
        })
      )
      setSubTasksByParent(results)
    }
    load()
  }, [parentTaskIds.join(',')])

  useEffect(() => {
    const handler = (e: Event) => {
      const payload = (e as CustomEvent<RealtimePayload<DbTaskRow>>).detail
      if (!payload) return
      const { eventType, new: rowNew, old: rowOld } = payload
      const expanded = expandedSetRef.current

      if (eventType === 'INSERT' && rowNew) {
        const parentId = (rowNew as DbTaskRow).parent_task
        if (!parentId || !expanded.has(parentId)) return
        try {
          const task = rowToTask(rowNew as DbTaskRow)
          setSubTasksByParent((prev) => {
            const list = prev[parentId] ?? []
            if (list.some((t) => t.id === task.id)) return prev
            return { ...prev, [parentId]: [...list, task] }
          })
        } catch (err) {
        }
      } else if (eventType === 'UPDATE' && rowNew) {
        const rowOldTyped = rowOld as DbTaskRow | undefined
        const oldParentId = rowOldTyped?.parent_task
        const newParentId = (rowNew as DbTaskRow).parent_task
        const taskId = (rowNew as DbTaskRow).id
        if (!taskId) return
        try {
          const task = rowToTask(rowNew as DbTaskRow)
          setSubTasksByParent((prev) => {
            if (oldParentId !== newParentId) {
              const next = { ...prev }
              if (oldParentId && next[oldParentId]) {
                next[oldParentId] = next[oldParentId].filter((t) => t.id !== taskId)
              }
              if (newParentId && expanded.has(newParentId)) {
                const list = next[newParentId] ?? []
                const idx = list.findIndex((t) => t.id === taskId)
                if (idx >= 0) {
                  const arr = [...list]
                  arr[idx] = task
                  next[newParentId] = arr
                } else {
                  next[newParentId] = [...list, task]
                }
              }
              return next
            }
            if (!newParentId || !expanded.has(newParentId)) return prev
            const list = prev[newParentId]
            if (!list) return prev
            const idx = list.findIndex((t) => t.id === taskId)
            if (idx < 0) return prev
            const next = [...list]
            next[idx] = task
            return { ...prev, [newParentId]: next }
          })
        } catch (err) {
        }
      } else if (eventType === 'DELETE' && rowOld) {
        const id = (rowOld as DbTaskRow).id
        if (!id) return
        setSubTasksByParent((prev) => {
          let changed = false
          const next: Record<string, Task[]> = {}
          for (const [parentId, list] of Object.entries(prev)) {
            const filtered = list.filter((t) => t.id !== id)
            if (filtered.length !== list.length) changed = true
            next[parentId] = filtered
          }
          return changed ? next : prev
        })
      }
    }
    window.addEventListener('app:task-changed', handler)
    return () => window.removeEventListener('app:task-changed', handler)
  }, [])

  return subTasksByParent
}
