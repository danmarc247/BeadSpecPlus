import { useEffect, type ReactNode } from 'react'
import { useActiveProject } from '../../hooks/useProject'
import type { useTaskView } from '../../hooks/useTasks'
import { useUnseenIssues } from '../../hooks/useUnseen'
import { useChangedOnly } from '../../stores/changedOnly'
import { useSelectedIds } from '../../stores/selection'
import { onDemand } from '../onDemand'
import { areTabsAlone, useWorkspaceStore } from '../../stores/workspace'
import { FilterBar } from '../filters/FilterBar'
import { WorkModeBar } from '../filters/WorkModeBar'
import { useShortcut } from '../../hooks/useShortcut'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { TaskListSkeleton } from '../ui/Skeleton'

const BulkActionToolbar = onDemand(async () => (await import('./BulkActionToolbar')).BulkActionToolbar)
// Most starts list issues, so these are not in the first load.
const HiddenIssue = onDemand(async () => (await import('./ListPlaceholder')).HiddenIssue)
const ListPlaceholder = onDemand(async () => (await import('./ListPlaceholder')).ListPlaceholder)

type View = ReturnType<typeof useTaskView>

interface IssuesFrameProps {
  view: View
  label: string
  columnsMenu?: ReactNode
  /** What is shown while there are issues. */
  children: ReactNode
}

/** The filters above the issues, and what stands in their place while there are none. */
export function IssuesFrame({ view, label, columnsMenu, children }: IssuesFrameProps) {
  useKeepChanged(view.changedOnly)
  const showFilters = !['no-project', 'loading', 'error'].includes(view.listState)

  const selected = useSelectedIds()
  const exact = showFilters ? view.hiddenMatch : null

  useShortcut('focusSearch', () => {
    const focus = () => document.getElementById('filter-search')?.focus()
    const workspace = useWorkspaceStore.getState()
    if (!areTabsAlone(workspace)) return focus()
    workspace.showList()
    requestAnimationFrame(focus)
  }, showFilters)

  return (
    <section aria-label={label} className="h-full flex flex-col overflow-hidden">
      {showFilters && <WorkModeBar />}
      {showFilters && <FilterBar view={view} columnsMenu={columnsMenu} />}
      {showFilters && view.error !== null && (
        <div role="alert" className="flex flex-shrink-0 items-center gap-2 border-b border-(--color-border) px-3 py-2 text-xs text-(--color-fg-muted)">
          <Icon name="CircleAlert" size="sm" className="flex-shrink-0 text-(--color-danger)" />
          <span className="min-w-0 flex-1 truncate" title={String(view.error)}>
            Could not refresh. This is the last loaded list.
          </span>
          <Button variant="link" size="xs" onClick={view.retry} className="h-auto p-0">Try again</Button>
        </div>
      )}
      {showFilters && selected.size > 0 && <BulkActionToolbar visible={view.visible} />}
      {exact && <HiddenIssue match={exact} />}
      {view.listState === 'list'
        ? children
        : !exact && (
          <div className="flex-1 overflow-y-auto">
            {view.listState === 'loading'
              ? <div role="status" aria-label="Loading issues"><TaskListSkeleton /></div>
              : <ListPlaceholder state={view.listState} view={view} />}
          </div>
        )}
    </section>
  )
}

/** While the list is limited to changed issues, new changes join it and seen ones stay. */
function useKeepChanged(changedOnly: boolean) {
  const project = useActiveProject()
  const { byId, isKnown } = useUnseenIssues()
  useEffect(() => {
    const { keep, reset } = useChangedOnly.getState()
    if (!changedOnly) reset()
    else if (project && isKnown) keep(project, byId.keys())
  }, [changedOnly, project, byId, isKnown])
}
