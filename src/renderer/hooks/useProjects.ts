import { useState, useEffect, useCallback } from 'react'
import { fetchProjects, fetchProjectTitleById, rowToProject, type Project, type RealtimePayload, type DbProjectRow } from '../lib/projects'

/** projectIds에 해당하는 프로젝트 타이틀 조회 (업무카드 parent_project 표시용) */
export function useProjectTitles(projectIds: string[]) {
  const [titles, setTitles] = useState<Record<string, string>>({})

  useEffect(() => {
    const ids = [...new Set(projectIds)].filter(Boolean)
    if (ids.length === 0) return
    const load = async () => {
      const results: Record<string, string> = {}
      await Promise.all(
        ids.map(async (id) => {
          const title = await fetchProjectTitleById(id)
          if (title) results[id] = title
        })
      )
      setTitles((prev) => ({ ...prev, ...results }))
    }
    load()
  }, [projectIds.join(',')])

  return titles
}

export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { data, error: err } = await fetchProjects()
      if (err) setError(err)
      else setProjects(data)
    } catch (e) {
      setError(e instanceof Error ? e : new Error(String(e)))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const applyRealtimeChange = useCallback((payload: RealtimePayload<DbProjectRow>) => {
    const { eventType, new: rowNew, old: rowOld } = payload
    if (eventType === 'INSERT' && rowNew) {
      try {
        const project = rowToProject(rowNew)
        setProjects((prev) => [project, ...prev])
      } catch (e) {
      }
    } else if (eventType === 'UPDATE' && rowNew) {
      try {
        const project = rowToProject(rowNew)
        setProjects((prev) => prev.map((p) => (p.id === project.id ? project : p)))
      } catch (e) {
      }
    } else if (eventType === 'DELETE' && rowOld) {
      const id = (rowOld as DbProjectRow).id
      if (id) setProjects((prev) => prev.filter((p) => p.id !== id))
    }
  }, [])

  return { projects, loading, error, refetch: load, applyRealtimeChange }
}
