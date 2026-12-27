import { useCallback, useMemo, useRef, useState } from 'react'
import { useNavigationHistory, type LinkedPosition } from '../../hooks/useNavigationHistory'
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

type Props = Omit<LinkedPosition, 'search' | 'filter' | 'issue' | 'returning'> & { slug: string }

export function PlanIssues(props: Props) {
  const [open, setOpen] = useState(false)
  // A fast reopen can interrupt the exit animation before the old list unmounts.
  const [session, setSession] = useState(0)
  const saved = useNavigationHistory(s => s.linked)
  // Browser Back remounts this document. On desktop it can remain visible in another pane.
  const resume = saved && (props.browser || saved.returning) && saved.project === props.project &&
    saved.change === props.change && saved.artifact === props.artifact ? saved : null
  function toggle(next: boolean) {
    if (next) setSession(value => value + 1)
    if (!next && resume) useNavigationHistory.setState({ linked: null })
    setOpen(next)
  }
  return (
    <Dialog.Root open={open || !!resume} onOpenChange={toggle}>
      <Button size="xs" className="min-h-11" aria-haspopup="dialog" onClick={() => toggle(true)}>Linked issues</Button>
      <Dialog.Content className="h-[80dvh]" aria-describedby={undefined}>
        <IssueList key={session} {...props} resume={resume} close={() => toggle(false)} />
      </Dialog.Content>
    </Dialog.Root>
  )
}

function IssueList({ slug, resume, close, ...source }: Props & { resume: LinkedPosition | null; close: () => void }) {
  const { project } = source
  const { data, error, refetch } = usePlanIssues(project, slug)
  const { openTask } = useOpenTask()
  const [search, setSearch] = useState(resume?.search ?? '')
  const [filter, setFilter] = useState(resume?.filter ?? 'all')
  const groups = useMemo(() => planIssueGroups(data?.tasks ?? []), [data])
  const status = filter.startsWith('status:') ? filter.slice(7) : null
  const [expanded, setExpanded] = useState(resume?.issue)
  const term = search.trim().toLowerCase()
  const rows = useMemo(() => (status === null ? data?.tasks ?? [] : groups.get(status) ?? []).filter(issue =>
    (filter !== 'unfinished' || issue.status !== 'closed') &&
    (!term || [issue.id, issue.title, issue.assignee].some(value => value?.toLowerCase().includes(term)))
  ), [data, groups, filter, status, term])

  const restoring = resume && expanded === resume.issue && search === resume.search && filter === resume.filter
  const index = restoring ? rows.findIndex(row => row.id === resume.issue) : -1
  const focused = useRef(false)
  const restoreFocus = useCallback((button: HTMLButtonElement | null) => {
    if (!button || focused.current) return
    const frame = requestAnimationFrame(() => {
      button.focus({ preventScroll: true })
      focused.current = true
    })
    return () => cancelAnimationFrame(frame)
  }, [])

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
      {restoring && data && !error && index < 0 && (
        <p role="status" className="px-4 pt-2 text-sm wrap-anywhere">{resume.issue} no longer matches this list.</p>
      )}
      {error ? (
        <div role="alert" className="overflow-auto p-4 wrap-anywhere">
          Could not load linked issues. {errorMessage(error)}
          <Button className="min-h-11" onClick={() => void refetch()}>Retry</Button>
        </div>
      ) : !data || !rows.length ? (
        <p className="p-4">{!data ? 'Loading issues…' : data.tasks.length ? 'No matching issues.' : 'No issues have this label.'}</p>
      ) : (
        <VirtualList key={JSON.stringify([term, filter])} label="Plan issues" className="min-h-0 flex-1"
          initialIndex={Math.max(0, index)} count={rows.length} estimate={() => 84} itemKey={i => rows[i].id}
          itemClassName="border-b border-(--color-border) px-4 text-sm wrap-anywhere"
          render={i => {
            const issue = rows[i]
            const selected = expanded === issue.id
            return (
              <>
                <Button variant="ghost" ref={i === index ? restoreFocus : undefined} aria-expanded={selected} onClick={() => setExpanded(selected ? undefined : issue.id)}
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
                  <Button className="min-h-11" onClick={() => {
                    close()
                    openTask(issue.id)
                    useNavigationHistory.setState({ linked: { ...source, issue: issue.id, search, filter } })
                  }}>Open issue</Button>
                </div>}
              </>
            )
          }} />
      )}
    </>
  )
}
