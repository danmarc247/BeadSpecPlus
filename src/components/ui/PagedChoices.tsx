import { useMemo, useState, type ReactNode } from 'react'
import { Button } from './Button'
import { TextInput } from './Field'

export const CHOICE_PAGE_SIZE = 8

/** Search the entire local collection, mounting just one page at a time. */
export function PagedChoices<T>({ items, label, search, empty, matchesTerm, renderItem }: {
  items: readonly T[]
  label: string
  search: string
  empty: string
  matchesTerm: (item: T, term: string) => boolean
  renderItem: (item: T) => ReactNode
}) {
  const [query, setQuery] = useState('')
  const [offset, setOffset] = useState(0)
  const term = query.trim().toLowerCase()
  const matches = useMemo(() => term ? items.filter(item => matchesTerm(item, term)) : items, [items, matchesTerm, term])
  const start = offset < matches.length ? offset : 0
  const page = matches.slice(start, start + CHOICE_PAGE_SIZE)
  return (
    <div className="flex min-h-0 flex-col gap-2 p-3">
      <TextInput type="search" aria-label={search} placeholder={search} className="max-sm:min-h-11 max-sm:text-base" value={query}
        onChange={event => { setQuery(event.target.value); setOffset(0) }} />
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
        <span role="status">{page.length ? `${start + 1}–${start + page.length} of ${matches.length}` : empty}</span>
        {matches.length > CHOICE_PAGE_SIZE && (
          <div className="flex">
            <Button size="sm" className="min-h-11" variant="ghost" disabled={!start} onClick={() => setOffset(start - CHOICE_PAGE_SIZE)}>Previous</Button>
            <Button size="sm" className="min-h-11" variant="ghost" disabled={start + CHOICE_PAGE_SIZE >= matches.length} onClick={() => setOffset(start + CHOICE_PAGE_SIZE)}>Next</Button>
          </div>
        )}
      </div>
      <ul key={JSON.stringify([term, start])} aria-label={label} className="min-h-0 overflow-y-auto overscroll-contain">
        {page.map(renderItem)}
      </ul>
    </div>
  )
}
