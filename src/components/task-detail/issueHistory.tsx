import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { HistoryEntry } from '../../bindings'
import { commands, unwrap } from '../../ipc'
import { Button } from '../ui/Button'

const EMPTY: HistoryEntry[] = []
export const HISTORY_PAGE_SIZE = 20

export function useIssueHistory(project: string, id: string) {
  return useQuery({
    queryKey: ['task-history', project, id],
    queryFn: () => unwrap(commands.getTaskHistory(project, id)),
    enabled: !!project && !!id,
    staleTime: 30_000,
    retry: false,
  })
}

export function useIssueComments(project: string, id: string) {
  const { data = EMPTY, isLoading, isFetching, error, refetch } = useIssueHistory(project, id)
  const comments = useMemo(() => data.filter(entry => entry.entry_type === 'comment'), [data])
  return { comments, isLoading, isFetching, error, refetch }
}

/** History arrives oldest first. A null range follows the newest entries.
 * Keep earlier pages at their absolute positions when new comments arrive. */
export function useHistoryPage(total: number, name: string) {
  const [range, setRange] = useState<{ start: number; end: number } | null>(null)
  const latest = !range || range.end >= total
  const end = latest ? total : range.end
  const start = latest ? Math.max(0, total - HISTORY_PAGE_SIZE) : range.start
  const reset = () => setRange(null)
  const controls = total > HISTORY_PAGE_SIZE && (
    <nav aria-label={name} className="mb-3 flex flex-wrap items-center gap-1">
      <span role="status" className="mr-auto text-xs text-(--color-fg-muted) tabular-nums">
        {start + 1}–{end} of {total}
      </span>
      <Button size="xs" className="max-sm:min-h-(--target-touch)" disabled={!start}
        onClick={() => setRange({ start: Math.max(0, start - HISTORY_PAGE_SIZE), end: start })}>
        Older
      </Button>
      <Button size="xs" className="max-sm:min-h-(--target-touch)" disabled={latest}
        onClick={() => setRange({ start: end, end: end + HISTORY_PAGE_SIZE })}>
        Newer
      </Button>
      <Button size="xs" className="max-sm:min-h-(--target-touch)" disabled={latest} onClick={reset}>Latest</Button>
    </nav>
  )
  return { start, end, controls, reset }
}
