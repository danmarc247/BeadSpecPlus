import { useState } from 'react'
import type { Task } from '../../bindings'
import type { ActiveFilters } from '../../lib/filterParser'
import { onDemand } from '../onDemand'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Popover } from '../ui/Popover'

const FilterChoices = onDemand(async () => (await import('./FilterChoices')).FilterChoices)

export interface PillOption {
  value: string
  label: string
}

export type Choices = { options: PillOption[]; counts: Record<string, number> }
export type Source = { field: string; candidates: Task[]; filters: ActiveFilters }
export type PillProps = {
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

      {open && <FilterChoices {...props} />}
    </Popover.Root>
  )
}
