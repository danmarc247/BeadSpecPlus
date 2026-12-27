import { useMemo, useState } from 'react'
import { useActiveProject } from '../../hooks/useProject'
import type { IssueOrder } from './issueSort'
import { useTaskView } from '../../hooks/useTasks'
import { readyNote } from '../../lib/taskView'
import { useSelectedIds, useSelection } from '../../stores/selection'
import { areTabsAlone, useWorkspaceStore } from '../../stores/workspace'
import { onDemand } from '../onDemand'
import { useShortcut } from '../../hooks/useShortcut'
import { IssuesFrame } from './IssuesFrame'
import { TaskList } from './TaskList'

const BulkActionToolbar = onDemand(async () => (await import('./BulkActionToolbar')).BulkActionToolbar)

export function TaskListPanel() {
  return <ProjectList key={useActiveProject()} />
}

interface OrderProps {
  order: IssueOrder
  onSort: (order: IssueOrder) => void
}

function ProjectList() {
  const [order, onSort] = useState<IssueOrder>({ field: 'priority', descending: false })
  const view = useTaskView()
  return <IssuesFrame view={view} label="Issues"><SelectableTaskList view={view} order={order} onSort={onSort} /></IssuesFrame>
}

function SelectableTaskList({ view, ...sort }: OrderProps & { view: ReturnType<typeof useTaskView> }) {
  const selectedIds = useSelectedIds()
  const { mode, readyIssues, projectTasks, visible, runs, filters } = view
  const isHidden = useWorkspaceStore(areTabsAlone)

  const readyNotes = useMemo(() => {
    if (mode !== 'ready') return undefined
    const tasksById = new Map(projectTasks.map(t => [t.id, t]))
    return new Map(readyIssues.map(issue => [issue.task.id, readyNote(issue, tasksById)]))
  }, [mode, readyIssues, projectTasks])

  return (
    <>
      {selectedIds.size > 0 && <BulkActionToolbar visible={visible} />}
      <TaskList {...sort} tasks={visible} runs={runs} isSearching={Boolean(filters.search) || view.changedOnly} readyNotes={readyNotes} />
      <ClearSelectionOnEscape enabled={selectedIds.size > 0 && !isHidden} onClear={useSelection.getState().clear} />
    </>
  )
}

/** Mounted after the list, so Esc closes an open status menu before it clears the selection. */
function ClearSelectionOnEscape({ enabled, onClear }: { enabled: boolean; onClear: () => void }) {
  useShortcut('dismiss', onClear, enabled)
  return null
}
