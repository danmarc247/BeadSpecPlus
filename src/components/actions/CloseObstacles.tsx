import { useMemo, useState } from 'react'
import type { CloseRefusal } from '../../bindings'
import { useOpenTask } from '../../hooks/useOpenTask'
import { useChangeDialog } from '../../stores/changeDialog'
import { Button } from '../ui/Button'
import { TextInput } from '../ui/Field'

const PAGE_SIZE = 8

export function CloseObstacles({ id, refusal, error }: { id: string; refusal: CloseRefusal; error?: string }) {
  const { openTask } = useOpenTask()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const { blockers, open_children: children, held_by: holder } = refusal
  const links = useMemo(() => [
    ...blockers.map(issue => ({ issue, label: 'Blocked by' })),
    ...children.map(issue => ({ issue, label: 'Open child' })),
  ], [blockers, children])
  const needle = query.trim().toLowerCase()
  const matches = needle ? links.filter(link => link.issue.toLowerCase().includes(needle)) : links
  const start = page * PAGE_SIZE
  const end = Math.min(start + PAGE_SIZE, matches.length)
  const open = (issue: string) => {
    useChangeDialog.getState().close()
    openTask(issue, { from: id })
  }

  return (
    <div className="[overflow-wrap:anywhere]">
      {holder && <p className="text-(--color-fg)">{holder} is working on this issue.</p>}
      {!holder && !links.length && <p>{error || 'Beads declined the close without listing a reason.'}</p>}
      {links.length > PAGE_SIZE && (
        <div className="mt-2">
          <TextInput type="search" aria-label="Search blocking and child issues" placeholder="Find an issue by ID"
            className="w-full max-sm:min-h-(--target-touch)" value={query}
            onChange={event => { setQuery(event.target.value); setPage(0) }} />
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
            <span className="mr-auto tabular-nums" role="status">{matches.length ? `${start + 1}–${end} of ${matches.length}` : 'No matches'}</span>
            <Button size="xs" className="max-sm:min-h-(--target-touch)" disabled={!page} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="xs" className="max-sm:min-h-(--target-touch)" disabled={end >= matches.length} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      )}
      {matches.length > 0 && (
        <ul aria-label="Issues preventing closure" className="mt-2 divide-y divide-(--color-border)">
          {matches.slice(start, end).map(({ issue, label }) => (
            <li key={label + issue} className="flex items-center justify-between gap-2">
              <span className="shrink-0">{label} </span>
              <Button variant="link" aria-label={`Open issue ${issue}`} onClick={() => open(issue)}
                className="h-auto min-w-0 whitespace-normal py-1 text-right font-mono max-sm:min-h-(--target-touch)">{issue}</Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
