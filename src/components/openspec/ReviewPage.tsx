import type { OpenSpecState } from '../../hooks/useHashState'
import type { ReactNode } from 'react'
import { useStore } from 'zustand'
import type { ReviewSection } from '../../lib/openspec/cleanup'
import { useReviewPosition } from './reviewPosition'
import { Button } from '../ui/Button'

const PAGE_SIZE = 20

export const reviewPageFor = (index: number) => Math.floor(index / PAGE_SIZE)

export function useReviewPage<T>(section: ReviewSection, items: readonly T[]) {
  const position = useReviewPosition()
  const selected = useStore(position, state => state.pages[section])
  const setSelected = (next: number) => position.setState(({ pages }) => ({ pages: { ...pages, [section]: next } }))
  const pages = Math.ceil(items.length / PAGE_SIZE)
  const page = Math.min(selected, Math.max(0, pages - 1))
  const start = page * PAGE_SIZE
  const controls = pages > 1 && (
    <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
      <Button size="xs" className="min-h-11" disabled={!page} onClick={() => setSelected(page - 1)}>Previous</Button>
      <span role="status" className="text-xs">{page + 1} of {pages}</span>
      <Button size="xs" className="min-h-11" disabled={page + 1 === pages} onClick={() => setSelected(page + 1)}>Next</Button>
    </div>
  )
  return { controls, shown: items.slice(start, start + PAGE_SIZE) }
}

/** Keep even very large review sections bounded. Navigation stays above the list. */
export function ReviewPage<T>({ section, items, render }: { section: ReviewSection; items: readonly T[]; render: (item: T) => ReactNode }) {
  const { controls, shown } = useReviewPage(section, items)
  if (!items.length) return null
  return (
    <>
      {controls}
      <ul className="divide-y divide-(--color-border) rounded-lg border border-(--color-border) wrap-anywhere">
        {shown.map(render)}
      </ul>
    </>
  )
}

export const ChangeLink = ({ name, onNavigate }: { name: string; onNavigate: (state: OpenSpecState) => void }) => (
  <Button variant="link" size="xs" className="h-auto min-h-6 max-w-full justify-start px-0 text-left font-mono whitespace-normal wrap-anywhere @max-2xl:min-h-11" onClick={() => onNavigate({ change: name, section: 'overview' })}>{name}</Button>
)
