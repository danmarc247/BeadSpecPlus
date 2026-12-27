import { useState, useEffect, useMemo, useRef } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { commands, unwrap } from '../../ipc'
import type { HistoryEntry, DoltRevision } from '../../bindings'
import { TextInput } from '../ui/Field'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { EmptyState } from '../ui/EmptyState'
import { ErrorState } from '../ui/ErrorState'
import { useProjectBackendStatus } from '../../hooks/useProjectBackendStatus'
import { onAppEvent } from '../../lib/appEvents'
import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { statusLabel } from '../../lib/status'
import { errorMessage } from '../../lib/errorMessage'
import { useIssueHistory, useHistoryPage } from './issueHistory'
import { DoltRevisionEntry } from './DoltRevisionEntry'

const NO_REVISIONS: DoltRevision[] = []

interface Props { taskId: string; project: string; activeTab?: string }

function fieldValue(entry: HistoryEntry, value: string | null) {
  if (!value) return 'Empty'
  return entry.field === 'status' ? statusLabel(value) : value
}

function DiffPanel({ entryA, entryB, onClose }: {
  entryA: HistoryEntry; entryB: HistoryEntry; onClose: () => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    panel.current?.scrollIntoView?.({ block: 'nearest' })
  }, [entryA.id, entryB.id])

  return (
    <div ref={panel} className="mb-4 rounded-lg border border-(--color-border-strong) bg-(--color-surface-hi) p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-sm font-medium">Changes between selected entries</span>
        <Button variant="ghost" size="xs" aria-label="Close comparison" onClick={onClose} className="max-sm:size-(--target-touch)">
          <Icon name="X" size="sm" />
        </Button>
      </div>
      {[entryA, entryB].map(entry => (
        <div key={entry.id} className="border-t border-(--color-border) py-2 text-sm whitespace-pre-wrap">
          <div className="mb-1 text-xs text-(--color-fg-muted)">{entry.actor || 'Unknown'} · {new Date(entry.timestamp).toLocaleString()}</div>
          {entry.entry_type === 'comment' ? entry.body : (
            <>
              <span className="font-medium">{entry.field} </span>
              <span className="text-(--color-danger-fg) line-through">{fieldValue(entry, entry.old_value)}</span>
              {' → '}
              <span className="text-(--color-success-fg)">{fieldValue(entry, entry.new_value)}</span>
            </>
          )}
        </div>
      ))}
    </div>
  )
}

const MODES = ['All', 'Comments', 'Edits'] as const
type Mode = typeof MODES[number]
const NO_HISTORY: HistoryEntry[] = []

