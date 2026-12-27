import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { CoverageVerdict, ScenarioCoverageRow, SpecCoverageReport } from '../../bindings'
import { checkSpecCoverage } from '../../ipc'
import { isSshProject } from '../../lib/projectPath'
import { useCopyFeedback } from '../../lib/usability/useCopyFeedback'
import { ManualCopy } from '../shared/ManualCopy'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { PlanIssueButton } from './PlanIssueButton'

interface SpecCoveragePanelProps {
  project: string
  changeSlug?: string
}

const VERDICT_BADGE: Record<CoverageVerdict, { label: string; variant: 'success' | 'info' | 'warning' | 'danger' | 'muted' }> = {
  pass_selector: { label: 'Linked', variant: 'success' },
  pass_similarity: { label: 'Matched', variant: 'info' },
  uncertain: { label: 'Uncertain', variant: 'warning' },
  fail: { label: 'Unlinked', variant: 'danger' },
  skip: { label: 'Non-testable', variant: 'muted' },
}

const PAGE_SIZE = 8

function useCoverage({ project, changeSlug }: SpecCoveragePanelProps) {
  return useQuery({
    queryKey: ['spec-coverage', project, changeSlug ?? null],
    queryFn: () => checkSpecCoverage(project, changeSlug ?? null),
    enabled: !!project && !isSshProject(project),
    staleTime: 60_000,
    retry: false,
  })
}

/** Keep the compact summary in advanced views. Documents defer the scan until the dialog opens. */
export function SpecCoveragePanel(props: SpecCoveragePanelProps) {
  const { data, isError } = useCoverage(props)
  if (isSshProject(props.project) || (!data && !isError)) return null
  return (
    <section data-testid="spec-coverage-panel" className="flex flex-wrap items-center gap-2 rounded-lg border border-(--color-border) bg-(--color-surface) p-3 text-xs">
      <span className="font-semibold">Spec Test Coverage</span>
      {isError ? 'Scan unavailable' : data && <Summary report={data} />}
      <PlanCoverage {...props} />
    </section>
  )
}

function Summary({ report }: { report: SpecCoverageReport }) {
  if (!report.total) return <span>No scenarios found</span>
  return (
    <>
      <Badge variant={report.fail || report.uncertain ? 'warning' : 'success'}>
        {report.pass_selector + report.pass_similarity}/{report.total} matched
      </Badge>
      {report.pass_selector > 0 && <Badge variant="success">{report.pass_selector} linked</Badge>}
      {report.uncertain > 0 && <Badge variant="warning">{report.uncertain} uncertain</Badge>}
      {report.fail > 0 && <Badge variant="danger">{report.fail} unlinked</Badge>}
      {report.skip > 0 && <Badge variant="muted">{report.skip} non-testable</Badge>}
    </>
  )
}

export function PlanCoverage(props: SpecCoveragePanelProps) {
  if (isSshProject(props.project)) return null
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button size="xs" className="min-h-11">Test coverage</Button>
      </Dialog.Trigger>
      <Dialog.Content size="wide" className="h-[85dvh]" aria-describedby={undefined}>
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-(--color-border) px-4 py-1">
          <Dialog.Header className="border-0 p-0">Test coverage</Dialog.Header>
          <Dialog.Close asChild><Button variant="ghost" className="min-h-11">Done</Button></Dialog.Close>
        </div>
        <CoverageResults key={JSON.stringify([props.project, props.changeSlug])} {...props} />
      </Dialog.Content>
    </Dialog.Root>
  )
}

function CoverageResults(props: SpecCoveragePanelProps) {
  const { data, isError, isFetching, refetch } = useCoverage(props)
  if (isFetching && !data) return <p role="status" className="p-4">Looking for matching tests…</p>
  if (isError || !data?.total) {
    return (
      <div className="space-y-3 overflow-y-auto p-4 text-sm">
        {isError ? <p role="alert">Could not check test coverage.</p> : <p role="status">No scenarios found in these specs.</p>}
        <Button className="min-h-11" loading={isFetching} onClick={() => void refetch()}>Try again</Button>
      </div>
    )
  }
  return <Scenarios {...props} report={data} scanning={isFetching} refresh={() => void refetch()} />
}

