import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useOpenTask } from '../../hooks/useOpenTask'
import { useTasks } from '../../hooks/useTasks'
import { useViewFilters } from '../../hooks/useViewFilters'
import { formatAbsolute, formatDayOrTime } from '../../lib/format/date'
import { isWebCompanionBrowser, webSession } from '../../lib/ipcTransport'
import { statusLabel } from '../../lib/status'
import { NoMatches } from '../filters/NoMatches'
import { ViewFilterBar } from '../filters/ViewFilterBar'
import { ActivityTimeline } from '../task-detail/ActivityTimeline'
import { Dialog } from '../ui/Dialog'
import { Button } from '../ui/Button'
import { StatusDot } from '../ui/StatusDot'
import { RECENT_LIMIT, recentFilters, recentIssues, type RecentIssue } from './recentIssueRows'

const PAGE_SIZE = 20
const EMPTY: RecentIssue[] = []

export function RecentIssues({ project, onEvents }: { project: string | null; onEvents?: () => void }) {
  const [preview, setPreview] = useState<RecentIssue | null>(null)
  const browser = isWebCompanionBrowser()
  const desktop = useTasks(!browser)
  const web = useQuery({
    queryKey: ['recent-issues', project],
    queryFn: () => webSession().invoke<RecentIssue[]>('webRecentIssues', { projectPath: project }),
    enabled: browser && !!project,
    retry: false,
    staleTime: 30_000,
  })
  const local = useMemo(() => recentIssues(desktop.allTasks), [desktop.allTasks])
  const rows = browser ? web.data : desktop.hasData ? local : undefined
  const { error, isLoading, refetch } = browser ? web : desktop
  const view = useViewFilters('recent-issues', recentFilters, rows ?? EMPTY)
  const { openTask } = useOpenTask()

  return (
    <section aria-label="Recent issues" className="flex h-full flex-col overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-(--color-border) px-4 py-2">
        <h2 className="text-base font-semibold">Recent issues</h2>
        <div className="flex flex-wrap gap-2">
          {onEvents && <Button size="sm" onClick={onEvents}>Workflow events</Button>}
          {project && <Button size="sm" className="min-h-11" disabled={isLoading || (browser && web.isFetching)}
            onClick={() => void refetch()}>{error ? 'Retry' : 'Refresh issues'}</Button>}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && <p role="alert" className="px-4 py-2 text-sm text-(--color-warning-fg)">
          {rows ? 'Refresh failed. Showing the last successful results.' : 'Could not load recent issues.'}
        </p>}
        {!project ? <p className="p-4">Open a Beads project to see recent issues.</p>
          : isLoading ? <p role="status" className="p-4">Loading recent issues…</p>
          : rows && rows.length > 0 ? (
            <>
              <ViewFilterBar view={view} className="px-4" />
              <p className="px-4 pt-3 text-xs text-(--color-fg-muted)">
                {rows.length === RECENT_LIMIT ? 'The 1,000 most recently updated issues.' : 'Latest update per issue, newest first.'} Choose History to review changes here.
              </p>
              {view.rows.length
                ? <IssuePage key={JSON.stringify(view.state)} rows={view.rows} open={openTask} preview={setPreview} />
                : <NoMatches view={view} />}
            </>
          ) : !error && <p className="p-4">No issues with a recorded update yet.</p>}
      </div>
      <Dialog.Root open={!!preview} onOpenChange={visible => { if (!visible) setPreview(null) }}>
        {project && preview && (
          <Dialog.Content size="wide" className="max-sm:w-[calc(100vw-1rem)]">
            <div className="flex items-center justify-between gap-2 border-b border-(--color-border) px-3 py-1">
              <Dialog.Header className="min-w-0 shrink border-0 p-0 text-base wrap-anywhere">History for {preview.id}</Dialog.Header>
              <Dialog.Close asChild><Button size="sm" className="min-h-11">Done</Button></Dialog.Close>
            </div>
            <div className="min-h-0 overflow-y-auto overscroll-contain p-3">
              <Dialog.Description className="mb-3 text-sm font-medium wrap-anywhere">{preview.title}</Dialog.Description>
              <ActivityTimeline key={preview.id} project={project} taskId={preview.id} />
            </div>
          </Dialog.Content>
        )}
      </Dialog.Root>
    </section>
  )
}

function IssuePage({ rows, open, preview }: {
  rows: RecentIssue[]
  open: (id: string) => void
  preview: (row: RecentIssue) => void
}) {
  const [offset, setOffset] = useState(0)
  const last = Math.floor((rows.length - 1) / PAGE_SIZE) * PAGE_SIZE
  const start = Math.min(offset, last)
  const page = rows.slice(start, start + PAGE_SIZE)
  return (
    <div className="mx-auto max-w-5xl px-4 pb-4">
      {last > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
          <span role="status">{start + 1}–{start + page.length} of {rows.length}</span>
          <div className="flex">
            <Button size="sm" variant="ghost" className="min-h-11" disabled={!start} onClick={() => setOffset(start - PAGE_SIZE)}>Previous</Button>
            <Button size="sm" variant="ghost" className="min-h-11" disabled={start === last} onClick={() => setOffset(start + PAGE_SIZE)}>Next</Button>
          </div>
        </div>
      )}
      <ul className="divide-y divide-(--color-border)">
        {page.map(row => (
          <li key={row.id} className="flex items-center gap-2">
            <Button variant="ghost" aria-label={`Open ${row.id} ${row.title}`} onClick={() => open(row.id)}
              className="h-auto min-w-0 flex-1 flex-col items-stretch gap-1 px-0 py-3 text-left whitespace-normal">
              <span className="flex flex-wrap items-center justify-between gap-1 text-xs font-normal text-(--color-fg-muted)">
                <span className="font-mono wrap-anywhere">{row.id}</span>
                <time dateTime={row.updated_at} title={formatAbsolute(row.updated_at, { includeTime: true })}>{formatDayOrTime(row.updated_at)}</time>
              </span>
              <span className="wrap-anywhere text-(--color-fg)">{row.title}</span>
              <span className="flex flex-wrap items-center gap-2 text-xs font-normal text-(--color-fg-muted)">
                <StatusDot status={row.status} />
                <span className="wrap-anywhere">{statusLabel(row.status)}</span>
                <span>· P{row.priority}</span>
                <span className="wrap-anywhere">· {row.task_type}</span>
              </span>
            </Button>
            <Button size="sm" className="min-h-11" aria-label={`History for ${row.id}`} onClick={() => preview(row)}>History</Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
