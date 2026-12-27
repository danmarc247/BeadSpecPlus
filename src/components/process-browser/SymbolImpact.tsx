import { useQuery } from '@tanstack/react-query'
import type { GitnexusStatus, SymbolRef } from '../../bindings'
import { runGitnexusImpact } from '../../ipc'
import { GitnexusProblem } from '../gitnexus/GitnexusSetup'
import { ImpactResult } from '../gitnexus/ImpactResult'
import { TaskRowSkeleton } from '../ui/Skeleton'

/** What a change to the symbol of the page can affect, as in the Impact tab of an issue. */
export function SymbolImpact({ project, status, symbol, onOpen }: {
  project: string
  status: GitnexusStatus
  symbol: SymbolRef
  onOpen: (symbol: SymbolRef) => void
}) {
  const impact = useQuery({
    queryKey: ['gitnexus-impact', project, status.indexed_at, symbol.name, symbol.id],
    queryFn: () => runGitnexusImpact(project, symbol.name, symbol.id),
    retry: false,
  })
  if (impact.isPending) return <div role="status" aria-label="Analyzing"><TaskRowSkeleton /><TaskRowSkeleton /></div>
  if (impact.data?.status !== 'found') {
    // An id names one symbol, so a list of candidates is not a valid answer.
    const error = impact.error ?? new Error('GitNexus found several symbols for this one.')
    return <GitnexusProblem project={project} error={error} retry={() => void impact.refetch()} />
  }
  return <ImpactResult result={impact.data} named={false} onOpen={onOpen} />
}
