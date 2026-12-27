import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin, useSensor, useSensors, type Active, type Announcements, type DragEndEvent, type DragStartEvent,
} from '../../lib/dnd'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { Task } from '../../bindings'
import { useDensity, type Density } from '../../contexts/DensityContext'
import { useIssueChanges } from '../../hooks/useIssueChanges'
import { useOpenTask } from '../../hooks/useOpenTask'
import { useIsViewOnly } from '../../hooks/useProjectPermission'
import { useWebEditor } from '../../hooks/useWebEditor'
import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { useActiveProject } from '../../hooks/useProject'
import { useTasks } from '../../hooks/useTasks'
import { useIssueCosts } from '../../hooks/useWorkCosts'
import { useUnseenIssues } from '../../hooks/useUnseen'
import { boardColumns, columnCards, moveInto, nextColumn, type BoardBy, type BoardCard } from '../../lib/board'
import type { ActiveFilters } from '../../lib/filterParser'
import { countIssues } from '../../lib/issueChanges'
import type { RunMap } from '../../lib/workflowRuns'
import { useBoard } from '../../stores/board'
import { useSelectedIds, useSelection } from '../../stores/selection'
import { activeTabId, useWorkspaceStore } from '../../stores/workspace'
import { Button } from '../ui/Button'
import { ActionMenu } from '../actions/ActionMenu'
import { useCurrentIssue } from '../actions/uiState'
import { useShortcut } from '../../hooks/useShortcut'
import { useToast } from '../../stores/toasts'
import { CardFace, type CardActions, type CardPlace } from './Card'
import { CHOICE_PAGE_SIZE } from '../ui/PagedChoices'
import { ColumnFinder } from './ColumnFinder'
import { Column, FOLDED_WIDTH } from './Column'

const CARD_HEIGHT: Record<Density, number> = { compact: 68, default: 76, comfortable: 88 }
const MIN_WIDTH = 248
const MAX_WIDTH = 380
const COLUMN_GAP = 10
const PADDING = 12
/** A short way first, so that a click stays a click. One object, because every card follows it. */
const POINTER = { activationConstraint: { distance: 6 } }

const NO_CARDS: BoardCard[] = []
const NO_TASKS: Task[] = []
const NOTHING: ReadonlySet<string> = new Set()

const idOf = ({ key, run }: BoardCard) => run?.id ?? key
const cardName = (card: BoardCard) => (card.run ? `${countIssues(card.tasks.length)} of ${card.run.title}` : card.key)
/** A card that is ticked stands for all ticked issues. The card of a run is ticked when all its issues are. */
const isTicked = ({ tasks }: BoardCard, selectedIds: ReadonlySet<string>) => tasks.every(({ id }) => selectedIds.has(id))

interface BoardProps {
  tasks: Task[]
  by: BoardBy
  filters: ActiveFilters
  /** The workflow runs to fold. */
  runs: RunMap
  /** Runs are open while the user searches or lists only changed issues, so that every match can be seen. */
  isSearching: boolean
  /** Whether the open issue is on screen. */
  showsPanel: boolean
  /** Whether a narrow window shows the open issue in place of the board. The keys are about that issue then. */
  panelAlone: boolean
}

