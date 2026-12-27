import { useMemo, useState } from 'react'
import type { ChangeSummary } from '../../bindings'
import { formatCostShort, groupSavedRuns, totalTokens, type AgentCostCounters } from '../../lib/workCosts'
import { Button } from '../ui/Button'
import { TextInput } from '../ui/Field'

const PAGE_SIZE = 20

export function SavedRuns({ runs, changes, openChange }: {
  runs: readonly AgentCostCounters[]
  changes: readonly ChangeSummary[]
  openChange: (name: string) => void
}) {
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const active = useMemo(() => new Set(changes.filter(c => !c.info.is_archived).map(c => c.info.name)), [changes])
  const groups = useMemo(() => groupSavedRuns(runs), [runs])
  const term = query.trim().toLowerCase()
  const matches = useMemo(() => term
    ? groups.filter(g => g.plan.toLowerCase().includes(term) || g.driver.toLowerCase().includes(term))
    : groups, [groups, term])
  if (!groups.length) return null
  const start = Math.min(offset, Math.max(0, Math.floor((matches.length - 1) / PAGE_SIZE) * PAGE_SIZE))
  const page = matches.slice(start, start + PAGE_SIZE)
  return (
    <section aria-label="Saved runs" className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">Saved runs</h3>
      <TextInput type="search" aria-label="Search plans or drivers" placeholder="Search plans or drivers"
        value={query} onChange={event => { setQuery(event.target.value); setOffset(0) }} />
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
        <span role="status">{page.length ? `${start + 1}–${start + page.length} of ${matches.length}` : 'No matching runs'}</span>
        {matches.length > PAGE_SIZE && (
          <div className="flex">
            <Button className="min-h-11" variant="ghost" size="sm" disabled={!start} onClick={() => setOffset(start - PAGE_SIZE)}>Previous</Button>
            <Button className="min-h-11" variant="ghost" size="sm" disabled={start + PAGE_SIZE >= matches.length} onClick={() => setOffset(start + PAGE_SIZE)}>Next</Button>
          </div>
        )}
      </div>
      <ul className="divide-y divide-(--color-border) rounded-lg border border-(--color-border) bg-(--color-surface)">
        {page.map(({ key, plan, driver, count, cost }) => (
          <li key={key} className="px-3 py-2 text-sm tabular-nums">
            <div className="flex items-center justify-between gap-2 font-medium">
              {active.has(plan)
                ? <Button variant="link" aria-label={`Open plan ${plan}`} className="h-auto min-h-11 min-w-0 shrink justify-start px-0 text-left whitespace-normal wrap-anywhere" onClick={() => openChange(plan)}>{plan}</Button>
                : <span className="wrap-anywhere">{plan || 'No plan'}</span>}
              <span>{formatCostShort(cost.costUsd)}</span>
            </div>
            <p className="text-xs text-(--color-fg-muted)">{driver} · {count} {count === 1 ? 'run' : 'runs'} · {totalTokens(cost).toLocaleString()} tokens · {cost.modelCalls} {cost.modelCalls === 1 ? 'turn' : 'turns'}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
