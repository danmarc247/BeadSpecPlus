import type { QueryClient } from '@tanstack/react-query'
import { getIssueRevision } from '../ipc'
import { useLiveModeStore } from '../stores/liveModeStore'
import { refreshProjectData } from './projectInvalidation'
import { useProjectStore } from './useProject'

interface Refresh {
  project: string | null
  done: Promise<void>
  again: boolean
  scope: 'project' | 'workspace'
}

const pending = new WeakMap<QueryClient, Refresh>()

export function isRefreshingWorkspace(client: QueryClient, project: string) {
  return pending.get(client)?.project === project
}

/** Discard a pending revision check when its browser session ends or the server restarts. */
export function forgetRefresh(client: QueryClient) {
  pending.delete(client)
}

/** Manual refreshes and Live mode resumes share one check. An event during a check can represent a later write. */
export function refreshWorkspace(client: QueryClient, source: 'manual' | 'event' | 'resume' = 'manual'): Promise<void> {
  const { activeProject: project, capabilities } = useProjectStore.getState()
  const current = pending.get(client)
  if (current && current.project === project) {
    // A manual refresh must include permissions even when it joins a Live mode probe.
    if (source !== 'resume') current.scope = 'workspace'
    if (source === 'event') current.again = true
    return current.done
  }

  const run: Refresh = {
    project, again: false, done: Promise.resolve(),
    scope: source === 'resume' ? 'project' : 'workspace',
  }
  pending.set(client, run)
  const active = () => pending.get(client) === run && useProjectStore.getState().activeProject === project
  const refresh = async () => {
    do {
      run.again = false
      if (project) {
        const revision = capabilities?.has_beads === false ? 0 : await getIssueRevision(project).catch(() => 0)
        if (!active()) return
        const scope = run.scope
        await refreshProjectData(client, project, revision, scope)
        // A manual request that arrived during project invalidation still needs the wider refresh.
        if (scope !== run.scope) run.again = true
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
