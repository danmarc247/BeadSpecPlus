import type { ComponentProps } from 'react'
import { RowNavigation } from './RowNavigation'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import type { IssueOrder } from './issueSort'

const fields = [
  ['title', 'Title'], ['updated_at', 'Updated'], ['status', 'Status'], ['priority', 'Priority'],
] as const

interface Props extends ComponentProps<typeof RowNavigation> {
  order: IssueOrder
  onSort: (order: IssueOrder) => void
  collapsed: boolean
  toggleGroups?: () => void
}

export function ListSortHeader({ order, onSort, collapsed, toggleGroups, ...navigation }: Props) {
  const { mobile } = navigation
  return (
    <>
      <div role="group" aria-label="Issue order" className={`flex flex-wrap shrink-0 items-center border-b border-(--color-border)/60 bg-(--color-surface)/40 ${mobile ? '' : 'px-2'}`}>
        {toggleGroups && (
          <IconButton
            label={collapsed ? 'Expand all' : 'Collapse all'}
            onClick={toggleGroups}
            className={mobile ? 'h-11 min-w-11' : 'h-8 min-w-6'}
          >
            <Icon name={collapsed ? 'ChevronsUpDown' : 'ChevronsDownUp'} size="sm" />
          </IconButton>
        )}
        {fields.map(([field, label]) => {
          const active = order.field === field
          const descending = active ? !order.descending : field === 'updated_at'
          const size = mobile ? 'h-11 grow px-0' : field === 'title' ? 'h-8 grow justify-start px-1' : 'h-8 px-2'
          return (
            <Button
              key={field}
              variant="ghost"
              size="xs"
              aria-label={`Sort ${label} ${descending ? 'descending' : 'ascending'}`}
              aria-pressed={active}
              onClick={() => onSort({ field, descending })}
              className={`min-w-11 gap-0.5 text-xs font-normal ${size}`}
            >
              {label}
              {active && <Icon name={order.descending ? 'ArrowDown' : 'ArrowUp'} size="sm" className="h-3 w-3 text-(--color-accent-text)" />}
            </Button>
          )
        })}
      </div>
      {navigation.count > 100 && <RowNavigation {...navigation} />}
    </>
  )
}
