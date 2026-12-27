import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useIssueChanges } from '../../hooks/useIssueChanges'
import { useOpenTask } from '../../hooks/useOpenTask'
import { useIsViewOnly } from '../../hooks/useProjectPermission'
import { useTasks } from '../../hooks/useTasks'
import { listMergedOrphans } from '../../ipc'
import { statusChange } from '../../lib/actions/issueActions'
import { countIssues } from '../../lib/issueChanges'
import { viewOnlyExplanation } from '../../lib/projectGovernance'
import { visibleText } from '../../lib/visibleText'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'

/** Open issues that commits mention (`bd orphans`), with a way to close the finished ones. */
export function OrphansPanel({ project }: { project: string }) {
  const { openTask } = useOpenTask()
  const isViewOnly = useIsViewOnly(project)
  const { review } = useIssueChanges()
  const { data } = useQuery({
    queryKey: ['merged-orphans', project],
    queryFn: () => listMergedOrphans(project),
    staleTime: 30_000,
  })
  const { allTasks } = useTasks(!!data?.length)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())

  const issues = useMemo(() => new Map(allTasks.map(task => [task.id, task])), [allTasks])
  // The search in the history can be older than the list of issues.
  const orphans = (data ?? []).filter(({ id }) => issues.get(id)?.status !== 'closed')
  const selectable = orphans.flatMap(({ id }) => issues.get(id) ?? [])
  const chosen = selectable.filter(({ id }) => selected.has(id))
  const allSelected = selectable.length > 0 && chosen.length === selectable.length

  const toggleOne = (id: string) => setSelected(before => {
    const next = new Set(before)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(selectable.map(({ id }) => id)))

  if (orphans.length === 0) return null

  return (
    <section aria-label="Merged orphans" data-testid="orphans-panel">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-(--color-fg)">Merged orphans</h3>
        {orphans.length > 1 && (
          <Button variant="ghost" size="xs" onClick={toggleAll} disabled={isViewOnly || selectable.length === 0}>
            {allSelected ? 'Clear selection' : 'Select all'}
          </Button>
        )}
      </div>
      <div className="rounded-lg border border-transparent bg-(--color-surface) p-4 shadow-(--shadow-panel)">
        <p className="mb-3 text-xs text-(--color-fg-muted)">
          These open issues are referenced in git commits. Select any finished issues to close them.
        </p>
        <ul className="divide-y divide-(--color-border)">
          {orphans.map(orphan => {
            const isChecked = selected.has(orphan.id)
            return (
              <li key={orphan.id} className="flex items-start gap-3 py-2">
                <input
                  type="checkbox"
                  aria-label={`Select ${orphan.id}`}
                  checked={isChecked}
                  disabled={isViewOnly || !issues.has(orphan.id)}
                  onChange={() => toggleOne(orphan.id)}
                  className="mt-1 size-4 shrink-0 rounded-sm accent-(--color-accent)"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <Button
                      variant="link"
                      size="xs"
                      onClick={() => openTask(orphan.id, { pin: true })}
                      className="h-auto p-0 text-left text-sm font-normal text-(--color-fg)"
                    >
                      {visibleText(orphan.title)}
                    </Button>
                    <span className="shrink-0 font-mono text-xs text-(--color-fg-subtle)">
                      {orphan.id}
                    </span>
                  </div>
                  {(orphan.commit_ref || orphan.detail) && (
                    <p className="mt-0.5 text-xs text-(--color-fg-muted)">
                      {orphan.commit_ref && (
                        <span className="mr-2 font-mono text-(--color-fg-subtle)">
                          {orphan.commit_ref}
                        </span>
                      )}
                      {orphan.detail && visibleText(orphan.detail)}
                    </p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-(--color-border) pt-3">
          {isViewOnly ? (
            <p className="text-xs text-(--color-fg-muted)">{viewOnlyExplanation()}</p>
          ) : (
            <Button
              variant="secondary"
              size="xs"
              disabled={chosen.length === 0}
              leadingIcon={<Icon name="CircleCheck" size="sm" />}
              onClick={() => review(project, chosen, statusChange('closed'))}
            >
              {chosen.length === 0 ? 'Close…' : `Close ${countIssues(chosen.length)}…`}
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
