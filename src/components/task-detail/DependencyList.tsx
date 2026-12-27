import { useMemo, useRef, useState, type RefObject } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { cn } from '../../lib/cn'
import { Icon } from '../ui/Icon'
import { Button } from '../ui/Button'
import { PriorityChip } from '../ui/PriorityChip'
import { ItemButtons, StateLine, type ItemActions, type ShownItem } from './DependencyItem'
import { groupBy, type DependencyImpact, type OtherLink, type Side } from './dependencyGraph'

const VIRTUALIZE_THRESHOLD = 100

type Filter = 'all' | 'blockers' | 'ready' | 'waiting'

interface DependencyListProps {
  impact: DependencyImpact
  items: ShownItem[]
  others: Array<ShownItem & Pick<OtherLink, 'relation'>>
  actions: ItemActions
}

type FlatDependencyRow =
  | { kind: 'header'; title: string }
  | { kind: 'item'; item: ShownItem }

function VirtualDependencyRows({
  rows,
  scrollRef,
  actions,
}: {
  rows: FlatDependencyRow[]
  scrollRef: RefObject<HTMLDivElement | null>
  actions: ItemActions
}) {
  const virtualizer = useVirtualizer({
    count: rows.length,
    getItemKey: index => {
      const row = rows[index]
      return row.kind === 'header' ? 'section:' + row.title : row.item.id
    },
    getScrollElement: () => scrollRef.current,
    estimateSize: index => (rows[index].kind === 'header' ? 32 : 68),
    initialRect: { width: 600, height: 480 },
    overscan: 8,
  })

  return (
    <ul className="relative m-0 list-none p-0" style={{ height: virtualizer.getTotalSize() }}>
      {virtualizer.getVirtualItems().map(vRow => {
        const entry = rows[vRow.index]
        return (
          <li
            key={vRow.key}
            data-index={vRow.index}
            ref={virtualizer.measureElement}
            style={{ position: 'absolute', top: vRow.start, left: 0, right: 0 }}
          >
            {entry.kind === 'header' ? (
              <h3 className="pb-1 pt-3 text-xs text-(--color-fg-subtle)">{entry.title}</h3>
            ) : (
              <div style={{ paddingLeft: `${Math.max(Math.abs(entry.item.depth) - 1, 0) * 1.25}rem` }}>
                <Row item={entry.item} actions={actions} />
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** The dependency graph as text: the same items, states and actions, one below the other. */
export function DependencyList({ impact, items, others, actions }: DependencyListProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [hideClosed, setHideClosed] = useState(false)
  const needle = search.trim().toLowerCase()
  const all = useMemo(() => {
    const focus = items.filter(item => item.side === null)
    return [
      { title: 'Needed first', items: nested(items, 'before') },
      { title: 'This item', items: focus },
      { title: 'Can start after it', items: nested(items, 'after') },
      ...(['Part of', 'Its parts', 'Related'] as const).map(relation => ({
        title: relation,
        items: others.filter(item => item.relation === relation),
      })),
    ].filter(section => section.items.length > 0)
  }, [items, others])

  const labels = {
    all: 'All links',
    blockers: 'Open blockers',
    ready: impact.status === 'closed' ? 'Can start now' : 'Ready after closing',
    waiting: 'Still waiting',
  }
  const matches = filter === 'all' ? null : impact[filter]
  const heading = labels[filter]

  // Flatten each branch first so a hidden parent cannot hide a matching child.
  const sections = useMemo(() => {
    if (!needle && !hideClosed && !matches) return all
    const visible = (item: ShownItem) => (!hideClosed || item.summary?.status !== 'closed') &&
      (!needle || item.id.toLowerCase().includes(needle) || item.title.toLowerCase().includes(needle))
    if (matches) {
      // Expanding a direct match would expose indirect links outside this filter.
      const direct = items.filter(item => matches.has(item.id) && visible(item))
      return direct.length ? [{ title: heading, items: direct.map(item => ({ ...item, hidden: 0, expanded: false })) }] : []
    }
    return all.map(({ title, items }) => ({
      title,
      items: items.filter(visible),
    })).filter(section => section.items.length)
  }, [all, needle, hideClosed, matches, heading, items])
  const total = all.reduce((sum, section) => sum + section.items.length, 0)
  const top = () => { if (scrollRef.current) scrollRef.current.scrollTop = 0 }
  const totalItems = useMemo(() => sections.reduce((sum, s) => sum + s.items.length, 0), [sections])
  const flatRows = useMemo<FlatDependencyRow[]>(() => {
    if (totalItems <= VIRTUALIZE_THRESHOLD) return []
    const rows: FlatDependencyRow[] = []
    for (const section of sections) {
      rows.push({ kind: 'header', title: section.title })
      for (const item of section.items) rows.push({ kind: 'item', item })
    }
    return rows
  }, [sections, totalItems])

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-6 pb-2 text-xs text-(--color-fg-muted) max-sm:px-4 max-sm:gap-x-2">
        <div className="contents max-sm:flex max-sm:w-full max-sm:gap-2">
          <input
            type="search" aria-label="Search dependencies" placeholder="Title or ID…"
            className="h-(--control-h) min-w-0 flex-1 basis-44 rounded-md border border-(--color-border-control) bg-(--color-bg) px-2 text-sm text-(--color-fg) max-sm:min-h-(--target-touch) max-sm:basis-1/3 max-sm:text-base"
            value={search} onChange={event => { top(); setSearch(event.target.value) }}
          />
          <div className="relative max-sm:flex max-sm:min-h-(--target-touch) max-sm:items-center max-sm:rounded-md max-sm:border max-sm:border-(--color-border-control) max-sm:px-2 max-sm:focus-within:ring-2">
            <span aria-hidden className="hidden items-center gap-2 text-sm max-sm:flex">
              {{ all: 'All links', blockers: 'Blockers', ready: impact.status === 'closed' ? 'Ready now' : 'Ready next', waiting: 'Still waiting' }[filter]}
              <Icon name="ChevronDown" size="sm" />
            </span>
            <select
              aria-label="Dependency filter" value={filter}
              onChange={event => { top(); setFilter(event.target.value as Filter) }}
              className="h-(--control-h) min-w-0 max-w-full rounded-md border border-(--color-border-control) bg-(--color-bg) px-2 text-sm text-(--color-fg) max-sm:absolute max-sm:inset-0 max-sm:h-full max-sm:w-full max-sm:text-base max-sm:opacity-0"
            >
              <option value="all">{labels.all}</option>
              <option value="blockers">{labels.blockers} ({impact.blockers.size})</option>
              <option value="ready">{labels.ready} ({impact.ready.size})</option>
              <option value="waiting">{labels.waiting} ({impact.waiting.size})</option>
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2 max-sm:min-h-(--target-touch)">
          <input type="checkbox" checked={hideClosed} onChange={event => { top(); setHideClosed(event.target.checked) }} />
          Hide closed
        </label>
        <span role="status" className="tabular-nums">{totalItems} of {total}</span>
        {(search || hideClosed || matches) && (
          <Button size="xs" className="max-sm:min-h-(--target-touch)" onClick={() => {
            top()
            setFilter('all')
            setSearch('')
            setHideClosed(false)
          }}>Reset</Button>
        )}
      </div>
      <div ref={scrollRef} role="group" aria-label="Dependency list" className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
        {!totalItems && <p className="text-sm text-(--color-fg-muted)">No matching issues in this list.</p>}
        {flatRows.length ? (
          <VirtualDependencyRows rows={flatRows} scrollRef={scrollRef} actions={actions} />
        ) : (
          <div className="flex flex-col gap-5">
            {sections.map(section => (
              <Group key={section.title} title={section.title} items={section.items} actions={actions} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** The items of one side, each followed by those it brought into the graph. */
function nested(items: ShownItem[], side: Side): ShownItem[] {
  const byParent = groupBy(items.filter(item => item.side === side), item => item.via)
  const walk = (via: string | null): ShownItem[] => (byParent.get(via) ?? []).flatMap(item => [item, ...walk(item.id)])
  return walk(items.find(item => item.side === null)?.id ?? null)
}

function Group({ title, items, actions }: { title: string; items: ShownItem[]; actions: ItemActions }) {
  if (items.length === 0) return null
  return (
    <section aria-label={title}>
      <h3 className="mb-1 text-xs text-(--color-fg-subtle)">{title}</h3>
      <ul className="flex flex-col">
        {items.map(item => (
          <li key={item.id} style={{ paddingLeft: `${Math.max(Math.abs(item.depth) - 1, 0) * 1.25}rem` }}>
            <Row item={item} actions={actions} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function Row({ item, actions }: { item: ShownItem; actions: ItemActions }) {
  const isFocus = item.depth === 0
  const content = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium text-(--color-fg)" title={item.title}>{item.title}</span>
        <span className="flex min-w-0 items-center gap-3">
          <StateLine state={item.state} />
          {item.summary && <span className="truncate text-xs text-(--color-fg-subtle)">{item.shortId}</span>}
        </span>
      </span>
      {item.summary && <PriorityChip value={item.summary.priority} />}
    </>
  )
  const box = 'flex h-auto justify-start border-0 font-normal min-h-(--row2-h) min-w-0 flex-1 items-center gap-3 rounded-md px-3 py-1.5 text-left'
  return (
    <div className="group -mx-3 flex items-center gap-1">
      {item.summary && !isFocus ? (
        <Button variant="ghost" onClick={() => actions.open(item.id)} className={cn(box, 'hover:bg-(--color-surface-hi)')}>
          {content}
        </Button>
      ) : (
        <div aria-current={isFocus || undefined} className={cn(box, isFocus && 'bg-(--color-accent-subtle)')}>{content}</div>
      )}
      <ItemButtons item={item} actions={actions} className="w-14 justify-end" />
    </div>
  )
}
