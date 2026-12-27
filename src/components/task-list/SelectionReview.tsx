import { useId, useMemo, useRef, useState } from 'react'
import type { Task } from '../../bindings'
import { statusLabel } from '../../lib/status'
import { useSelection } from '../../stores/selection'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Icon } from '../ui/Icon'
import { PagedChoices } from '../ui/PagedChoices'
import { StatusDot } from '../ui/StatusDot'

interface Selection {
  project: string
  issues: readonly Task[]
  outside: ReadonlySet<string>
}

export function SelectionReview({ browser, ...selection }: Selection & { browser: boolean }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const count = selection.issues.length.toLocaleString()
  const hidden = selection.outside.size
  const label = count + ' selected' + (hidden ? ', ' + hidden.toLocaleString() + ' outside this list' : '')
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button ref={trigger} variant="link" size="xs" aria-label={'Review selection, ' + label}
          className={browser ? 'min-h-11 max-w-full whitespace-normal px-1 text-left text-xs' : 'text-2xs'}
          leadingIcon={browser && <Icon name="ListChecks" size="sm" />}>
          <span role="status" className="underline">{label}</span>
        </Button>
      </Dialog.Trigger>
      <Dialog.Content aria-describedby={undefined}
        onOpenAutoFocus={event => {
          // Leave search opt-in so the phone keyboard doesn't cover the rows.
          event.preventDefault()
          if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
        }}
        onCloseAutoFocus={event => {
          if (trigger.current?.isConnected) return
          // Applying the last removal also removes the toolbar.
          event.preventDefault()
          document.querySelector<HTMLElement>('[aria-label="Work mode"] [aria-pressed="true"]')?.focus()
        }}>
        <Dialog.Header className="px-3 py-2">Review selection</Dialog.Header>
        {open && <ReviewRows {...selection} />}
      </Dialog.Content>
    </Dialog.Root>
  )
}

const matches = (issue: Task, term: string) => [issue.id, issue.title, issue.assignee]
  .some(value => value?.toLowerCase().includes(term))

function ReviewRows({ project, issues, outside }: Selection) {
  const description = useId()
  const [hiddenOnly, setHiddenOnly] = useState(false)
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())
  const rows = useMemo(() => hiddenOnly ? issues.filter(task => outside.has(task.id)) : issues,
    [issues, outside, hiddenOnly])
  // A refresh may remove an issue while the review is open.
  const current = useMemo(() => new Set(issues.map(task => task.id)), [issues])
  const dropped = [...removed].filter(id => current.has(id))

  function toggle(id: string) {
    setRemoved(previous => {
      const next = new Set(previous)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  return <>
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 px-3 pt-2 text-xs">
      <span>Uncheck issues to remove them from the selection.</span>
      {(outside.size > 0 || hiddenOnly) && (
        <Button size="sm" className="min-h-11" aria-pressed={hiddenOnly} onClick={() => setHiddenOnly(!hiddenOnly)}>
          Hidden only ({outside.size.toLocaleString()})
        </Button>
      )}
    </div>
    <PagedChoices items={rows} label="Checked issues" search="Search ID, title or assignee" empty="No matching issues"
      matchesTerm={matches} renderItem={task => (
        <li key={task.id} className="border-t border-(--color-border)">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-sm">
            <input type="checkbox" checked={!removed.has(task.id)} onChange={() => toggle(task.id)}
              aria-label={'Keep ' + task.id} aria-describedby={description + task.id} className="size-4 shrink-0" />
            <span id={description + task.id} className="min-w-0 wrap-anywhere">
              <span className="block">{task.title}</span>
              <span className="flex flex-wrap items-center gap-1 text-xs text-(--color-fg-muted)">
                <span>{task.id}</span>
                <StatusDot status={task.status} size="sm" glow={false} />
                <span>{statusLabel(task.status)}</span>
                {task.assignee && <span>· {task.assignee}</span>}
                {outside.has(task.id) && <span className="text-(--color-accent-text)">Outside this list</span>}
              </span>
            </span>
          </label>
        </li>
      )} />
    <Dialog.Footer className="flex-wrap px-3 py-2">
      <Dialog.Close asChild><Button className="min-h-11">Cancel</Button></Dialog.Close>
      <Dialog.Close asChild>
        <Button variant="primary" className="min-h-11" disabled={!dropped.length}
          onClick={() => useSelection.getState().drop(project, dropped)}>
          {dropped.length ? 'Deselect ' + dropped.length.toLocaleString() : 'Apply'}
        </Button>
      </Dialog.Close>
    </Dialog.Footer>
  </>
}
