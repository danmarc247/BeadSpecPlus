import { FormEvent, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { commands, runGitnexusImpact, unwrap } from '../../ipc'
import type { GitRefs, GitnexusStatus, SymbolCandidate, TaskDetail } from '../../bindings'
import { extractDiffSymbols } from './extractDiffSymbols'
import { useAppState } from '../../contexts/HashStateContext'
import { GitnexusGate, GitnexusProblem, StaleIndexBanner } from '../gitnexus/GitnexusSetup'
import { ImpactResult } from '../gitnexus/ImpactResult'
import { SymbolRow } from '../gitnexus/SymbolRow'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { Icon } from '../ui/Icon'
import { TaskRowSkeleton } from '../ui/Skeleton'
import { Stack } from '../ui/Stack'
import { HelpLink } from '../help/HelpLink'

/** A name the user asked about, and the symbol picked when it was ambiguous. */
interface Target {
  name: string
  id: string | null
}

export function ImpactPanel({ task, project }: { task: TaskDetail; project: string }) {
  if (!project) return null
  return (
    <GitnexusGate project={project} tab="issue.impact">
      {status => <ImpactSearch task={task} project={project} status={status} />}
    </GitnexusGate>
  )
}

function ImpactSearch({ task, project, status }: { task: TaskDetail; project: string; status: GitnexusStatus }) {
  const { state, setState } = useAppState()
  const [symbol, setSymbol] = useState('')
  const [target, setTarget] = useState<Target | null>(null)

  const { data: gitRefs } = useQuery<GitRefs>({
    queryKey: ['gitRefs', project, task.id],
    queryFn: () => unwrap(commands.getGitRefsForIssue(project, task.id)),
    enabled: !!project && !!task.id,
    staleTime: 60_000,
  })
  const suggestions = useMemo(() => extractDiffSymbols(gitRefs?.diff ?? ''), [gitRefs?.diff])

  const impact = useQuery({
    queryKey: ['gitnexus-impact', project, status.indexed_at, target?.name, target?.id],
    queryFn: () => runGitnexusImpact(project, target!.name, target!.id),
    enabled: !!target,
    retry: false,
  })

  function run(name: string) {
    const trimmed = name.trim()
    if (!trimmed) return
    setSymbol(trimmed)
    setTarget({ name: trimmed, id: null })
  }

  useEffect(() => {
    if (state.impactSymbol) {
      run(state.impactSymbol)
      setState({ impactSymbol: undefined })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.impactSymbol])

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    run(symbol)
  }

  return (
    <div>
      <StaleIndexBanner project={project} status={status} />
      <Stack gap="section" className="px-(--space-page-x) py-(--space-page-y)">
        <Stack gap="tight">
          <div className="flex items-center gap-1">
            <h3 className="text-sm font-semibold text-(--color-fg)">What a change can affect</h3>
            <HelpLink topic="gitnexus.impact" />
          </div>
          <p className="text-xs text-(--color-fg-muted)">Enter a function, class or type to see what uses it and what it uses.</p>
        </Stack>

        {suggestions.length > 0 && (
          <div data-tour="gitnexus-impact-names" className="-mx-2 flex flex-wrap items-center gap-(--space-inline) px-2 py-1">
            <span className="text-xs text-(--color-fg-muted)">Changed in this issue:</span>
            {suggestions.map(name => (
              <Button key={name} variant="secondary" size="xs" onClick={() => run(name)} className="font-mono">
                {name}
              </Button>
            ))}
          </div>
        )}

        <form data-tour="gitnexus-impact-search" onSubmit={onSubmit} className="flex gap-2">
          <input
            aria-label="Symbol name"
            value={symbol}
            onChange={e => setSymbol(e.target.value)}
            placeholder="Symbol name"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-md border border-(--color-border-control) bg-(--color-bg) px-3 py-2 text-sm text-(--color-fg) placeholder:text-(--color-fg-subtle)"
          />
          <Button type="submit" variant="primary" size="md" className="h-auto" loading={impact.isFetching} disabled={!symbol.trim()}>
            Analyze
          </Button>
        </form>

        <div aria-live="polite">
          {!target ? (
            <EmptyState
              icon={<Icon name="Network" size="lg" />}
              title="No symbol selected"
              description="Pick a suggestion or type a name."
            />
          ) : impact.isPending ? (
            <div role="status" aria-label="Analyzing"><TaskRowSkeleton /><TaskRowSkeleton /></div>
          ) : !impact.data ? (
            <GitnexusProblem project={project} tab="issue.impact" error={impact.error} retry={() => void impact.refetch()} />
          ) : impact.data.status === 'ambiguous' ? (
            <CandidatePicker
              name={target.name}
              total={impact.data.total}
              candidates={impact.data.candidates}
              onPick={id => setTarget({ name: target.name, id })}
            />
          ) : (
            <ImpactResult
              result={impact.data}
              onOpen={symbol => setState({ view: 'processes', symbolId: symbol.id })}
              onBack={target.id ? () => setTarget({ name: target.name, id: null }) : undefined}
            />
          )}
        </div>
      </Stack>
    </div>
  )
}

function CandidatePicker({ name, total, candidates, onPick }: {
  name: string
  total: number
  candidates: SymbolCandidate[]
  onPick: (id: string) => void
}) {
  return (
    <section>
      <h4 className="mb-1 text-sm text-(--color-fg)">{total} symbols are named <code className="font-mono">{name}</code>. Which one?</h4>
      {candidates.map(({ symbol, line, impacted }) => (
        <SymbolRow
          key={symbol.id}
          symbol={symbol}
          line={line}
          note={impacted == null ? undefined : `affects ${impacted}`}
          onSelect={picked => onPick(picked.id)}
        />
      ))}
      {total > candidates.length && (
        <p className="mt-1 text-xs text-(--color-fg-muted)">Showing {candidates.length} of {total}.</p>
      )}
    </section>
  )
}
