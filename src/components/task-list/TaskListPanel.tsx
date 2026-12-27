import { useMemo, useState } from 'react'
import type { IssueOrder } from './issueSort'
import { useTaskView } from '../../hooks/useTasks'
import { readyNote } from '../../lib/taskView'
import { useSelectedIds, useSelection } from '../../stores/selection'
import { areTabsAlone, useWorkspaceStore } from '../../stores/workspace'
import { useShortcut } from '../../hooks/useShortcut'
import { IssuesFrame } from './IssuesFrame'
import { TaskList } from './TaskList'

interface OrderProps {
  order: IssueOrder
  onSort: (order: IssueOrder) => void
}

export function TaskListPanel() {
  const [order, onSort] = useState<IssueOrder>({ field: 'priority', descending: false })
  const view = useTaskView()
  const selectedIds = useSelectedIds()
  const isHidden = useWorkspaceStore(areTabsAlone)
  return (
    <>
      <IssuesFrame view={view} label="Issues">
        <SelectableTaskList view={view} order={order} onSort={onSort} />
      </IssuesFrame>
      {/* The list mounts after loading and after empty searches. Register its Escape handler first. */}
      <ClearSelectionOnEscape key={view.listState} enabled={selectedIds.size > 0 && !isHidden} onClear={useSelection.getState().clear} />
    </>
  )
}

function SelectableTaskList({ view, ...sort }: OrderProps & { view: ReturnType<typeof useTaskView> }) {
  const { mode, readyIssues, projectTasks, visible, runs, filters } = view

  const readyNotes = useMemo(() => {
    if (mode !== 'ready') return undefined
    const tasksById = new Map(projectTasks.map(t => [t.id, t]))
    // Only the issues with something to say, so that the list knows which rows are taller.
    return new Map(readyIssues.flatMap(issue => {
      const note = readyNote(issue, tasksById)
      return note.text || note.unblockedBy.length > 0 || note.unblocks.length > 0 ? [[issue.task.id, note] as const] : []
    }))
  }, [mode, readyIssues, projectTasks])

  return <TaskList {...sort} tasks={visible} runs={runs} isSearching={Boolean(filters.search) || view.changedOnly} readyNotes={readyNotes} />
}

/** Mounted after the list, so Esc closes an open status menu before it clears the selection. */
function ClearSelectionOnEscape({ enabled, onClear }: { enabled: boolean; onClear: () => void }) {
  useShortcut('dismiss', onClear, enabled)
  return null
}
