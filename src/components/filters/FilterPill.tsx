import { useMemo, useState } from 'react'
import type { Task } from '../../bindings'
import { ASSIGNEE_FILTER, countsExcludingDim, type ActiveFilters } from '../../lib/filterParser'
import { TextInput } from '../ui/Field'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Popover } from '../ui/Popover'

export interface PillOption {
  value: string
  label: string
}

type Choices = { options: PillOption[]; counts: Record<string, number> }
type Source = { field: string; candidates: Task[]; filters: ActiveFilters }
type PillProps = {
  label: string
  active: string[]
  onToggle: (value: string) => void
} & (Choices | { source: Source })

export function FilterPill(props: PillProps) {
  const { label, active } = props
  const [open, setOpen] = useState(false)
  const activeCount = active.length

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <Button
          variant="secondary"
          size="xs"
          className={[
            'gap-1 rounded-md px-2 py-1',
            activeCount
              ? 'border-(--color-accent-border) bg-(--color-accent-subtle) text-(--color-accent-text) hover:bg-(--color-accent-subtle)'
              : 'border-(--color-border) bg-(--color-surface-hi) text-(--color-fg-muted) hover:border-(--color-border-strong) hover:text-(--color-fg)',
          ].join(' ')}
        >
          <span>{label}</span>
          {activeCount > 0 && (
            <span className="rounded-sm bg-(--color-accent) px-1.5 text-2xs font-semibold leading-4 text-(--color-accent-fg)">
              {activeCount}
            </span>
          )}
          <Icon
            name="ChevronDown"
            size="sm"
            className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </Button>
      </Popover.Trigger>

      {open && (
        <Popover.Content align="start" collisionPadding={8} className="min-w-40 max-w-[calc(100vw-1rem)] p-0 max-sm:w-60">
          <PillChoices {...props} />
        </Popover.Content>
      )}
    </Popover.Root>
  )
}

const PAGE_SIZE = 12

function fieldChoices({ field, candidates, filters }: Source, active: string[]): Choices {
  const counts = countsExcludingDim(candidates, filters, field)
  const missing = field === ASSIGNEE_FILTER ? 'Unassigned' : 'No type'
  const options = [...new Set([...Object.keys(counts), ...active])].sort().map(value => ({
    value, label: value === missing ? `${value} (name)` : value || missing,
  }))
  return { options, counts }
}

/** Mounted only while open. Typing in the menu searches names without rescanning issues. */
function PillChoices(props: PillProps) {
  const { label, active, onToggle } = props
  const source = 'source' in props ? props.source : props
  const { options, counts } = useMemo(() => 'field' in source ? fieldChoices(source, active) : source, [source, active])
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const term = query.trim().toLowerCase()
  const matches = term ? options.filter(option => option.label.toLowerCase().includes(term)) : options
  const start = offset < matches.length ? offset : 0
  const page = matches.slice(start, start + PAGE_SIZE)
  return (
    <div className="max-h-[min(60dvh,var(--radix-popover-content-available-height))] overflow-y-auto py-1.5">
      {(options.length > PAGE_SIZE || query) && (
        <div className="px-2">
          <TextInput type="search" aria-label={`Search ${label.toLowerCase()}s`} placeholder={`Search ${label.toLowerCase()}s`}
            value={query} onChange={event => { setQuery(event.target.value); setOffset(0) }} />
        </div>
      )}
      {matches.length > PAGE_SIZE && (
        <div className="flex items-center justify-between px-1 text-xs">
          <Button size="xs" variant="ghost" className="min-h-11" disabled={!start} onClick={() => setOffset(start - PAGE_SIZE)}>Previous</Button>
          <span role="status">{start + 1}–{start + page.length} of {matches.length}</span>
          <Button size="xs" variant="ghost" className="min-h-11" disabled={start + page.length >= matches.length} onClick={() => setOffset(start + PAGE_SIZE)}>Next</Button>
        </div>
      )}
      {!matches.length && <p role="status" className="px-3 py-2 text-sm">No matches</p>}
      {page.map(opt => {
        const count = counts[opt.value] ?? 0
        const isActive = active.includes(opt.value)
        return (
          <Button
            key={opt.value}
            variant="ghost"
            size="xs"
            role="checkbox"
            aria-checked={isActive}
            onClick={() => onToggle(opt.value)}
            className={[
              'h-auto max-sm:min-h-(--target-touch) w-full justify-start gap-2 rounded-none border-0 px-3 py-1.5 font-normal',
              isActive
                ? 'bg-(--color-accent-subtle) text-(--color-fg)'
                : 'text-(--color-fg-muted) hover:bg-(--color-surface-hi)',
            ].join(' ')}
          >
            <span className={[
              'flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border',
              isActive ? 'border-(--color-accent) bg-(--color-accent) text-(--color-accent-fg)' : 'border-(--color-border-control)',
            ].join(' ')}>
              {isActive && <Icon name="Check" size="sm" className="h-2.5 w-2.5" />}
            </span>
            <span className="min-w-0 flex-1 text-left whitespace-normal wrap-anywhere">{opt.label}</span>
            <span className={`text-2xs tabular-nums ${count === 0 ? 'text-(--color-fg-faint)' : 'text-(--color-fg-subtle)'}`}>
              {count}
            </span>
          </Button>
        )
      })}
    </div>
  )
}
