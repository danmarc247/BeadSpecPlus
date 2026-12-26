import type { QueryClient } from '@tanstack/react-query'
import { getIssueRevision } from '../ipc'
import { useLiveModeStore } from '../stores/liveModeStore'
import { refreshProjectData } from './projectInvalidation'
import { useProjectStore } from './useProject'

interface Refresh {
  project: string | null
  done: Promise<void>
  again: boolean
}

const pending = new WeakMap<QueryClient, Refresh>()

export function isRefreshingWorkspace(client: QueryClient, project: string) {
  return pending.get(client)?.project === project
}

/** Discard a pending revision check when its browser session ends or the server restarts. */
export function forgetRefresh(client: QueryClient) {
  pending.delete(client)
}

/** All manual entry points share one check. An event during a check can represent a later write. */
export function refreshWorkspace(client: QueryClient, source: 'manual' | 'event' = 'manual'): Promise<void> {
  const { activeProject: project, capabilities } = useProjectStore.getState()
  const current = pending.get(client)
  if (current && current.project === project) {
    if (source === 'event') current.again = true
    return current.done
  }

  const run: Refresh = { project, again: false, done: Promise.resolve() }
  pending.set(client, run)
  const active = () => pending.get(client) === run && useProjectStore.getState().activeProject === project
  const refresh = async () => {
    do {
      run.again = false
      if (project && capabilities?.has_beads !== false) {
        const revision = await getIssueRevision(project).catch(() => 0)
        if (!active()) return
        await refreshProjectData(client, project, revision, 'workspace')
      } else {
        await client.invalidateQueries()
      }
    } while (active() && run.again)
    if (active()) useLiveModeStore.getState().markSynced()
  }
  run.done = refresh().finally(() => {
    if (pending.get(client) === run) pending.delete(client)
  })
  return run.done
}
