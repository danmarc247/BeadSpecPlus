import { useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { GitnexusStatus, RelationKind, SymbolDetail, SymbolRef } from '../../bindings'
import { useSetAppState } from '../../contexts/HashStateContext'
import { useViewFilters } from '../../hooks/useViewFilters'
import { getGitnexusSymbol } from '../../ipc'
import { NoMatches } from '../filters/NoMatches'
import { ViewFilterBar } from '../filters/ViewFilterBar'
import { GitnexusProblem } from '../gitnexus/GitnexusSetup'
import { MissedCallers } from '../gitnexus/MissedCallers'
import { PathActions, sourceLocation } from '../gitnexus/PathActions'
import { SymbolRow } from '../gitnexus/SymbolRow'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { TaskRowSkeleton } from '../ui/Skeleton'
import { Tabs } from '../ui/Tabs'
import { groupRefs, isUsedWithoutCalls, symbolRefFilters, symbolRefs, type SymbolRefGroup } from './relations'
import { SymbolImpact } from './SymbolImpact'

const INCOMPLETE = 'GitNexus lists at most 30 references per query, so some may be missing here.'

/** One symbol with everything that refers to it, what it refers to, its flows and its impact. */
export function SymbolPage({ project, status, symbolId }: {
  project: string
  status: GitnexusStatus
  symbolId: string
}) {
  const setState = useSetAppState()
  const query = useQuery({
    queryKey: ['gitnexus-symbol', project, status.indexed_at, symbolId],
    queryFn: () => getGitnexusSymbol(project, symbolId),
    retry: false,
  })
  const open = (symbol: SymbolRef) => setState({ symbolId: symbol.id })
  const [tab, setTab] = useState('references')
  const detail = query.data

  return (
    <main className="flex min-h-0 flex-col">
      <div className="border-b border-(--color-border) px-3 py-2">
        <Button
          variant="ghost"
          size="xs"
          onClick={() => setState({ symbolId: undefined })}
          leadingIcon={<Icon name="ArrowLeft" size="sm" />}
        >
          Back to flows
        </Button>
      </div>
      {query.isPending ? (
        <div role="status" aria-label="Loading symbol"><TaskRowSkeleton /><TaskRowSkeleton /></div>
      ) : !detail ? (
        <GitnexusProblem project={project} error={query.error} retry={() => void query.refetch()} />
      ) : (
        <div data-tour="gitnexus-symbol" data-tour-item={detail.symbol.name} className="flex min-h-0 flex-1 flex-col">
          <header className="flex items-start justify-between gap-4 px-(--space-page-x) pt-4 pb-2">
            <div className="min-w-0">
              <h3 className="break-words text-base font-semibold text-(--color-fg)">{detail.symbol.name}</h3>
              <p className="mt-1 break-all font-mono text-xs text-(--color-fg-muted)">
                {detail.symbol.kind.toLowerCase()} in {sourceLocation(detail.symbol.file, detail.start_line)}
              </p>
            </div>
            {status.repo_root && (
              <PathActions root={status.repo_root} file={detail.symbol.file} line={detail.start_line} />
            )}
          </header>
          <Tabs.Root value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
            <Tabs.List aria-label="Symbol" className="shrink-0 px-(--space-page-x)">
              <Tabs.Trigger value="references">References</Tabs.Trigger>
              <Tabs.Trigger value="impact" data-tour="gitnexus-symbol-impact">Impact</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="references" className="min-h-0 flex-1 space-y-6 overflow-y-auto px-(--space-page-x) py-4">
              <References detail={detail} onOpen={open} />
            </Tabs.Content>
            <Tabs.Content value="impact" className="min-h-0 flex-1 overflow-y-auto px-(--space-page-x) py-4">
              <SymbolImpact project={project} status={status} symbol={detail.symbol} onOpen={open} />
            </Tabs.Content>
          </Tabs.Root>
        </div>
      )}
    </main>
  )
}

function References({ detail, onOpen }: { detail: SymbolDetail; onOpen: (symbol: SymbolRef) => void }) {
  const setState = useSetAppState()
  const refs = useMemo(() => symbolRefs(detail), [detail])
  const view = useViewFilters('gitnexus-symbol-refs', symbolRefFilters, refs)
  const noCallers = isUsedWithoutCalls(detail)
    ? 'No direct calls found in the index. Other code refers to this symbol, as listed below.'
    : 'No callers found in the index. The symbol may still be used: dynamic calls and calls from other languages can be missing.'

  return (
    <>
      <MissedCallers reasons={detail.missed} />
      {refs.length > 0 && (
        <ViewFilterBar view={view} className="rounded-md border border-(--color-border) bg-(--color-surface) px-3 py-2" />
      )}
      {view.isFiltered && view.rows.length === 0 ? (
        <NoMatches view={view} />
      ) : (
        <>
          <RefGroups
            groups={groupRefs(view.rows, 'caller', view.isFiltered)}
            incomplete={detail.incoming_incomplete}
            noCalls={noCallers}
            notes={incomingNotes(detail.symbol)}
            onOpen={onOpen}
          />
          <RefGroups
            groups={groupRefs(view.rows, 'callee', view.isFiltered)}
            incomplete={detail.outgoing_incomplete}
            noCalls="No calls to other indexed code found."
            onOpen={onOpen}
          />
        </>
      )}
      <Section title="Flows" count={detail.flows.length}>
        {detail.flows.length === 0 && <Note>Not part of an indexed flow.</Note>}
        {detail.flows.map(flow => (
          <Button
            key={flow.id}
            variant="ghost"
            size="xs"
            onClick={() => setState({ processId: flow.id, symbolId: undefined })}
            className="h-auto w-full justify-between gap-3 rounded px-2 py-1 text-left font-normal"
          >
            <span className="min-w-0 truncate text-(--color-fg)">{flow.name}</span>
            <span className="shrink-0 text-(--color-fg-muted)">step {flow.step} of {flow.step_count}</span>
          </Button>
        ))}
      </Section>
    </>
  )
}

/** What GitNexus lists under a relation when that is less exact than its title. */
function incomingNotes(symbol: SymbolRef): Partial<Record<RelationKind, string>> {
  return {
    has_type: 'Properties declared with a type of this name.',
    // An import leads to a file. Only a file itself is imported for certain.
    ...(symbol.kind !== 'File' && {
      imports: `These files import ${symbol.file.split('/').pop()}. They may use another part of it.`,
    }),
  }
}

/** One direction. GitNexus limits all its relations together, so any of them can be short. */
function RefGroups({ groups, incomplete, noCalls, notes = {}, onOpen }: {
  groups: SymbolRefGroup[]
  incomplete: boolean
  noCalls: string
  notes?: Partial<Record<RelationKind, string>>
  onOpen: (symbol: SymbolRef) => void
}) {
  return (
    <>
      {groups.map(({ relation, title, symbols }) => (
        <Section key={relation} title={title} count={symbols.length} incomplete={incomplete}>
          {notes[relation] && <Note>{notes[relation]}</Note>}
          {symbols.length === 0 && !incomplete && <Note>{noCalls}</Note>}
          {symbols.map(symbol => <SymbolRow key={symbol.id} symbol={symbol} onSelect={onOpen} />)}
        </Section>
      ))}
      {incomplete && <Note>{INCOMPLETE}</Note>}
    </>
  )
}

function Section({ title, count, incomplete = false, children }: {
  title: string
  count: number
  incomplete?: boolean
  children: ReactNode
}) {
  return (
    <section>
      <h4 className="mb-1 text-xs font-medium text-(--color-fg-muted)">{title} ({count}{incomplete && '+'})</h4>
      {children}
    </section>
  )
}

function Note({ children }: { children: string }) {
  return <p className="text-xs text-(--color-fg-muted)">{children}</p>
}