export function Board({ tasks, by, filters, runs, isSearching, showsPanel, panelAlone }: BoardProps) {
  const project = useActiveProject()
  const editor = useWebEditor(project)
  const readOnly = useIsViewOnly(project)
  const access = isWebCompanionBrowser() ? (editor ? 'editor' : 'reader') : (readOnly ? 'reader' : 'desktop')
  const density = useDensity()
  const { allTasks } = useTasks()
  const costByIssue = useIssueCosts(project)
  const { byId: unseen } = useUnseenIssues()
  const { openTask } = useOpenTask()
  const { apply } = useIssueChanges()
  const { toast } = useToast()
  const selectedIds = useSelectedIds()
  const activeId = useWorkspaceStore(activeTabId)
  const folds = useBoard(state => state.folded)

  const columns = useMemo(() => boardColumns(tasks, by, filters), [tasks, by, filters])
  /** Runs that the user opened, or closed during a search. The one says nothing about the other. */
  const [toggledRuns, setToggledRuns] = useState<ReadonlySet<string>>(new Set())
  const toggleKey = (key: string) => `${isSearching ? 'search' : 'board'}/${key}`
  const isMobile = useWorkspaceStore(state => state.isMobile)
  const [mobileColumnKey, setMobileColumnKey] = useState<string | null>(null)
  const mobileIndex = useMemo(() => {
    if (!isMobile) return 0
    const chosen = columns.findIndex(column => column.key === mobileColumnKey)
    return chosen >= 0 ? chosen : Math.max(0, columns.findIndex(column => column.tasks.length > 0))
  }, [columns, isMobile, mobileColumnKey])
  const mobileColumn = columns[mobileIndex]
  const largeBoard = columns.length > CHOICE_PAGE_SIZE
  // Build cards only for columns that are drawn or reached by keyboard.
  const cardsAt = useMemo(() => {
    const cache = new Map<number, BoardCard[]>()
    return (at: number) => {
      if (!columns[at]) return NO_CARDS
      const cached = cache.get(at)
      if (cached) return cached
      const cards = columnCards(columns[at], runs, key => toggledRuns.has(`${isSearching ? 'search' : 'board'}/${key}`) !== isSearching)
      cache.set(at, cards)
      return cards
    }
  }, [columns, runs, toggledRuns, isSearching])
  const toggleRun = (key: string) => setToggledRuns(previous => {
    const next = new Set(previous)
    if (!next.delete(toggleKey(key))) next.add(toggleKey(key))
    return next
  })
  const folded = useMemo(() => new Set(folds), [folds])
  const isFolded = useCallback((key: string) => folded.has(`${by}:${key}`), [by, folded])
  const fold = useCallback((key: string) => useBoard.getState().toggleFolded(`${by}:${key}`), [by])

  // ── The highlighted card ─────────────────────────────────────────────────────
  const [focus, setFocus] = useState<{ key: string; column: string; row: number } | null>(null)
  const shownId = panelAlone ? activeId : null
  /** Where the highlighted card is now. When it left the board, the one that took its place is next. */
  const focused = useMemo(() => {
    const key = shownId ?? focus?.key
    if (!key) return null
    if (isMobile && !panelAlone) {
      if (focus?.column !== mobileColumn?.key) return null
      const visible = cardsAt(mobileIndex)
      const row = visible.findIndex(card => card.key === key)
      return row < 0 ? null : { at: mobileIndex, row, card: visible[row] }
    }
    const before = columns.findIndex(column => column.key === focus?.column)
    const left = cardsAt(before)
    const previousRow = left.findIndex(card => card.key === key)
    if (previousRow >= 0) return { at: before, row: previousRow, card: left[previousRow] }
    // A moved issue can be offscreen. Locate it without building every column's cards.
    const at = columns.findIndex(column => column.tasks.some(task => task.id === key))
    if (at >= 0 && at !== before) {
      const moved = cardsAt(at)
      const row = moved.findIndex(card => card.key === key)
      if (row >= 0) return { at, row, card: moved[row] }
    }
    if (!focus || shownId || left.length === 0) return null
    const row = Math.min(focus.row, left.length - 1)
    return { at: before, row, card: left[row] }
  }, [focus, columns, cardsAt, shownId, isMobile, mobileColumn, mobileIndex, panelAlone])
  const focusedKey = focused?.card.key ?? null
  const focusedId = focused ? idOf(focused.card) : null

  useEffect(() => {
    if (focusedId && useCurrentIssue.getState().from === 'list') useCurrentIssue.setState({ project, id: focusedId })
  }, [project, focusedId])

  const highlight = (card: BoardCard, { column, row }: CardPlace) => {
    setFocus({ key: card.key, column, row })
    useCurrentIssue.setState({ project, id: idOf(card), from: 'list' })
  }

  // ── Columns, drawn only when they are on screen ──────────────────────────────
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (isMobile && !largeBoard) {
      scroller.current?.querySelector('[role="tab"][aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [isMobile, largeBoard, mobileIndex])
  const [space, setSpace] = useState(0)
  useLayoutEffect(() => {
    const element = scroller.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setSpace(entry.contentRect.width))
    observer.observe(element)
    setSpace(element.clientWidth)
    return () => observer.disconnect()
  }, [isMobile])
  const open = useMemo(() => isMobile || !folded.size ? columns.length
    : columns.reduce((total, column) => total + Number(!isFolded(column.key)), 0),
  [columns, folded, isFolded, isMobile])
  const forOpen = space - 2 * PADDING - (columns.length - 1) * COLUMN_GAP - (columns.length - open) * FOLDED_WIDTH
  const width = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, Math.floor(forOpen / Math.max(open, 1))))
  const across = useVirtualizer({
    enabled: !isMobile,
    horizontal: true,
    count: columns.length,
    getScrollElement: () => scroller.current,
    estimateSize: index => (isFolded(columns[index].key) ? FOLDED_WIDTH : width),
    getItemKey: index => columns[index].key,
    gap: COLUMN_GAP,
    paddingStart: PADDING,
    paddingEnd: PADDING,
    overscan: 1,
  })
  useLayoutEffect(() => { across.measure() }, [width, folds, columns.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Moving cards ─────────────────────────────────────────────────────────────
  const [menu, setMenu] = useState<{ issues: Task[]; point: { x: number; y: number }; actionId?: string; single?: boolean } | null>(null)

  const issuesFor = (card: BoardCard) => (!panelAlone && isTicked(card, selectedIds) ? allTasks.filter(({ id }) => selectedIds.has(id)) : [...card.tasks])

  /** Ticks all issues of the card, or clears them when all are ticked. */
  const toggleSelected = ({ tasks }: BoardCard) => {
    if (!project) return
    const ids = tasks.map(({ id }) => id)
    if (ids.every(id => selectedIds.has(id))) useSelection.getState().drop(project, ids)
    else useSelection.getState().select(project, [...selectedIds, ...ids])
  }

  const moveTo = (card: BoardCard, key: string, point: { x: number; y: number }) => {
    const issues = issuesFor(card)
    const move = moveInto(by, key, access, issues.length)
    if (move.kind === 'none') toast(move.reason)
    else if (move.kind === 'put_off' && issues.every(({ status }) => status === 'closed')) toast('Already closed. Reopen it first.')
    else if (move.kind === 'put_off') setMenu({ issues, point, actionId: 'issue.putOff' })
    else void apply(project, issues, move.change)
  }

  const cardPoint = (key: string) => {
    const card = scroller.current?.querySelector(`[data-board-card="${CSS.escape(key)}"]`) ?? scroller.current
    if (!card) return { x: 8, y: 8 }
    const { left, top, height } = card.getBoundingClientRect()
    return { x: left + 24, y: top + Math.min(height, 48) }
  }

  const [dragged, setDragged] = useState<{ card: BoardCard; from: string } | null>(null)
  const movingIds = useMemo(
    () => (!dragged ? NOTHING : isTicked(dragged.card, selectedIds) ? selectedIds : new Set(dragged.card.tasks.map(({ id }) => id))),
    [dragged, selectedIds],
  )
  const sensors = useSensors(useSensor(PointerSensor, POINTER))
  const startDrag = ({ active }: DragStartEvent) => {
    const { card, column } = active.data.current as { card: BoardCard; column: string }
    setDragged({ card, from: column })
  }
  const endDrag = ({ over, activatorEvent, delta }: DragEndEvent) => {
    setDragged(null)
    if (!dragged || !over || String(over.id) === dragged.from) return
    const { clientX, clientY } = activatorEvent as PointerEvent
    moveTo(dragged.card, String(over.id), { x: clientX + delta.x, y: clientY + delta.y })
  }
  const announcements = useMemo((): Announcements => {
    const label = (id: string | number) => columns.find(column => column.key === String(id))?.label ?? ''
    const name = ({ data }: Active) => cardName((data.current as { card: BoardCard }).card)
    return {
      onDragStart: ({ active }) => `Moving ${name(active)}.`,
      onDragOver: ({ active, over }) => (over ? `${name(active)} is over ${label(over.id)}.` : undefined),
      onDragEnd: ({ active, over }) => (over ? `${name(active)} was dropped on ${label(over.id)}.` : `${name(active)} was not moved.`),
      onDragCancel: ({ active }) => `${name(active)} was not moved.`,
    }
  }, [columns])

  /** The keyboard goes along with the highlight, so that Enter is about the card. The card can still have to be drawn. */
  const focusFrame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(focusFrame.current), [])
  const focusCard = (key: string) => {
    if (document.activeElement?.closest('input:not([type=checkbox]), textarea, select, aside:not([data-sidebar])')) return
    let tries = 10
    const focusNow = () => {
      const card = scroller.current?.querySelector<HTMLElement>(`[data-board-card="${CSS.escape(key)}"] button`)
      if (card) card.focus({ preventScroll: true })
      else if (tries-- > 0) focusFrame.current = requestAnimationFrame(focusNow)
    }
    cancelAnimationFrame(focusFrame.current)
    focusNow()
  }

  // ── Keys ─────────────────────────────────────────────────────────────────────
  const goTo = (at: number, row: number, preview: boolean) => {
    const card = cardsAt(at)[row]
    highlight(card, { column: columns[at].key, row })
    if (isMobile) setMobileColumnKey(columns[at].key)
    else across.scrollToIndex(at)
    if (preview && showsPanel && !card.run) openTask(card.key)
    if (!panelAlone) focusCard(card.key)
  }
  const canStop = (at: number) => columns[at].tasks.length > 0 && (isMobile || !isFolded(columns[at].key))
  const goAcross = (step: 1 | -1) => {
    const start = focused ? focused.at + step : isMobile ? mobileIndex + step : 0
    for (let at = start; at >= 0 && at < columns.length; at += step) {
      if (canStop(at)) return goTo(at, Math.min(focused?.row ?? 0, cardsAt(at).length - 1), true)
    }
  }
  const goDown = (step: 1 | -1, preview: boolean) => {
    if (!focused && isMobile && !panelAlone && canStop(mobileIndex)) return goTo(mobileIndex, 0, preview)
    if (!focused) return panelAlone ? undefined : goAcross(1)
    const row = focused.row + step
    if (row >= 0 && row < cardsAt(focused.at).length) goTo(focused.at, row, preview)
  }
  const moveAcross = (step: 1 | -1) => {
    if (!focused) return
    const to = nextColumn(by, columns, focused.at, step)
    if (to === null) return
    moveTo(focused.card, columns[to].key, cardPoint(focused.card.key))
    if (!isMobile) across.scrollToIndex(to)
  }

  const openMenu = (actionId?: string) => {
    if (focused) return setMenu({ issues: issuesFor(focused.card), point: cardPoint(focused.card.key), actionId })
    const issues = allTasks.filter(({ id }) => (panelAlone ? id === activeId : selectedIds.has(id)))
    if (issues.length > 0) setMenu({ issues, point: cardPoint(issues[0].id), actionId })
  }

  const [hasKeyboardFocus, setHasKeyboardFocus] = useState(false)
  const hasFocused = focused !== null
  useShortcut('previewNext', () => goDown(1, true))
  useShortcut('previewPrevious', () => goDown(-1, true))
  useShortcut('focusNext', () => goDown(1, false), !panelAlone)
  useShortcut('focusPrevious', () => goDown(-1, false), !panelAlone)
  useShortcut('columnRight', () => goAcross(1), !panelAlone)
  useShortcut('columnLeft', () => goAcross(-1), !panelAlone)
  useShortcut('moveRight', () => moveAcross(1), hasFocused && !panelAlone)
  useShortcut('moveLeft', () => moveAcross(-1), hasFocused && !panelAlone)
  useShortcut('pinFocused', () => {
    if (focused?.card.run) toggleRun(focused.card.key)
    else if (focused) openTask(focused.card.key, { pin: true })
  }, hasFocused)
  useShortcut('quickStatus', () => openMenu('issue.status'), hasFocused)
  useShortcut('toggleSelected', () => { if (focused) toggleSelected(focused.card) }, hasFocused && !panelAlone)
  useShortcut('selectAll', () => { if (project) useSelection.getState().select(project, tasks.map(task => task.id)) }, hasKeyboardFocus && !panelAlone)
  useShortcut('issueMenu', () => openMenu(), hasFocused || selectedIds.size > 0 || panelAlone)

  // ── What cards call. Never changes, so that scrolling draws only new cards. ──
  const latest = useRef<CardActions>(null!)
  useLayoutEffect(() => {
    latest.current = {
      click: (card, place, event) => {
        highlight(card, place)
        if (!project || !(event.ctrlKey || event.metaKey || event.shiftKey)) return card.run ? toggleRun(card.key) : openTask(card.key)
        const { row, column } = place
        // A range stays inside its column.
        if (event.shiftKey && focused && columns[focused.at].key === column) {
          const range = cardsAt(focused.at).slice(Math.min(row, focused.row), Math.max(row, focused.row) + 1)
          useSelection.getState().select(project, [...selectedIds, ...range.flatMap(({ tasks }) => tasks.map(({ id }) => id))])
        } else toggleSelected(card)
      },
      open: (id, pin) => openTask(id, { pin }),
      highlight,
      openMenu: (card, point, single) => setMenu({ issues: single ? [...card.tasks] : issuesFor(card), point, single }),
      toggleSelected,
    }
  })
  const [actions] = useState<CardActions>(() => ({
    click: (...args) => latest.current.click(...args),
    open: (...args) => latest.current.open(...args),
    highlight: (...args) => latest.current.highlight(...args),
    openMenu: (...args) => latest.current.openMenu(...args),
    toggleSelected: (...args) => latest.current.toggleSelected(...args),
  }))

  const chooseColumn = (at: number) => {
    const key = columns[at].key
    setFocus(null)
    if (useCurrentIssue.getState().from === 'list') useCurrentIssue.setState({ id: null })
    if (isMobile) setMobileColumnKey(key)
    else {
      if (isFolded(key)) fold(key)
      const first = cardsAt(at)[0]
      if (first) highlight(first, { column: key, row: 0 })
      across.scrollToIndex(at, { align: 'start' })
    }
  }

  if (isMobile && mobileColumn) {
    return (
      <div data-mobile-board ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {largeBoard ? (
          <ColumnFinder columns={columns} index={mobileIndex} onChoose={chooseColumn} />
        ) : (
          <div
            role="tablist"
            aria-label="Board columns"
            className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-(--color-border) px-3 py-2"
          >
            {columns.map((column, index) => {
              const active = index === mobileIndex
              return (
                <Button
                  key={column.key}
                  role="tab"
                  aria-selected={active}
                  variant="ghost"
                  size="xs"
                  onClick={() => chooseColumn(index)}
                  className={[
                    'h-auto min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs',
                    active
                      ? 'border-(--color-accent-border) bg-(--color-accent-subtle) text-(--color-accent-text)'
                      : 'border-(--color-border) bg-(--color-surface) text-(--color-fg-muted)',
                  ].join(' ')}
                >
                  <span className="max-w-[60vw] truncate" title={column.label}>{column.label}</span>
                  <span className="ml-1.5 text-2xs tabular-nums opacity-75">{column.tasks.length.toLocaleString()}</span>
                </Button>
              )
            })}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-hidden px-3 py-2">
          <Column
            key={mobileColumn.key}
            by={by}
            column={mobileColumn}
            cards={cardsAt(mobileIndex)}
            isFolded={false}
            costByIssue={costByIssue}
            cardHeight={Math.max(88, CARD_HEIGHT[density])}
            activeId={showsPanel ? activeId : null}
            focusedKey={focused?.at === mobileIndex ? focusedKey : null}
            selectedIds={selectedIds}
            movingIds={movingIds}
            refusal={null}
            unseen={unseen}
            actions={actions}
          />
        </div>
        <ActionMenu
          open={menu !== null} onOpenChange={next => { if (!next) setMenu(null) }}
          availableOnly={menu?.single}
          point={menu?.point} issues={menu?.issues ?? NO_TASKS} actionId={menu?.actionId}
        />
      </div>
    )
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      accessibility={{ announcements }}
      onDragStart={startDrag}
      onDragEnd={endDrag}
      onDragCancel={() => setDragged(null)}
    >
      {largeBoard && <ColumnFinder columns={columns} onChoose={chooseColumn} />}
      <div
        ref={scroller}
        data-tour="board-columns"
        className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden"
        onFocus={() => setHasKeyboardFocus(true)}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHasKeyboardFocus(false) }}
      >
        <div className="relative h-full" style={{ width: across.getTotalSize() }}>
          {across.getVirtualItems().map(({ key, index, start, size }) => {
            const column = columns[index]
            const move = dragged ? moveInto(by, column.key, access, movingIds.size) : null
            const isFocusedColumn = focused?.at === index
            return (
              <div key={key} className="absolute inset-y-0 left-0 py-3" style={{ width: size, transform: `translateX(${start}px)` }}>
                <Column
                  by={by}
                  column={column}
                  cards={cardsAt(index)}
                  isFolded={isFolded(column.key)}
                  onFold={fold}
                  cardHeight={CARD_HEIGHT[density]}
                  activeId={showsPanel ? activeId : null}
                  focusedKey={isFocusedColumn ? focusedKey : null}
                  selectedIds={selectedIds}
                  movingIds={movingIds}
                  refusal={move?.kind === 'none' && column.key !== dragged?.from ? move.reason : null}
                  unseen={unseen}
                  costByIssue={costByIssue}
                  actions={actions}
                />
              </div>
            )
          })}
        </div>
      </div>
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div
            data-drag-card
            className="raised rounded-md border border-(--color-accent) bg-(--color-surface-raised) px-2.5 py-2 shadow-(--shadow-popover)"
            style={{ height: CARD_HEIGHT[density] }}
          >
            {movingIds.size > 1
              ? <span className="text-xs font-semibold text-(--color-fg)">{countIssues(movingIds.size)}</span>
              : <CardFace task={dragged.card.tasks[0]} by={by} />}
          </div>
        )}
      </DragOverlay>
      <ActionMenu
        open={menu !== null} onOpenChange={next => { if (!next) setMenu(null) }}
        point={menu?.point} issues={menu?.issues ?? NO_TASKS} actionId={menu?.actionId}
      />
    </DndContext>
  )
}
