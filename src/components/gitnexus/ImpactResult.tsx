import type { GitnexusImpact, GitnexusRisk, ImpactDirection, SymbolRef } from '../../bindings'
import { cn } from '../../lib/cn'
import { RISK_PALETTE } from '../../lib/palettes'
import { Button } from '../ui/Button'
import { Section } from '../ui/Section'
import { Stack } from '../ui/Stack'
import { MissedCallers } from './MissedCallers'
import { SymbolRow } from './SymbolRow'

const RISK_LABEL: Record<GitnexusRisk, string> = {
  low: 'Low risk',
  medium: 'Medium risk',
  high: 'High risk',
  critical: 'Critical risk',
  unknown: 'Risk unknown',
}

function Callout({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-md border border-(--color-warning)/40 bg-(--color-warning)/10 px-3 py-2 text-xs text-(--color-fg)">
      {children}
    </p>
  )
}

/** What depends on a symbol and what it depends on. `named` is off where the page already names the symbol. */
export function ImpactResult({ result, named = true, onOpen, onBack }: {
  result: Extract<GitnexusImpact, { status: 'found' }>
  named?: boolean
  onOpen: (symbol: SymbolRef) => void
  onBack?: () => void
}) {
  const { symbol, upstream: report, downstream } = result
  const palette = RISK_PALETTE[report.risk]
  const flowCount = report.flows.reduce((sum, flow) => sum + flow.flow_count, 0)
  return (
    <Stack gap="section" data-tour="gitnexus-impact" data-tour-item={symbol.name}>
      <header className="flex flex-col gap-(--space-stack-tight)">
        <div className="flex flex-wrap items-center gap-2">
          {named && <span className="break-all font-mono text-sm font-medium text-(--color-fg)">{symbol.name}</span>}
          <span
            role="img"
            aria-label={`risk: ${report.risk}`}
            className={cn('inline-flex items-center gap-(--space-inline) rounded-sm border px-2 py-0.5 text-xs', palette.bg, palette.text, palette.border)}
          >
            <span aria-hidden className={cn('h-1.5 w-1.5 rounded-full', palette.dot)} />
            {RISK_LABEL[report.risk]}
          </span>
          {onBack && <Button variant="link" size="xs" onClick={onBack}>Pick another {symbol.name}</Button>}
        </div>
        {named && <p className="break-all font-mono text-xs text-(--color-fg-subtle)">{symbol.file}</p>}
        {report.risk_note && <Callout>{report.risk_note}</Callout>}
        {(report.partial || downstream.partial) && (
          <Callout>GitNexus finished only part of this analysis. The real numbers can be higher.</Callout>
        )}
        <MissedCallers reasons={report.missed} />
      </header>

      <Direction
        title="Used by"
        direction={report}
        onOpen={onOpen}
        empty="No callers found in the index. The symbol may still be used."
      />

      {report.flows.length > 0 && (
        <Section title={`Affected flows (${flowCount})`}>
          <ul className="flex flex-col gap-1 text-xs">
            {report.flows.map(flow => (
              <li key={`${flow.file}:${flow.entry}`} className="flex gap-3 px-2">
                <span className="shrink-0 text-(--color-fg)">from {flow.entry}</span>
                <span className="min-w-0 flex-1 truncate font-mono text-(--color-fg-subtle)">{flow.file}</span>
                <span className="shrink-0 text-(--color-fg-muted) tabular-nums">{flow.flow_count}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {report.areas.length > 0 && (
        <Section title="Affected areas">
          <p className="px-2 text-xs text-(--color-fg)">
            {report.areas.map(area => `${area.name} (${area.symbol_count})`).join(', ')}
          </p>
        </Section>
      )}

      <Direction title="Uses" direction={downstream} onOpen={onOpen} empty="No calls to other indexed code found." />
      <p className="text-xs text-(--color-fg-subtle)">Test files are left out.</p>
    </Stack>
  )
}

function Direction({ title, direction, empty, onOpen }: {
  title: string
  direction: ImpactDirection
  empty: string
  onOpen: (symbol: SymbolRef) => void
}) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-(--space-stack)">
      <h4 className="text-xs font-semibold text-(--color-fg-muted)">{title} ({direction.missed.length > 0 ? 'at least ' : ''}{direction.total})</h4>
      {direction.total === 0 && <p className="text-xs text-(--color-fg-muted)">{empty}</p>}
      {direction.depths.map(({ depth, total, symbols }) => (
        <details key={depth} open={depth === 1} className="rounded-md border border-(--color-border)">
          <summary className="cursor-pointer px-3 py-2 text-xs text-(--color-fg)">
            {depth === 1 ? 'Directly' : `Through ${depth - 1} other ${depth === 2 ? 'symbol' : 'symbols'}`} ({total})
          </summary>
          <div className="border-t border-(--color-border) p-1">
            {symbols.map(symbol => <SymbolRow key={symbol.id} symbol={symbol} onSelect={onOpen} />)}
            {total > symbols.length && (
              <p className="px-2 py-1 text-xs text-(--color-fg-muted)">Showing {symbols.length} of {total}.</p>
            )}
          </div>
        </details>
      ))}
    </section>
  )
}
