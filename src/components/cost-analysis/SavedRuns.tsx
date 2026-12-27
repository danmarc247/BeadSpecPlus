import { useMemo, useState } from 'react'
import type { ChangeSummary } from '../../bindings'
import { formatCostShort, groupSavedRuns, totalTokens, type AgentCostCounters } from '../../lib/workCosts'
import { Button } from '../ui/Button'
import { TextInput } from '../ui/Field'

const PAGE_SIZE = 20
const CONTROL = 'min-h-11 rounded-md border border-(--color-border-control) bg-(--color-bg) px-2 text-sm text-(--color-fg)'

export function SavedRuns({ runs, changes, openChange }: {
  runs: readonly AgentCostCounters[]
  changes: readonly ChangeSummary[]
  openChange: (name: string) => void
}) {
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const [byPlan, setByPlan] = useState(false)
  const [byTokens, setByTokens] = useState(false)
  const active = useMemo(() => new Map(changes.filter(c => !c.info.is_archived).map(c => [c.info.name, c.tasks])), [changes])
  const groups = useMemo(() => groupSavedRuns(runs, { byPlan, byTokens }), [runs, byPlan, byTokens])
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
      <div className="flex flex-wrap gap-2">
        <select className={CONTROL} aria-label="Group saved runs" value={byPlan ? 'plan' : 'driver'}
          onChange={event => { setByPlan(event.target.value === 'plan'); setOffset(0) }}>
          <option value="driver">Plan and driver</option>
          <option value="plan">By plan</option>
        </select>
        <select className={CONTROL} aria-label="Sort saved runs" value={byTokens ? 'tokens' : 'cost'}
          onChange={event => { setByTokens(event.target.value === 'tokens'); setOffset(0) }}>
          <option value="cost">Highest cost</option>
          <option value="tokens">Most tokens</option>
        </select>
      </div>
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
          <li key={key} className="px-3 py-2 text-sm wrap-anywhere tabular-nums">
            <div className="flex items-center justify-between gap-2 font-medium">
              {active.has(plan)
                ? <Button variant="link" aria-label={`Open plan ${plan}`} className="h-auto min-h-11 min-w-0 shrink justify-start px-0 text-left whitespace-normal wrap-anywhere" onClick={() => openChange(plan)}>{plan}</Button>
                : <span className="wrap-anywhere">{plan || 'No plan'}</span>}
              <span className="shrink-0">{formatCostShort(cost.costUsd)}</span>
            </div>
            <p className="text-xs text-(--color-fg-muted)">{driver} · {count} {count === 1 ? 'run' : 'runs'} · {totalTokens(cost).toLocaleString()} tokens · {cost.modelCalls} {cost.modelCalls === 1 ? 'turn' : 'turns'}</p>
            {byPlan && <PlanProgress tasks={active.get(plan)} spend={cost.costUsd} />}
          </li>
        ))}
      </ul>
    </section>
  )
}

function PlanProgress({ tasks, spend }: { tasks?: ChangeSummary['tasks']; spend: number }) {
  if (tasks?.state !== 'counted' || !tasks.total) {
    return <p className="mt-1 text-xs text-(--color-fg-muted)">Progress unavailable</p>
  }
  return (
    <p className="mt-1 text-xs">
      {tasks.done} of {tasks.total} tasks complete
      {tasks.done > 0 && <> · {formatCostShort(spend / tasks.done)} per completed task</>}
    </p>
  )
}
