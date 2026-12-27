import { useAppState } from '../../contexts/HashStateContext'
import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { isRecord } from '../../lib/isRecord'
import type { AppHashState } from '../../lib/hashState'
import type { SavedFilterState } from '../../lib/view-filters'
import { deleteNamedFilterView, saveNamedFilterView, useViewFilterStore } from '../../stores/viewFilterStore'
import { SavedViewsMenu } from './SavedViewsMenu'

const VIEW = 'issue-filters'

// Preserve raw choices. Ready and Board can temporarily suppress the default status filter.
export function saveIssueFilters(filters: AppHashState['filters'] = {}): SavedFilterState {
  const { search, ...choices } = filters
  return {
    search: typeof search === 'string' ? search : undefined,
    choices: Object.fromEntries(Object.entries(choices).filter((entry): entry is [string, string[]] => Array.isArray(entry[1]))),
  }
}

export function restoreIssueFilters(saved: SavedFilterState): NonNullable<AppHashState['filters']> {
  const entries = isRecord(saved.choices) ? Object.entries(saved.choices) : []
  const filters = Object.fromEntries(entries.filter(([key, values]) =>
    key !== 'search' && Array.isArray(values) && values.every(value => typeof value === 'string')))
  return saved.search && typeof saved.search === 'string' ? { ...filters, search: saved.search } : filters
}

export function IssueViews({ project }: { project: string }) {
  const { state, setState } = useAppState()
  const savedViews = useViewFilterStore(store => store.savedViews[project]?.[VIEW]) ?? []
  return (
    <SavedViewsMenu
      hint={isWebCompanionBrowser()
        ? 'Search and filters stay in this browser profile after disconnect.'
        : 'Save search and filters for this project on this device.'}
      view={{
        savedViews,
        saveView: name => saveNamedFilterView(project, VIEW, name, saveIssueFilters(state.filters)),
        applyView: id => {
          const saved = savedViews.find(item => item.id === id)
          if (saved) setState({ filters: restoreIssueFilters(saved.state) })
        },
        deleteView: id => deleteNamedFilterView(project, VIEW, id),
      }}
    />
  )
}
