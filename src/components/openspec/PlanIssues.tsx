import { useMemo, useState } from 'react'
import { useOpenTask } from '../../hooks/useOpenTask'
import { usePlanIssues } from '../../hooks/usePlanIssues'
import { errorMessage } from '../../lib/errorMessage'
import { planIssueGroups } from '../../lib/planIssueGroups'
import { resolveStatus } from '../../lib/palettes'
import { planLabel } from '../../lib/planLabels'
import { IssueDescription } from '../shared/IssueDescription'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { StatusPill } from '../ui/StatusPill'
import { VirtualList } from './VirtualList'

interface Props { project: string; slug: string }

export function PlanIssues({ project, slug }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Button size="xs" className="min-h-11" aria-haspopup="dialog" onClick={() => setOpen(true)}>Linked issues</Button>
      <Dialog.Content className="h-[80dvh]" aria-describedby={undefined}>
        <IssueList project={project} slug={slug} close={() => setOpen(false)} />
      </Dialog.Content>
    </Dialog.Root>
  )
}

function IssueList({ project, slug, close }: Props & { close: () => void }) {
  const { data, error, refetch } = usePlanIssues(project, slug)
  const { openTask } = useOpenTask()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const groups = useMemo(() => planIssueGroups(data?.tasks ?? []), [data])
  const status = filter.startsWith('status:') ? filter.slice(7) : null
  const [expanded, setExpanded] = useState<string>()
  const term = search.trim().toLowerCase()
  const rows = useMemo(() => (status === null ? data?.tasks ?? [] : groups.get(status) ?? []).filter(issue =>
    (filter !== 'unfinished' || issue.status !== 'closed') &&
    (!term || [issue.id, issue.title, issue.assignee].some(value => value?.toLowerCase().includes(term)))
  ), [data, groups, filter, status, term])

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-4 pt-2">
        <Dialog.Header className="border-0 p-0">Linked issues</Dialog.Header>
        <Button className="min-h-11" variant="ghost" onClick={close}>Done</Button>
      </div>
      <div className="shrink-0 space-y-2 border-b border-(--color-border) px-4 pb-2">
        <p className="truncate font-mono text-xs text-(--color-fg-muted)" title={planLabel(slug)}>{planLabel(slug)}</p>
        {!!data?.tasks.length && <>
          <div className="flex items-center gap-2">
            <input type="search" aria-label="Search linked issues" placeholder="Title, ID or assignee" value={search}
              onChange={event => setSearch(event.target.value)}
              className="min-h-11 min-w-0 flex-1 rounded-md border border-(--color-border-control) bg-(--color-bg) px-3 text-base" />
            <Button className="min-h-11" disabled={!search && filter === 'all'}
              onClick={() => { setSearch(''); setFilter('all') }}>Reset</Button>
          </div>
          <div className="flex items-center gap-2">
            <select aria-label="Linked issue status" value={filter} onChange={event => setFilter(event.target.value)}
              className="min-h-11 min-w-0 flex-1 truncate rounded-md border border-(--color-border-control) bg-(--color-bg) px-2 text-base">
              <option value="all">All statuses</option>
              <option value="unfinished">Hide closed</option>
              {[...groups].map(([key, issues]) => typeof key === 'string' && issues.length > 0 &&
                <option key={key} value={'status:' + key}>{resolveStatus(key).label} ({issues.length})</option>)}
              {status !== null && !groups.get(status)?.length &&
                <option value={filter}>{resolveStatus(status).label} (0)</option>}
            </select>
            <div className="text-right text-xs tabular-nums">
              <span role="status">{rows.length} of {data.tasks.length}</span>
              <div className="text-(--color-fg-muted)">{groups.get('closed')?.length ?? 0} closed</div>
            </div>
          </div>
        </>}
      </div>
      {error ? (
        <div role="alert" className="overflow-auto p-4 wrap-anywhere">
          Could not load linked issues. {errorMessage(error)}
          <Button className="min-h-11" onClick={() => void refetch()}>Retry</Button>
        </div>
      ) : !data || !rows.length ? (
        <p className="p-4">{!data ? 'Loading issues…' : data.tasks.length ? 'No matching issues.' : 'No issues have this label.'}</p>
      ) : (
        <VirtualList key={JSON.stringify([term, filter])} label="Plan issues" className="min-h-0 flex-1"
          count={rows.length} estimate={() => 84} itemKey={i => rows[i].id}
          itemClassName="border-b border-(--color-border) px-4 text-sm wrap-anywhere"
          render={i => {
            const issue = rows[i]
            const selected = expanded === issue.id
            return (
              <>
                <Button variant="ghost" aria-expanded={selected} onClick={() => setExpanded(selected ? undefined : issue.id)}
                  className="block h-auto w-full whitespace-normal px-0 py-3 text-left font-normal text-sm text-(--color-fg) hover:bg-(--color-surface-hi)">
                  <span className="mb-1 flex flex-wrap items-center gap-2 text-xs text-(--color-fg-muted)">
                    <StatusPill status={issue.status} />
                    <span className="font-mono">{issue.id}</span>
                    {issue.assignee}
                  </span>
                  {issue.title}
                </Button>
                {selected && <div className="space-y-2 pb-3">
                  <IssueDescription project={project} id={issue.id} showState />
                  <Button className="min-h-11" onClick={() => { close(); openTask(issue.id) }}>Open issue</Button>
                </div>}
              </>
            )
          }} />
      )}
    </>
  )
}
