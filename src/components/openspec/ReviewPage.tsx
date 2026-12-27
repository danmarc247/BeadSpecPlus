import type { OpenSpecState } from '../../hooks/useHashState'
import { useState, type ReactNode } from 'react'
import { Button } from '../ui/Button'

const PAGE_SIZE = 20

/** Keep even very large review sections bounded. Navigation stays above the list. */
export function ReviewPage<T>({ items, render }: { items: readonly T[]; render: (item: T) => ReactNode }) {
  const [selected, setSelected] = useState(0)
  const pages = Math.ceil(items.length / PAGE_SIZE)
  const page = Math.min(selected, Math.max(0, pages - 1))
  const start = page * PAGE_SIZE
  if (!items.length) return null
  return (
    <>
      {pages > 1 && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
          <Button size="xs" className="min-h-11" disabled={!page} onClick={() => setSelected(page - 1)}>Previous</Button>
          <span role="status" className="text-xs">{page + 1} of {pages}</span>
          <Button size="xs" className="min-h-11" disabled={page + 1 === pages} onClick={() => setSelected(page + 1)}>Next</Button>
        </div>
      )}
      <ul className="divide-y divide-(--color-border) rounded-lg border border-(--color-border) wrap-anywhere">
        {items.slice(start, start + PAGE_SIZE).map(render)}
      </ul>
    </>
  )
}

export const ChangeLink = ({ name, onNavigate }: { name: string; onNavigate: (state: OpenSpecState) => void }) => (
  <Button variant="link" size="xs" className="h-auto min-h-6 max-w-full justify-start px-0 text-left font-mono whitespace-normal wrap-anywhere @max-2xl:min-h-11" onClick={() => onNavigate({ change: name, section: 'overview' })}>{name}</Button>
)
