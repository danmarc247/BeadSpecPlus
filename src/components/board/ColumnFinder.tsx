import { useState } from 'react'
import type { BoardColumn } from '../../lib/board'
import { countIssues } from '../../lib/issueChanges'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { PagedChoices } from '../ui/PagedChoices'

const matchesColumn = ({ key, label }: BoardColumn, term: string) =>
  label.toLowerCase().includes(term) || key.toLowerCase().includes(term)

export function ColumnFinder({ columns, index, onChoose }: {
  columns: BoardColumn[]
  /** Only the phone Board shows exactly one column. */
  index?: number
  onChoose: (index: number) => void
}) {
  const [open, setOpen] = useState(false)
  const current = index === undefined ? undefined : columns[index]
  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-(--color-border) px-3 py-1">
      {index !== undefined && (
        <IconButton label="Previous column" className="size-11" disabled={index === 0} onClick={() => onChoose(index - 1)}>
          <Icon name="ArrowLeft" size="sm" />
        </IconButton>
      )}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <Button size="sm" variant="secondary" aria-label={current ? `Find column, ${current.label}` : 'Find column'}
            className={current ? 'min-h-11 min-w-0 flex-1' : ''} leadingIcon={<Icon name="Search" size="sm" />}>
            <span className="min-w-0 truncate">{current?.label ?? 'Find column'}</span>
            <span className="shrink-0 text-xs tabular-nums text-(--color-fg-muted)">
              {index === undefined ? columns.length.toLocaleString() : `${index + 1} / ${columns.length}`}
            </span>
          </Button>
        </Dialog.Trigger>
        <Dialog.Content aria-describedby={undefined}>
          <Dialog.Header>Find column</Dialog.Header>
          {open && (
            <PagedChoices items={columns} label="Board columns" search="Search columns" empty="No matching columns"
              matchesTerm={matchesColumn} renderItem={column => (
                <li key={column.key}>
                  <Button variant="ghost" aria-pressed={current && current === column}
                    className="h-auto min-h-11 w-full justify-between gap-2 py-2 text-left whitespace-normal"
                    onClick={() => { onChoose(columns.indexOf(column)); setOpen(false) }}>
                    <span className="min-w-0 wrap-anywhere">
                      {column.label}
                      {column.key && column.key.toLowerCase() !== column.label.toLowerCase() && (
                        <span className="block text-xs font-normal text-(--color-fg-muted)">{column.key}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-(--color-fg-muted)">{countIssues(column.tasks.length)}</span>
                  </Button>
                </li>
              )}
            />
          )}
          <Dialog.Footer><Dialog.Close asChild><Button className="max-sm:min-h-11">Cancel</Button></Dialog.Close></Dialog.Footer>
        </Dialog.Content>
      </Dialog.Root>
      {index !== undefined && (
        <IconButton label="Next column" className="size-11" disabled={index === columns.length - 1} onClick={() => onChoose(index + 1)}>
          <Icon name="ArrowRight" size="sm" />
        </IconButton>
      )}
    </div>
  )
}
