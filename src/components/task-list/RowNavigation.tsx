import { useRef, useState } from 'react'
import { Button } from '../ui/Button'
import type { VirtualListItem } from './TaskList'

interface Props {
  mobile: boolean
  items: VirtualListItem[]
  range: { startIndex: number; endIndex: number } | null
  count: number
  jump: (index: number) => void
}

type Row = { type: 'header' } | { type: 'task' | 'run'; flatIndex: number }

// Only inspect the viewport. The virtualizer also mounts offscreen rows for smooth scrolling.
export function visibleRange(items: readonly Row[], range: Props['range'], count: number) {
  if (!range) return `${count} rows`
  let first = 0
  let last = 0
  for (let i = range.startIndex; i <= range.endIndex; i++) {
    const item = items[i]
    if (!item || item.type === 'header') continue
    last = item.flatIndex + 1
    if (!first) first = last
  }
  return first ? `${first}–${last} of ${count}` : `${count} rows`
}

export function RowNavigation({ mobile, items, range, count, jump }: Props) {
  const [value, setValue] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const valid = /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= count
  const size = mobile ? 'h-11 min-w-11 px-1' : 'h-7 px-1.5'
  const go = (index: number) => {
    input.current?.blur()
    setValue('')
    jump(index)
  }
  return (
    <form
      aria-label="Issue rows"
      className="flex shrink-0 items-center justify-between gap-1 border-b border-(--color-border) px-1 text-xs"
      onSubmit={event => {
        event.preventDefault()
        if (valid) go(Number(value) - 1)
      }}
    >
      <Button type="button" variant="ghost" size="xs" className={size} aria-label="First row" onClick={() => go(0)}>First</Button>
      <span className="min-w-0 text-center tabular-nums text-(--color-fg-muted)">{visibleRange(items, range, count)}</span>
      <Button type="button" variant="ghost" size="xs" className={size} aria-label="Last row" onClick={() => go(count - 1)}>Last</Button>
      <input
        ref={input}
        inputMode="numeric"
        enterKeyHint="go"
        aria-label={`Row number, 1 to ${count}`}
        aria-invalid={Boolean(value) && !valid}
        placeholder="Row"
        value={value}
        onChange={event => setValue(event.target.value)}
        className={`min-w-16 flex-1 rounded border border-(--color-border) bg-transparent px-1 aria-invalid:border-(--color-danger) ${mobile ? 'h-11 max-w-20 text-base' : 'h-7 max-w-16'}`}
      />
      <Button type="submit" size="xs" className={size} disabled={!valid}>Go</Button>
    </form>
  )
}