export function ActivityTimeline({ taskId, project, activeTab }: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const queryClient = useQueryClient()

  useEffect(() => {
    return onAppEvent<{ project?: string; task_ids: string[] }>('tasks_changed', payload => {
      if (payload.project && payload.project !== project) return
      if (payload.task_ids.includes(taskId)) {
        queryClient.invalidateQueries({ queryKey: ['task-history', project, taskId] })
      }
    })
  }, [taskId, project, queryClient])

  const shared = useProjectBackendStatus(project).status.data?.shared_server ?? false
  const [search, setSearch] = useState('')
  const [mode, setMode] = useState<Mode>('All')
  const term = search.trim().toLowerCase()
  const { data: entries = NO_HISTORY, isLoading, error, refetch } = useIssueHistory(project, taskId)

  // Dolt revision history — only fetched when activity tab is active
  const { data: doltRevisions = NO_REVISIONS } = useQuery<DoltRevision[]>({
    queryKey: ['doltHistory', project, taskId],
    queryFn: async () => {
      try {
        return await unwrap(commands.getDoltHistoryForIssue(project, taskId))
      } catch {
        // Gracefully degrade: Dolt unavailable or query error
        return []
      }
    },
    enabled: !isWebCompanionBrowser() && !!project && !!taskId && activeTab === 'activity',
    staleTime: 60_000,
    retry: false,
  })

  const history = useMemo(() => {
    if (!term && mode === 'All') return entries
    return entries.filter(entry => {
      if (mode === 'Comments' && entry.entry_type !== 'comment') return false
      if (mode === 'Edits' && entry.entry_type === 'comment') return false
      if (!term) return true
      const values = [entry.actor, entry.field, entry.old_value, entry.new_value, entry.body]
      if (entry.field === 'status') values.push(fieldValue(entry, entry.old_value), fieldValue(entry, entry.new_value))
      return values.some(value => value?.toLowerCase().includes(term))
    })
  }, [entries, mode, term])
  const revisionsShown = useMemo(() => {
    if (mode === 'Comments') return NO_REVISIONS
    if (!term) return doltRevisions
    return doltRevisions.filter(revision => Object.values(revision).some(value => value?.toLowerCase().includes(term)))
  }, [doltRevisions, mode, term])

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id)
      if (prev.length >= 2) return [prev[1], id]
      return [...prev, id]
    })
  }

  // Undated Dolt revisions precede Beads events. Preserve the server's ordering
  // for rounded timestamps and slice only the rows on the current page.
  const revisions = revisionsShown.length
  const total = revisions + history.length
  const { start, end, controls, reset } = useHistoryPage(total, 'Activity pages')

  if (isLoading) return <div className="p-6 text-sm text-(--color-fg-subtle)">Loading…</div>
  if (error) return <ErrorState title="The activity could not be loaded" details={errorMessage(error)} retry={() => void refetch()} />
  if (!entries.length && !doltRevisions.length) return <EmptyState icon={<Icon name="Clock" size="sm" />} title="No activity yet" description="Status changes, edits, and comments will appear here." />

  function resetResults() {
    reset()
    setSelectedIds([])
  }

  const [entryA, entryB] = selectedIds.length === 2 ? history.filter(entry => selectedIds.includes(entry.id)) : []

  return (
    <div className="[overflow-wrap:anywhere]">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <TextInput type="search" aria-label="Search history" placeholder="Search history" value={search}
          className="min-w-0 flex-1 basis-48 max-sm:min-h-11"
          onChange={event => { setSearch(event.target.value); resetResults() }} />
        <div role="group" aria-label="History entries" className="flex flex-wrap gap-1">
          {MODES.map(item => (
            <Button key={item} size="sm" variant={item === mode ? 'primary' : 'secondary'} aria-pressed={item === mode}
              className="max-sm:min-h-11" onClick={() => { setMode(item); resetResults() }}>{item}</Button>
          ))}
        </div>
      </div>
      {controls}
      {selectedIds.length === 1 && <p role="status" className="text-sm text-(--color-fg-muted)">Choose one more entry to compare.</p>}
      {!total && <p role="status" className="text-sm text-(--color-fg-muted)">No matching entries</p>}
      {entryA && entryB && (
        <DiffPanel
          entryA={entryA}
          entryB={entryB}
          onClose={() => setSelectedIds([])}
        />
      )}
      <div className="space-y-4 p-6 max-sm:px-0 max-sm:py-2">
        {revisionsShown.slice(start, end).map((revision, index) => (
          <DoltRevisionEntry key={`dolt-${start + index}`} revision={revision} />
        ))}
        {history.slice(Math.max(0, start - revisions), Math.max(0, end - revisions)).map(entry => {
          const isSelected = selectedIds.includes(entry.id)
          return (
            <div key={entry.id} className="flex gap-3">
              <div className="relative flex flex-col items-center">
                <div className="w-6 h-6 rounded-full bg-(--color-surface-hi) border border-(--color-border-strong) flex items-center justify-center text-xs text-(--color-fg-muted) font-medium flex-shrink-0">
                  {entry.actor?.[0]?.toUpperCase() ?? '?'}
                </div>
              </div>
              <div className="flex-1 min-w-0 pb-2">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="text-xs font-medium text-(--color-fg-muted)">{entry.actor}</span>
                  <span className="text-xs text-(--color-fg-subtle)">
                    {new Date(entry.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <Button
                    variant={isSelected ? 'primary' : 'ghost'}
                    size="xs"
                    onClick={() => toggleSelect(entry.id)}
                    aria-pressed={isSelected}
                    className={`ml-auto max-sm:min-h-(--target-touch) text-xs px-1.5 py-0.5 rounded transition-colors ${
                      isSelected
                        ? ''
                        : 'border-0 text-(--color-fg-subtle) hover:text-(--color-fg-muted) hover:bg-(--color-surface-hi)'
                    }`}
                  >
                    {isSelected ? 'Selected' : 'Compare'}
                  </Button>
                </div>
                {entry.entry_type === 'comment' ? (
                  <div className="mt-1 text-sm text-(--color-fg-muted) whitespace-pre-wrap">{entry.body}</div>
                ) : (
                  <div className="mt-0.5 text-xs text-(--color-fg-subtle)">
                    changed <span className="text-(--color-fg-muted)">{entry.field}</span>
                    {entry.old_value && <> from <span className="line-through text-(--color-fg-subtle)">{fieldValue(entry, entry.old_value)}</span></>}
                    {entry.new_value && <> → <span className="text-(--color-fg-muted)">{fieldValue(entry, entry.new_value)}</span></>}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {shared && (
        <p className="px-6 pb-6 text-xs text-pretty text-(--color-fg-muted)">
          This project uses a shared Beads server, which gives out the comments and the dates of creation and closing. Other changes are not listed here.
        </p>
      )}
    </div>
  )
}
