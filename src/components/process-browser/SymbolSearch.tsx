import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { GitnexusStatus, SymbolMatch } from '../../bindings'
import { useAppState } from '../../contexts/HashStateContext'
import { useDebounced } from '../../hooks/useIssueSearch'
import { searchGitnexusSymbols } from '../../ipc'
import { cn } from '../../lib/cn'
import { countText } from '../filters/countText'
import { fieldClass } from '../filters/fieldClass'
import { GitnexusProblem } from '../gitnexus/GitnexusSetup'
import { sourceLocation } from '../gitnexus/PathActions'
import { Button } from '../ui/Button'
import { Icon } from '../ui/Icon'
import { TaskRowSkeleton } from '../ui/Skeleton'

/** The backend answers shorter texts with nothing. */
const MIN_CHARS = 2
/** Each search starts a process. */
const DEBOUNCE_MS = 250

/** Finds a function by a part of its name, also when it is in no flow. */
export function SymbolSearch({ project, status, text, onText }: {
  project: string
  status: GitnexusStatus
  text: string
  onText: (text: string) => void
}) {
  const { state, setState } = useAppState()
  const typed = text.trim()
  const settled = useDebounced(typed, DEBOUNCE_MS)
  const enabled = typed.length >= MIN_CHARS && settled.length >= MIN_CHARS
  const search = useQuery({
    queryKey: ['gitnexus-symbol-search', project, status.indexed_at, settled],
    queryFn: () => searchGitnexusSymbols(project, settled),
    enabled,
    placeholderData: keepPreviousData,
    retry: false,
  })
  const found = enabled ? search.data : undefined

  return (
    <div data-tour="gitnexus-symbol-search" className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2 border-b border-(--color-border) px-3 py-2">
        <div className="relative">
          <Icon name="Search" size="sm" className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-(--color-fg-muted)" />
          <input
            type="text"
            aria-label="Name of a function, class or type"
            placeholder="Name or part of it"
            spellCheck={false}
            value={text}
            onChange={event => onText(event.target.value)}
            onKeyDown={event => {
              if (event.key !== 'Escape' || !text) return
              event.preventDefault()
              event.stopPropagation()
              onText('')
            }}
            className={cn(fieldClass, 'w-full pl-7')}
          />
        </div>
        <p role="status" className="min-h-4 text-xs text-(--color-fg-muted)">
          {found && !search.isPlaceholderData && found.matches.length > 0 && (found.more
            ? `First ${found.matches.length} matches. Type more of the name to see others.`
            : countText(found.matches.length, ['match', 'matches']))}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!enabled ? (
          <Hint>
            Type at least {MIN_CHARS} letters. The search covers every function, class and type in the index, including those
            that are in no flow.
          </Hint>
        ) : search.isPending ? (
          <div role="status" aria-label="Searching"><TaskRowSkeleton /><TaskRowSkeleton /></div>
        ) : !found ? (
          <GitnexusProblem project={project} error={search.error} retry={() => void search.refetch()} />
        ) : found.matches.length === 0 ? (
          <Hint>No name in the index contains “{settled}”.</Hint>
        ) : (
          <ul>
            {found.matches.map(match => (
              <li key={match.symbol.id}>
                <MatchRow
                  match={match}
                  current={state.symbolId === match.symbol.id}
                  onSelect={() => setState({ symbolId: match.symbol.id })}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function MatchRow({ match: { symbol, line, callers }, current, onSelect }: {
  match: SymbolMatch
  current: boolean
  onSelect: () => void
}) {
  return (
    <Button
      data-tour="gitnexus-symbol-match"
      data-tour-item={symbol.name}
      variant="ghost"
      size="md"
      aria-current={current || undefined}
      onClick={onSelect}
      className={cn(
        'h-auto w-full justify-between rounded-none border-0 border-b border-(--color-border) px-3 py-2 text-left font-normal',
        current ? 'bg-(--color-accent)/15 text-(--color-fg)' : 'text-(--color-fg-muted)',
      )}
    >
      <span className="min-w-0">
        <span className="block truncate text-sm">{symbol.name}</span>
        <span className="block truncate text-xs text-(--color-fg-subtle)">
          {symbol.kind.toLowerCase()} · {sourceLocation(symbol.file, line)}
        </span>
      </span>
      {callers > 0 && (
        <span className="shrink-0 text-xs text-(--color-fg-subtle)">{countText(callers, ['caller', 'callers'])}</span>
      )}
    </Button>
  )
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="px-3 py-3 text-xs text-(--color-fg-muted)">{children}</p>
}
