import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import type { IssueOrder } from './issueSort'

const fields = [
  ['title', 'Title'], ['updated_at', 'Updated'], ['status', 'Status'], ['priority', 'Priority'],
] as const

interface Props {
  order: IssueOrder
  onSort: (order: IssueOrder) => void
  collapsed: boolean
  toggleGroups?: () => void
}

export function ListSortHeader({ order, onSort, collapsed, toggleGroups }: Props) {
  return (
    <div role="group" aria-label="Issue order" className="flex flex-wrap shrink-0 items-center border-b border-(--color-border)/60 bg-(--color-surface)/40 sm:px-2">
      {toggleGroups && (
        <IconButton
          label={collapsed ? 'Expand all' : 'Collapse all'}
          onClick={toggleGroups}
          className="h-11 min-w-11 sm:h-8 sm:min-w-6"
        >
          <Icon name={collapsed ? 'ChevronsUpDown' : 'ChevronsDownUp'} size="sm" />
        </IconButton>
      )}
      {fields.map(([field, label]) => {
        const active = order.field === field
        const descending = active ? !order.descending : field === 'updated_at'
        return (
          <Button
            key={field}
            variant="ghost"
            size="xs"
            aria-label={`Sort ${label} ${descending ? 'descending' : 'ascending'}`}
            aria-pressed={active}
            onClick={() => onSort({ field, descending })}
            className={`h-11 min-w-11 grow gap-0.5 px-0 text-xs font-normal sm:h-8 sm:px-1 ${field === 'title' ? 'sm:justify-start' : 'sm:grow-0 sm:px-2'}`}
          >
            {label}
            {active && <Icon name={order.descending ? 'ArrowDown' : 'ArrowUp'} size="sm" className="h-3 w-3 text-(--color-accent-text)" />}
          </Button>
        )
      })}
    </div>
  )
}