function Scenarios({ report, scanning, refresh, project, changeSlug }: SpecCoveragePanelProps & { report: SpecCoverageReport; scanning: boolean; refresh: () => void }) {
  const [attention, setAttention] = useState(false)
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const term = search.trim().toLowerCase()
  const rows = useMemo(() => report.rows.filter(row =>
    (!attention || row.verdict === 'fail' || row.verdict === 'uncertain') &&
    (!term || [row.scenario, row.requirement, row.spec_path, row.matched_test, row.matched_file, row.selector]
      .some(value => value?.toLowerCase().includes(term)))
  ), [attention, term, report.rows])
  const start = offset < rows.length ? offset : 0
  const page = rows.slice(start, start + PAGE_SIZE)

  return (
    <div className="@container min-h-0 overflow-y-auto overscroll-contain px-3 text-sm @sm:px-5">
      <div className="flex flex-wrap items-center gap-1.5 pt-3"><Summary report={report} /></div>
      <p className="mt-2 text-xs text-(--color-fg-muted)">
        Checked names against {report.indexed_tests} tests in {report.scanned_test_files} files. No tests ran.
      </p>
      <input type="search" aria-label="Search scenarios" placeholder="Scenario, requirement, test or file"
        value={search} onChange={event => { setSearch(event.target.value); setOffset(0) }}
        className="mt-3 min-h-11 w-full rounded-md border border-(--color-border-control) bg-(--color-bg) px-2 text-base" />
      <div className="mt-2 flex flex-wrap gap-1">
        <Button size="sm" className="min-h-11" aria-pressed={!attention} onClick={() => { setAttention(false); setOffset(0) }}>
          All ({report.rows.length})
        </Button>
        <Button size="sm" className="min-h-11" aria-pressed={attention} onClick={() => { setAttention(true); setOffset(0) }}>
          Needs attention ({report.fail + report.uncertain})
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 py-1 text-xs tabular-nums">
        <span role="status">{page.length ? `${start + 1}–${start + page.length} of ${rows.length}` : 'No matches'}</span>
        {rows.length > PAGE_SIZE && (
          <div className="flex">
            <Button size="sm" variant="ghost" className="min-h-11" disabled={!start} onClick={() => setOffset(start - PAGE_SIZE)}>Previous</Button>
            <Button size="sm" variant="ghost" className="min-h-11" disabled={start + PAGE_SIZE >= rows.length} onClick={() => setOffset(start + PAGE_SIZE)}>Next</Button>
          </div>
        )}
      </div>
      <ul aria-label="Scenarios" className="divide-y divide-(--color-border) border-t border-(--color-border)">
        {page.map(row => <Scenario key={JSON.stringify([row.id, row.matched_test])} row={row}>
          {changeSlug && (row.verdict === 'fail' || row.verdict === 'uncertain') && (
            <PlanIssueButton project={project} slug={changeSlug} scenario={row} />
          )}
        </Scenario>)}
      </ul>
      <Button className="my-2 min-h-11" loading={scanning} onClick={refresh}>Scan again</Button>
    </div>
  )
}

function Scenario({ row, children }: { row: ScenarioCoverageRow; children: React.ReactNode }) {
  const badge = VERDICT_BADGE[row.verdict]
  const { copiedKey, copy } = useCopyFeedback()
  const [manual, setManual] = useState('')
  const title = row.matched_test
  const directive = title && row.verdict !== 'pass_selector' && !/["\r\n]|-->/.test(title)
    ? `<!-- openspec-guard:test="${title}" -->` : null
  return (
    <li className="grid gap-1.5 py-3 wrap-anywhere @lg:grid-cols-2 @lg:gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium">{row.scenario}</span>
          <Badge variant={badge.variant}>{badge.label}</Badge>
        </div>
        <p className="mt-1 text-xs text-(--color-fg-muted)">{row.requirement}</p>
        <p className="text-xs text-(--color-fg-subtle)">{row.spec_path.split('/specs/').pop()}</p>
      </div>
      <div className="space-y-1 text-xs text-(--color-fg-muted)">
        {title && title !== row.scenario && <p>{title}</p>}
        {row.matched_file && <code>{row.matched_file}:{row.matched_line}</code>}
        {(!title || row.verdict === 'uncertain') && <p>{row.non_testable_reason || row.detail}</p>}
        {directive && (
          <Button size="sm" className="block min-h-11" onClick={async () => setManual(await copy(row.id, directive) ? '' : directive)}>
            {copiedKey ? 'Copied directive' : 'Copy selector'}
          </Button>
        )}
        {children}
        {manual && <ManualCopy text={manual} />}
      </div>
    </li>
  )
}
