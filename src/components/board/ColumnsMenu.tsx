import { useState } from 'react'
import { useFeatureFlag } from '../../contexts/SettingsContext'
import { BOARD_BY, BOARD_BY_LABELS } from '../../lib/board'
import { useBoard } from '../../stores/board'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { Menu, MenuItem } from '../ui/Menu'

/** What the columns of the board stand for. It takes the place of the grouping, which a board has in its columns. */
export function ColumnsMenu() {
  const [open, setOpen] = useState(false)
  const by = useBoard(state => state.by)
  const setBy = useBoard(state => state.setBy)
  const openspec = useFeatureFlag('openspec')
  return (
    <Menu
      open={open} onOpenChange={setOpen} label="Columns"
      trigger={
        <Button
          variant="secondary" size="xs" data-tour="board-columns-by"
          className="gap-1 rounded-md border-(--color-border) bg-(--color-surface-hi) px-2 py-1 text-(--color-fg-muted) hover:border-(--color-border-strong) hover:text-(--color-fg)"
        >
          <Icon name="Columns3" size="sm" className="h-3 w-3" />
          <span>Columns: {BOARD_BY_LABELS[by]}</span>
          <Icon name="ChevronDown" size="sm" className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
        </Button>
      }
    >
      {BOARD_BY.filter(value => value !== 'plan' || openspec || by === 'plan').map(value => (
        <MenuItem key={value} checked={value === by} onSelect={() => setBy(value)}>{BOARD_BY_LABELS[value]}</MenuItem>
      ))}
    </Menu>
  )
}
