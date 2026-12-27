import { useEffect, useRef } from 'react'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import { DEFAULT_FILTERS, decodeHash, encodeHash, type AppHashState } from '../lib/hashState'
import { isWebCompanionBrowser } from '../lib/ipcTransport'
import { activeTabForHash, areTabsAlone, useWorkspaceStore } from '../stores/workspace'
import { seedFromHash } from '../stores/workspacePersist'
import { useProjectStore } from './useProject'

export type { AppHashState, OpenSpecState } from '../lib/hashState'

/** WebKit refuses more than 100 address changes in a few seconds, as when an arrow key is held or typing fast. */
const FOLLOW_TAB_MS = 150
const SEARCH_HASH_MS = 250

function visibleTab() {
  const workspace = useWorkspaceStore.getState()
  if (isWebCompanionBrowser() && workspace.isNarrow && !areTabsAlone(workspace)) return null
  return activeTabForHash(workspace)
}

// Keep the project identity out of the URL. Scope list filters and plan selections
// as well as phone detail entries to the project that created them.
function historyEntry(taskId: string | null) {
  const project = useProjectStore.getState().activeProjectId
  if (!project || !isWebCompanionBrowser()) return null
  return taskId && useWorkspaceStore.getState().isNarrow
    ? { viewProject: project, detailProject: project } : { viewProject: project }
}

function replaceHash(state: AppHashState, taskId: string | null) {
  window.history.replaceState(historyEntry(taskId), '', '#' + encodeHash(state, taskId))
}

function withoutSearch(state: AppHashState): AppHashState {
  if (!state.filters || !('search' in state.filters)) return state
  const { search: _omit, ...rest } = state.filters
  return { ...state, filters: rest }
}

export type HashStore = StoreApi<AppHashState>

function readHash(): AppHashState {
  const hash = window.location.hash
  if (!hash || hash === '#') return { filters: DEFAULT_FILTERS }
  return decodeHash(hash).state
}

export const createHashStore = (initial: AppHashState = readHash()): HashStore => createStore(() => initial)

/** Keeps the address and the view state in step. */
export function useHashSync(store: HashStore) {
  const state = useStore(store)
  const projectId = useProjectStore(s => s.activeProjectId)
  const lastSearchReplaceAt = useRef(0)

  // View state → URL. Non-search navigation pushes a history entry; search-only edits
  // use throttled/debounced replaceState (never pushState) to prevent history spam and
  // stay well below WebKit's 100-calls/30s SecurityError threshold.
  useEffect(() => {
    const taskId = visibleTab()
    const current = decodeHash(window.location.hash)
    // Associate the initial link with the first connected project without leaving
    // an unowned copy of its filters or selected spec behind in history.
    if (!window.location.hash || (projectId && isWebCompanionBrowser() && !window.history.state?.viewProject)) {
      replaceHash(state, taskId)
      return
    }
    if (encodeHash(current.state) !== encodeHash(state)) {
      if (encodeHash(withoutSearch(current.state)) === encodeHash(withoutSearch(state))) {
        const elapsed = Date.now() - lastSearchReplaceAt.current
        if (elapsed >= SEARCH_HASH_MS) {
          lastSearchReplaceAt.current = Date.now()
          replaceHash(state, taskId)
          return
        }
        const timer = setTimeout(() => {
          lastSearchReplaceAt.current = Date.now()
          const id = visibleTab()
          if (window.location.hash !== '#' + encodeHash(state, id)) replaceHash(state, id)
        }, SEARCH_HASH_MS - elapsed)
        return () => clearTimeout(timer)
      }
      window.history.pushState(historyEntry(taskId), '', '#' + encodeHash(state, taskId))
    } else if (current.taskId !== taskId ||
      (projectId && isWebCompanionBrowser() && window.history.state?.viewProject !== projectId)) {
      replaceHash(state, taskId)
    }
  }, [state, projectId])

  // On phones the detail takes the place of the list. Give that transition
  // one history entry, then keep following the active tab within it.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const follow = () => {
      timer = undefined
      const taskId = visibleTab()
      const current = decodeHash(window.location.hash)
      if (current.taskId !== taskId) replaceHash(current.state, taskId)
    }
    const unsubscribe = useWorkspaceStore.subscribe((next, prev) => {
      if (next.isNarrow && prev.isNarrow && next.side !== prev.side && isWebCompanionBrowser()) {
        const { state, taskId } = decodeHash(window.location.hash)
        const id = visibleTab()
        const entry = historyEntry(id)
        const latest = store.getState()
        if (encodeHash(latest) !== encodeHash(state)) {
          // A fast tap can beat the trailing search update. Save the list before
          // pushing details. Leave project and view transitions to the view effect.
          if (taskId || !entry?.detailProject || window.history.state?.viewProject !== entry.viewProject ||
            encodeHash(withoutSearch(latest)) !== encodeHash(withoutSearch(state))) return
          replaceHash(latest, null)
        }
        if (!taskId && entry?.detailProject) {
          window.history.pushState(entry, '', '#' + encodeHash(latest, id))
          return
        }
        if (!id && taskId) replaceHash(state, null)
      }
      timer ??= setTimeout(follow, FOLLOW_TAB_MS)
    })
    return () => { unsubscribe(); clearTimeout(timer) }
  }, [store])

  // Browser back/forward
  useEffect(() => {
    const handler = (event: PopStateEvent) => {
      const project = useProjectStore.getState().activeProjectId
      const owner = event.state?.viewProject ?? event.state?.detailProject
      if (isWebCompanionBrowser() && owner && owner !== project) {
        replaceHash(store.getState(), visibleTab())
        return
      }
      const { state, taskId } = decodeHash(window.location.hash)
      store.setState(state, true)
      const workspace = useWorkspaceStore.getState()
      if (!workspace.isNarrow || !isWebCompanionBrowser()) return
      if (taskId && project && event.state?.detailProject === project) seedFromHash(taskId)
      else workspace.showList()
    }
    window.addEventListener('popstate', handler)
    return () => window.removeEventListener('popstate', handler)
  }, [store])
}
