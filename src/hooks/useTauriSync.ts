import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { collectChanges } from './changeCollector'
import { invalidateChangedTasks, isCurrentList } from './projectInvalidation'
import { refreshWorkspace } from './refreshWorkspace'
import { useLiveModeStore } from '../stores/liveModeStore'
import { getIssueRevision } from '../ipc'
import { isWebCompanionBrowser } from '../lib/ipcTransport'
import type { ProjectBackendStatus } from '../bindings'
import { issueListKey } from '../lib/issueCache'

interface TasksChangedPayload {
  project: string
  task_ids: string[]
}

/** Journal events and focus reconcile all issue-derived views in this workspace. */
export function useTauriSync(activeProject?: string) {
  const queryClient = useQueryClient()
  const lastRevisionRef = useRef<{ project: string; revision: number } | null>(null)

  useEffect(() => {
    let disposed = false
    const changes = activeProject ? collectChanges(found => invalidateChangedTasks(queryClient, activeProject, found)) : null
    const refresh = (project: string, ids: string[]) => {
      if (changes && project === activeProject) changes.add(ids)
      // Another project is not on screen. Its lists are loaded when it is opened again.
      else void invalidateChangedTasks(queryClient, project, { ids: new Set(ids), everything: ids.length === 0 }, 'mark')
    }
    const checkFocusRevision = async (project: string) => {
      try {
        const current = await getIssueRevision(project)
        if (disposed) return
        const lists = queryClient.getQueryCache().findAll({
          queryKey: issueListKey(project),
          predicate: query => query.state.data !== undefined || query.state.status === 'error',
        })
        const previous = lastRevisionRef.current
        const unchanged = lists.length
          ? lists.every(query => isCurrentList(query, current))
          : current > 0 && previous?.project === project && previous.revision === current
        lastRevisionRef.current = { project, revision: current }
        if (!unchanged) changes?.add([])
      } catch {
        if (!disposed) changes?.add([])
      }
    }
    const onFocus = () => { if (activeProject) void checkFocusRevision(activeProject) }
    // A tab can become visible without gaining focus. Coalesce paired events on resume.
    let resumeTimer: ReturnType<typeof setTimeout> | undefined
    const onResume = () => {
      clearTimeout(resumeTimer)
      if (!document.hidden && activeProject) {
        resumeTimer = setTimeout(() => {
          if (useLiveModeStore.getState().enabled) void refreshWorkspace(queryClient, 'resume')
          else onFocus()
        }, 50)
      }
    }
    const isBrowser = isWebCompanionBrowser()
    if (isBrowser) {
      window.addEventListener('focus', onResume)
      document.addEventListener('visibilitychange', onResume)
    }
    const listeners = isBrowser ? [] : [
      listen<TasksChangedPayload>('tasks_changed', event =>
        refresh(event.payload.project, event.payload.task_ids ?? []),
      ),
      listen<{ project: string }>('task_list_changed', event => refresh(event.payload.project, [])),
      listen<ProjectBackendStatus>('project_backend_status_changed', event => {
        queryClient.setQueryData(['project-backend-status', event.payload.project_path], event.payload)
      }),
      getCurrentWindow().onFocusChanged(event => { if (event.payload) onFocus() }),
    ]
    listeners.forEach(listener => { listener.catch(() => {}) })
    return () => {
      disposed = true
      clearTimeout(resumeTimer)
      const missed = changes?.stop()
      if (missed && activeProject) void invalidateChangedTasks(queryClient, activeProject, missed, 'mark')
      window.removeEventListener('focus', onResume)
      document.removeEventListener('visibilitychange', onResume)
      listeners.forEach(listener => { void listener.then(unlisten => unlisten()).catch(() => {}) })
    }
  }, [queryClient, activeProject])
}
