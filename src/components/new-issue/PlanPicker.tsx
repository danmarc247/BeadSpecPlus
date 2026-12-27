import { useMemo, useState } from 'react'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Field, TextInput } from '../ui/Field'
import { Icon } from '../ui/Icon'

export const PLAN_PAGE_SIZE = 8

export function PlanPicker({ id, plans, value, onChange }: {
  id: string
  plans: string[]
  value: string | null
  onChange: (slug: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const term = query.trim().toLowerCase()
  const matches = useMemo(() => term ? plans.filter(slug => slug.toLowerCase().includes(term)) : plans, [plans, term])
  const start = offset < matches.length ? offset : 0
  const page = matches.slice(start, start + PLAN_PAGE_SIZE)
  const choose = (slug: string | null) => {
    onChange(slug)
    setOpen(false)
  }
  return (
    <Field id={id} label="Part of plan" className="min-w-0">
      <Dialog.Root open={open} onOpenChange={next => {
        setQuery('')
        setOffset(0)
        setOpen(next)
      }}>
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
          <div className="flex min-h-0 flex-col gap-2 p-3">
            <TextInput type="search" aria-label="Search plans" placeholder="Search plans" value={query}
              onChange={event => { setQuery(event.target.value); setOffset(0) }} />
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <span role="status">{page.length ? `${start + 1}–${start + page.length} of ${matches.length}` : 'No matching plans'}</span>
              {matches.length > PLAN_PAGE_SIZE && (
                <div className="flex">
                  <Button size="sm" className="min-h-11" variant="ghost" disabled={!start} onClick={() => setOffset(start - PLAN_PAGE_SIZE)}>Previous</Button>
                  <Button size="sm" className="min-h-11" variant="ghost" disabled={start + PLAN_PAGE_SIZE >= matches.length} onClick={() => setOffset(start + PLAN_PAGE_SIZE)}>Next</Button>
                </div>
              )}
            </div>
            <ul key={JSON.stringify([term, start])} aria-label="Active plans" className="min-h-0 overflow-y-auto overscroll-contain">
              {page.map(slug => (
                <li key={slug}>
                  <Button variant="ghost" aria-pressed={slug === value} onClick={() => choose(slug)}
                    className="h-auto min-h-11 w-full justify-start py-2 text-left whitespace-normal wrap-anywhere">{slug}</Button>
                </li>
              ))}
            </ul>
          </div>
          <Dialog.Footer className="flex-wrap [&>button]:min-h-11">
            {value && <Button onClick={() => choose(null)}>Remove plan</Button>}
            <Dialog.Close asChild><Button>Cancel</Button></Dialog.Close>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Root>
    </Field>
  )
}
