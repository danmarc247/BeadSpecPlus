import type { useTaskView } from '../../hooks/useTasks'
import { useSetAppState } from '../../contexts/HashStateContext'
import { useSettings } from '../../contexts/SettingsContext'
import { useOpenTask } from '../../hooks/useOpenTask'
import { useActiveProject, useProjectStore } from '../../hooks/useProject'
import { useIsIssueViewOnly } from '../../hooks/useProjectPermission'
import { hasActiveFilters } from '../../lib/filterParser'
import { viewOnlyExplanation } from '../../lib/projectGovernance'
import { formatCombo, isMac } from '../../lib/shortcuts'
import { statusLabel } from '../../lib/status'
import type { ListState } from '../../lib/taskView'
import { openNewIssue } from '../../stores/newIssue'
import { openSettingsPage } from '../settings/SettingsDialog'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { ErrorState } from '../ui/ErrorState'
import { Icon } from '../ui/Icon'

type View = ReturnType<typeof useTaskView>

/** The issue whose ID was typed, when the list leaves it out. */
export function HiddenIssue({ match: { task, reason } }: { match: NonNullable<View['hiddenMatch']> }) {
  const { openTask } = useOpenTask()
  return (
    <section aria-label="Exact ID match" className="shrink-0 border-y border-(--color-border) bg-(--color-surface-hi) px-3 py-3">
      <p role="status" className="text-xs text-(--color-fg-muted) [overflow-wrap:anywhere]">{reason}</p>
      <div className="mt-2 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-(--color-fg-muted) [overflow-wrap:anywhere]">
            <span className="font-mono">{task.id}</span> · {statusLabel(task.status)}
          </p>
          <p className="line-clamp-2 text-sm [overflow-wrap:anywhere]" title={task.title}>{task.title}</p>
        </div>
        <Button variant="secondary" size="sm" className="shrink-0 max-sm:min-h-(--target-touch)" aria-label={`Open issue ${task.id}`}
          onClick={() => openTask(task.id)}>Open issue</Button>
      </div>
    </section>
  )
}

/** What stands in place of the issues while there are none to list. */
export function ListPlaceholder({ state, view }: { state: Exclude<ListState, 'list' | 'loading'>; view: View }) {
  const setState = useSetAppState()
  const { settings } = useSettings()
  const setSwitcherOpen = useProjectStore(s => s.setSwitcherOpen)
  const project = useActiveProject()
  const isViewOnly = useIsIssueViewOnly(project)

  switch (state) {
    case 'no-project':
      return (
        <EmptyState
          icon={<Icon name="FolderOpen" size="sm" />}
          title="No project open"
          description="Open a folder that uses Beads to see its issues."
          action={<Button variant="secondary" size="sm" onClick={() => setSwitcherOpen(true)}>Choose a project</Button>}
        />
      )
    case 'error':
      return (
        <ErrorState
          title="Could not load issues"
          description={String(view.error)}
          retry={view.retry}
          action={<Button variant="ghost" size="sm" onClick={() => setState({ view: 'health', healthTab: 'checks' })}>Open Health</Button>}
        />
      )
    case 'empty-project':
      return (
        <EmptyState
          icon={<Icon name="Inbox" size="sm" />}
          title="No issues yet"
          description={isViewOnly
            ? viewOnlyExplanation()
            : `Add the first one here, or from anywhere with ${formatCombo(settings.quickCaptureShortcut, isMac())}.`}
          action={(
            <Button
              variant="primary"
              size="sm"
              disabled={isViewOnly}
              title={isViewOnly ? viewOnlyExplanation() : undefined}
              onClick={() => openNewIssue(project)}
            >
              New issue
            </Button>
          )}
        />
      )
    case 'all-finished':
      return (
        <EmptyState
          icon={<Icon name="CircleCheck" size="sm" />}
          title="Everything is finished"
          description={view.mode === 'focus' ? 'Every issue assigned to you is closed.' : 'Every issue in this project is closed.'}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setState({ ...(view.mode === 'ready' && { view: 'all' as const }), filters: { status: ['closed'] } })}
            >
              Show closed issues
            </Button>
          }
        />
      )
    case 'nothing-ready':
      return (
        <EmptyState
          icon={<Icon name="CircleCheck" size="sm" />}
          title="Nothing is ready to start"
          description="Every open issue is blocked, deferred or already in progress."
          action={<Button variant="secondary" size="sm" onClick={() => setState({ view: 'all' })}>Show all issues</Button>}
        />
      )
    case 'nothing-assigned':
      return (
        <EmptyState
          icon={<Icon name="User" size="sm" />}
          title={settings.actor.trim() ? `Nothing is assigned to ${settings.actor}` : 'Your name is not set'}
          description="Focus lists the issues assigned to the name in Settings."
          action={<Button variant="secondary" size="sm" onClick={() => openSettingsPage('view', 'Your name')}>Set your name</Button>}
        />
      )
    case 'nothing-changed':
      return (
        <EmptyState
          icon={<Icon name="CircleCheck" size="sm" />}
          title="Nothing changed"
          description="No issue of this list changed since you last looked at it."
          action={<Button variant="secondary" size="sm" onClick={() => setState({ changedOnly: undefined })}>Show all issues</Button>}
        />
      )
    case 'no-match':
      if (view.hiddenByFilters > 0) return (
        <EmptyState
          icon={<Icon name="Search" size="sm" />}
          title="Hidden by your filters"
          description={`${view.hiddenByFilters === 1 ? '1 issue fits' : `${view.hiddenByFilters.toLocaleString('en-GB')} issues fit`} your search, but not the other filters.`}
          action={<Button variant="secondary" size="sm" onClick={() => setState({ filters: { search: view.filters.search ?? '' } })}>{view.hiddenByFilters === 1 ? 'Show it' : 'Show them'}</Button>}
        />
      )
      return (
        <EmptyState
          icon={<Icon name="Search" size="sm" />}
          title="No matching issues"
          description={view.hiddenByScope > 0
            ? `Workspace scope hides ${view.hiddenByScope} that would match.`
            : 'Nothing here fits the current filters.'}
          action={view.hiddenByScope > 0
            ? <Button variant="secondary" size="sm" onClick={() => setState({ workspaceScope: 'off' })}>Show all</Button>
            : hasActiveFilters(view.filters) && (
              <Button variant="secondary" size="sm" onClick={() => setState({ filters: {} })}>Clear filters</Button>
            )}
        />
      )
  }
}
