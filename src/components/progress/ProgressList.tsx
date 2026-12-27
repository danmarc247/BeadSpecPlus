import { useEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '../ui/Button'

const PAGE_SIZE = 14

/** Keep both lists bounded on screen. Print the complete filtered selection. */
export function ProgressList<T>({ rows, children }: {
  rows: readonly T[]
  children: (row: T) => ReactNode
}) {
  const [offset, setOffset] = useState(0)
  const [printing, setPrinting] = useState(false)
  const last = Math.max(0, Math.floor((rows.length - 1) / PAGE_SIZE) * PAGE_SIZE)
  const start = Math.min(offset, last)
  const end = Math.min(start + PAGE_SIZE, rows.length)

  useEffect(() => {
    // The browser snapshots the DOM as soon as beforeprint returns.
    const before = () => flushSync(() => setPrinting(true))
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])

  return (
    <>
      {last > 0 && (
        <div className="progress-print-hide flex flex-wrap items-center justify-between gap-1 text-xs">
          <span role="status">{start + 1}–{end} of {rows.length}</span>
          <div className="flex">
            <Button size="sm" variant="ghost" className="min-h-11" disabled={!start} onClick={() => setOffset(start - PAGE_SIZE)}>Previous</Button>
            <Button size="sm" variant="ghost" className="min-h-11" disabled={start === last} onClick={() => setOffset(start + PAGE_SIZE)}>Next</Button>
          </div>
        </div>
      )}
      <ul className="divide-y divide-(--color-border) border-t border-(--color-border)">
        {(printing ? rows : rows.slice(start, end)).map(children)}
      </ul>
    </>
  )
}
