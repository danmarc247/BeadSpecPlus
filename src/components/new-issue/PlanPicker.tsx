import { useState } from 'react'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Field } from '../ui/Field'
import { Icon } from '../ui/Icon'
import { PagedChoices } from '../ui/PagedChoices'

export { CHOICE_PAGE_SIZE as PLAN_PAGE_SIZE } from '../ui/PagedChoices'

export function PlanPicker({ id, plans, value, onChange }: {
  id: string
  plans: string[]
  value: string | null
  onChange: (slug: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const choose = (slug: string | null) => {
    onChange(slug)
    setOpen(false)
  }
  return (
    <Field id={id} label="Part of plan" className="min-w-0">
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger asChild>
          <Button id={id} trailingIcon={<Icon name="ChevronDown" size="sm" />}
            className="h-auto min-h-11 w-full justify-between px-2 py-1 text-left whitespace-normal">
            <span className="min-w-0 wrap-anywhere">{value ?? 'None'}</span>
          </Button>
        </Dialog.Trigger>
        <Dialog.Content aria-describedby={undefined} onKeyDown={event => {
          // A search in the nested dialog must never submit the underlying issue.
          if (event.key === 'Enter') event.stopPropagation()
        }}>
          <Dialog.Header>Choose a plan</Dialog.Header>
          {open && (
            <PagedChoices items={plans} label="Active plans" search="Search plans" empty="No matching plans"
              matchesTerm={(slug, term) => slug.toLowerCase().includes(term)}
              renderItem={slug => (
                <li key={slug}>
                  <Button variant="ghost" aria-pressed={slug === value} onClick={() => choose(slug)}
                    className="h-auto min-h-11 w-full justify-start py-2 text-left whitespace-normal wrap-anywhere">{slug}</Button>
                </li>
              )}
            />
          )}
          <Dialog.Footer className="flex-wrap [&>button]:min-h-11">
            {value && <Button onClick={() => choose(null)}>Remove plan</Button>}
            <Dialog.Close asChild><Button>Cancel</Button></Dialog.Close>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Root>
    </Field>
  )
}
