import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { ChangeLink, ReviewPage, reviewPageFor, useReviewPage } from './ReviewPage'
import { useChangeSummaries } from '../../hooks/useChangeSummaries'
import { useStore } from 'zustand'
import { useNavigationHistory } from '../../hooks/useNavigationHistory'
import { ReviewContext, startReview, useReviewPosition } from './reviewPosition'
import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ValidationItem } from '../../bindings'
import type { OpenSpecState } from '../../hooks/useHashState'
import { useIssueChanges } from '../../hooks/useIssueChanges'
import { useOpenTask } from '../../hooks/useOpenTask'
import { useHasBeads } from '../../hooks/useProject'
import { useTasks } from '../../hooks/useTasks'
import { commands, unwrap } from '../../ipc'
import { statusChange } from '../../lib/actions/issueActions'
import { errorMessage } from '../../lib/errorMessage'
import { formatRelative } from '../../lib/format/date'
import { countIssues } from '../../lib/issueChanges'
import {
  explainForgotten, indexForgotten, finishedChanges, forgottenIssues, type FinishedChange, type ForgottenIssue, type IssueReason,
} from '../../lib/openspec/cleanup'
import { explainItem } from '../../lib/openspec/validation'
import { openProjectPrompt } from '../../stores/changePrompt'
import { useStillNeeded } from '../../stores/stillNeeded'
import { HelpLink } from '../help/HelpLink'
import { Button } from '../ui/Button'
import { TextInput } from '../ui/Field'
import { Skeleton } from '../ui/Skeleton'
import { StatusPill } from '../ui/StatusPill'
import { ArchivedChanges } from './ArchivedChanges'
import { ArchiveSeveralDialog } from './ArchiveSeveralDialog'
import { Chip, IssueNotice, Notice, Section } from './parts'

interface CleanUpProps { project: string; onNavigate: (state: OpenSpecState) => void }

/** Finished changes to archive, and open issues that look forgotten. Nothing happens here without a question. */
export function CleanUp({ project, onNavigate }: CleanUpProps) {
  const hasBeads = useHasBeads()
  const browser = isWebCompanionBrowser()
  const [{ position, returning }] = useState(() => startReview(project))
  const [reviewIssues, setReviewIssues] = useState(Boolean(returning))
  const { allTasks, hasData, error: issuesError, refetch: retryIssues } = useTasks(!browser || reviewIssues)
  const { data, error, refetch } = useChangeSummaries(project)
  const changes = data?.changes
  const openPlan: CleanUpProps['onNavigate'] = browser ? state => onNavigate({ ...state, tab: 'cleanup' }) : onNavigate
  const { finished, nearly } = useMemo(() => finishedChanges(changes ?? [], allTasks), [changes, allTasks])
  const infos = useMemo(() => changes?.map(change => change.info) ?? [], [changes])
  const forgotten = useMemo(
    () => forgottenIssues(allTasks, changes ? infos : null, Date.now()), [allTasks, changes, infos])

  return (
    <ReviewContext.Provider value={position}>
      <div data-tour="openspec-clean-up" className="h-full overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-8 px-4 py-5 text-sm @sm:px-6">
          {error ? (
            <Notice tone="danger" role="alert" action={<Button size="xs" onClick={() => void refetch()}>Try again</Button>}>Could not read the changes. {errorMessage(error)}</Notice>
          ) : !changes ? <Skeleton className="h-24 w-full rounded-lg" /> : (
            <>
              {browser ? (
                <Section title={`Finished changes (${finished.length})`}>
                  <p className="mb-2 text-(--color-fg-muted)">All tasks are ticked and linked issues are closed. Validate or archive plans in the desktop app.</p>
                  <ReviewPage section="finished" items={finished} render={change => (
                    <FinishedRow key={change.info.name} project={project} change={change} onNavigate={openPlan} />
                  )} />
                </Section>
              ) : <Finished project={project} changes={finished} onNavigate={onNavigate} />}
              {nearly.length > 0 && (
                <Section title={`Nearly finished changes (${nearly.length})`}>
                  <ReviewPage section="nearly" items={nearly} render={({ info, missing }) => (
                    <li key={info.name} className="px-3 py-2">
                      <ChangeLink name={info.name} onNavigate={openPlan} />
                      <p className="text-(--color-fg-muted)">{missing}</p>
                    </li>
                  )} />
                </Section>
              )}
            </>
          )}
          {hasBeads && (browser && !reviewIssues ? (
            <Section title="Review open issues">
              <p className="mb-2 text-(--color-fg-muted)">Load all issues to find stalled work and issues linked to archived or missing plans.</p>
              <Button className="min-h-11" onClick={() => setReviewIssues(true)}>Load issues for review</Button>
            </Section>
          ) : issuesError && !hasData ? (
            <Notice tone="danger" role="alert" action={<Button onClick={() => void retryIssues()}>Retry</Button>}>Could not read the issues. {errorMessage(issuesError)}</Notice>
          ) : !hasData ? <Skeleton className="h-24 w-full rounded-lg" /> : (
            <Forgotten project={project} issues={forgotten} ready={Boolean(changes)} returning={returning} />
          ))}
          {changes && <ArchivedChanges project={project} changes={infos} onNavigate={openPlan} />}
        </div>
      </div>
    </ReviewContext.Provider>
  )
}

const Rows = ({ children }: { children: ReactNode }) =>
  <ul className="divide-y divide-(--color-border) rounded-lg border border-(--color-border)">{children}</ul>

/** A new set with the ids switched on or off. */
function toggled(set: ReadonlySet<string>, ids: readonly string[], on: boolean): ReadonlySet<string> {
  const next = new Set(set)
  for (const id of ids) {
    if (on) next.add(id)
    else next.delete(id)
  }
  return next
}

// ── Finished changes ─────────────────────────────────────────────────────────

function Finished({ project, changes, onNavigate }: { project: string; changes: readonly FinishedChange[]; onNavigate: CleanUpProps['onNavigate'] }) {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const [archiving, setArchiving] = useState<readonly FinishedChange[] | null>(null)
  const names = changes.map(change => change.info.name)
  const checks = useQuery({
    // Follows the list: a change that was finished or archived since makes a new check.
    queryKey: ['clean-up-checks', project, names],
    queryFn: () => unwrap(commands.validateSpecs(project, { kind: 'all', strict: false })),
    enabled: changes.length > 0, staleTime: 60_000, retry: false, refetchOnWindowFocus: false,
    placeholderData: previous => previous,
  })
  const items = new Map(checks.data?.items.filter(item => item.kind === 'change').map(item => [item.id, item]))
  const possible = changes.filter(({ info }) => items.get(info.name)?.valid !== false)
  const chosen = possible.filter(({ info }) => ticked.has(info.name))

  return (
    <Section
      title={`Finished changes (${changes.length})`}
      aside={<span className="flex items-center gap-1">
        {changes.length > 0 && <Button variant="ghost" size="xs" loading={checks.isFetching} onClick={() => void checks.refetch()}>Check again</Button>}
        <HelpLink topic="openspec.archive" />
      </span>}
    >
      {changes.length === 0 ? (
        <p className="text-(--color-fg-muted)">No change is ready to archive. A change is listed here when all its tasks are ticked and all its issues are closed.</p>
      ) : (
        <>
          <p className="mb-3 max-w-[70ch] leading-6 text-(--color-fg-muted)">
            All tasks are ticked and no issue is open. Archiving moves the requirements of a change into the main specs and its folder into the archive.
          </p>
          {checks.error && <Notice tone="warning" role="alert" className="mb-3">Could not run the checks. {errorMessage(checks.error)}</Notice>}
          <div className="mb-2 flex min-h-8 flex-wrap items-center gap-3 px-3">
            <SelectAll label="Select all changes" ids={possible.map(({ info }) => info.name)} ticked={ticked} onChange={setTicked} />
            <Button size="sm" variant="primary" disabled={chosen.length === 0} onClick={() => setArchiving(chosen)}>
              {chosen.length === 0 ? 'Archive…' : `Archive ${chosen.length} ${chosen.length === 1 ? 'change' : 'changes'}…`}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => openProjectPrompt(project, 'bulk-archive', (chosen.length > 0 ? chosen : possible).map(({ info }) => info.name))}>Prompt for an agent…</Button>
          </div>
          <Rows>
            {changes.map(change => (
              <FinishedRow
                key={change.info.name} project={project} change={change} item={items.get(change.info.name)}
                checked={checks.data !== undefined} ticked={ticked.has(change.info.name)}
                onTick={on => setTicked(toggled(ticked, [change.info.name], on))} onNavigate={onNavigate}
              />
            ))}
          </Rows>
        </>
      )}
      {archiving && <ArchiveSeveralDialog project={project} changes={archiving} onClose={() => { setArchiving(null); setTicked(new Set()) }} onOpen={change => onNavigate({ change, section: 'overview' })} />}
    </Section>
  )
}

interface FinishedRowProps {
  project: string
  change: FinishedChange
  /** What the checks found, if anything. */
  item?: ValidationItem
  checked?: boolean
  ticked?: boolean
  onTick?: (on: boolean) => void
  onNavigate: CleanUpProps['onNavigate']
}

function FinishedRow({ project, change: { info, tasks, issues, openEpic }, item, checked, ticked, onTick, onNavigate }: FinishedRowProps) {
  const { apply } = useIssueChanges()
  const found = item ? explainItem(item) : []
  const isInvalid = item?.valid === false
  const changed = info.last_modified ? formatRelative(Number(info.last_modified) * 1000) : ''
  return (
    <li className="flex items-start gap-3 px-3 py-2">
      {onTick && <input
        type="checkbox" aria-label={`Select ${info.name}`} checked={ticked && !isInvalid} disabled={isInvalid}
        onChange={event => onTick(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-(--color-accent)"
      />}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-3">
          <ChangeLink name={info.name} onNavigate={onNavigate} />
          {checked && <Chip tone={isInvalid ? 'danger' : 'success'}>{isInvalid ? 'Check failed' : 'Check passed'}</Chip>}
        </div>
        <p className="text-xs text-(--color-fg-muted)">
          {[`${tasks} ${tasks === 1 ? 'task' : 'tasks'} done`, issues > 0 ? `${countIssues(issues)} closed` : 'no issues in Beads', changed && `last change ${changed}`].filter(Boolean).join(' · ')}
        </p>
        {isInvalid && <p className="text-xs text-(--color-fg-muted)">OpenSpec does not archive a change with errors.</p>}
        {found.length > 0 && (
          <details>
            <summary className="cursor-pointer text-xs text-(--color-fg)">{found.length} {found.length === 1 ? 'message' : 'messages'} from the check</summary>
            <div className="mt-1.5 space-y-1.5">{found.map((issue, i) => <IssueNotice key={i} issue={issue} />)}</div>
          </details>
        )}
        {onTick && openEpic && (
          <p className="flex flex-wrap items-center gap-x-3 text-xs text-(--color-fg-muted)">
            The epic {openEpic.id} is still open.
            <Button size="xs" onClick={() => void apply(project, [openEpic], statusChange('closed'))}>Close {openEpic.id}</Button>
          </p>
        )}
      </div>
    </li>
  )
}

function SelectAll({ id, label, ids, ticked, onChange }: { id?: string; label: string; ids: readonly string[]; ticked: ReadonlySet<string>; onChange: (ticked: ReadonlySet<string>) => void }) {
  const count = ids.filter(id => ticked.has(id)).length
  const isAll = ids.length > 0 && count === ids.length
  return (
    <input
      type="checkbox" id={id} aria-label={label} checked={isAll} disabled={ids.length === 0}
      ref={box => { if (box) box.indeterminate = count > 0 && !isAll }}
      onChange={event => onChange(toggled(ticked, ids, event.target.checked))} className="h-4 w-4 accent-(--color-accent)"
    />
  )
}

// ── Issues that look forgotten ───────────────────────────────────────────────

const REASONS: Record<IssueReason, string> = {
  all: 'All reasons', archived: 'Archived plan', gone: 'Missing plan',
  started: 'Stalled work', waiting: 'Unassigned and idle',
}

interface ForgottenProps {
  project: string
  issues: readonly ForgottenIssue[]
  ready: boolean
  returning: ReturnType<typeof startReview>['returning']
}

function Forgotten({ project, issues, ready, returning }: ForgottenProps) {
  const browser = isWebCompanionBrowser()
  const position = useReviewPosition()
  const search = useStore(position, state => state.issueSearch)
  const reason = useStore(position, state => state.issueReason)
  const showKept = useStore(position, state => state.showKept)
  const kept = useStillNeeded(state => browser ? undefined : state.projects[project])
  const { asked, needed } = useMemo(() => {
    const asked: ForgottenIssue[] = []
    const needed: ForgottenIssue[] = []
    for (const entry of issues) {
      if (kept?.[entry.issue.id] === entry.stamp) needed.push(entry)
      else asked.push(entry)
    }
    return { asked, needed }
  }, [issues, kept])
  const filterAsked = useMemo(() => indexForgotten(asked), [asked])
  const filterKept = useMemo(() => indexForgotten(needed), [needed])
  const matches = useMemo(() => filterAsked(search, reason), [filterAsked, search, reason])
  const keptMatches = useMemo(() => filterKept(search, reason), [filterKept, search, reason])
  const { controls, shown } = useReviewPage('issues', matches)
  const container = useRef<HTMLDivElement>(null)
  const pending = useRef(returning)
  const pages = useStore(position, state => state.pages)

  useLayoutEffect(() => {
    if (!pending.current || !ready || !container.current) return
    const saved = pending.current
    // A refresh may move the issue. Find its page in the same results the user sees.
    const section = keptMatches.some(entry => entry.issue.id === saved.issue) ? 'kept' : 'issues'
    const index = (section === 'kept' ? keptMatches : matches).findIndex(entry => entry.issue.id === saved.issue)
    if (index >= 0 && reviewPageFor(index) !== pages[section]) {
      position.setState({ pages: { ...pages, [section]: reviewPageFor(index) } })
      return
    }
    pending.current = null
    if (useNavigationHistory.getState().review === saved) useNavigationHistory.setState({ review: null })
    const rows = container.current.querySelectorAll<HTMLButtonElement>('[data-review-issue]')
    const target = Array.from(rows).find(button => button.dataset.reviewIssue === saved.issue)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView?.({ block: 'center' })
  }, [ready, matches, keptMatches, pages, position])

  function filter(patch: { issueSearch: string } | { issueReason: IssueReason }) {
    position.setState(({ pages }) => ({ ...patch, pages: { ...pages, issues: 0, kept: 0 } }))
  }

  return (
    <Section title={`Issues that look forgotten (${asked.length})`} aside={!browser && <HelpLink topic="openspec.forgotten" />}>
      <div ref={container}>
        {issues.length === 0 ? (
          <p className="text-(--color-fg-muted)">No open issues match the review criteria.</p>
        ) : (
          <>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <TextInput type="search" aria-label="Search flagged issues" placeholder="Search flagged issues"
                value={search} onChange={event => filter({ issueSearch: event.target.value })}
                className="min-w-0 flex-auto basis-52 @max-2xl:h-11 @max-2xl:text-base" />
              <select aria-label="Reason for review" value={reason}
                onChange={event => filter({ issueReason: event.target.value as IssueReason })}
                className="h-7 max-w-full rounded-md border border-(--color-border-control) bg-(--color-bg) px-2 text-sm text-(--color-fg) @max-2xl:min-h-11 @max-2xl:text-base">
                {Object.entries(REASONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </div>
            <p aria-live="polite" className="mb-2 text-xs text-(--color-fg-muted)">
              {matches.length} of {asked.length} flagged
            </p>
            {asked.length > 0 && !matches.length && <p>No flagged issues match these filters.</p>}
            {controls}
            {shown.length > 0 && (browser
              ? <Rows>{shown.map(entry => <IssueRow key={entry.issue.id} entry={entry} />)}</Rows>
              : <DesktopIssuePage key={JSON.stringify([search, reason, pages.issues, shown.map(entry => entry.issue.id)])} project={project} shown={shown} />)}
            {needed.length > 0 && (
              <details className="mt-3" open={showKept} onToggle={event => position.setState({ showKept: event.currentTarget.open })}>
                <summary className="cursor-pointer text-(--color-fg)">Still needed ({keptMatches.length})</summary>
                {showKept && <div className="mt-2">
                  {!keptMatches.length && <p>No kept issues match these filters.</p>}
                  <ReviewPage section="kept" items={keptMatches} render={entry => (
                    <IssueRow key={entry.issue.id} entry={entry} action={<Button size="xs" variant="ghost" aria-label={`Ask about ${entry.issue.id} again`} onClick={() => useStillNeeded.getState().askAgain(project, entry.issue.id)}>Ask again</Button>} />
                  )} />
                </div>}
              </details>
            )}
          </>
        )}
      </div>
    </Section>
  )
}

/** A new set of visible rows gets a new selection, even after a live refresh. */
function DesktopIssuePage({ project, shown }: { project: string; shown: readonly ForgottenIssue[] }) {
  const { review } = useIssueChanges()
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set())
  const selectPageId = useId()
  const chosen = shown.filter(({ issue }) => ticked.has(issue.id))
  return (
    <>
      <div className="mb-2 flex min-h-8 flex-wrap items-center gap-3 px-3">
        <label htmlFor={selectPageId} className="flex items-center gap-2 text-xs">
          <SelectAll id={selectPageId} label="Select page of flagged issues" ids={shown.map(({ issue }) => issue.id)} ticked={ticked} onChange={setTicked} />
          Select page
        </label>
        <Button size="sm" disabled={chosen.length === 0} onClick={() => review(project, chosen.map(({ issue }) => issue), statusChange('closed'))}>
          {chosen.length === 0 ? 'Close…' : `Close ${countIssues(chosen.length)}…`}
        </Button>
        <Button size="sm" variant="ghost" disabled={chosen.length === 0} onClick={() => useStillNeeded.getState().keep(project, chosen)}>Still needed</Button>
      </div>
      <Rows>
        {shown.map(entry => (
          <IssueRow key={entry.issue.id} entry={entry} checkbox={(
            <input
              type="checkbox" aria-label={`Select ${entry.issue.id}`} checked={ticked.has(entry.issue.id)}
              onChange={event => setTicked(toggled(ticked, [entry.issue.id], event.target.checked))} className="mt-1 h-4 w-4 shrink-0 accent-(--color-accent)"
            />
          )} />
        ))}
      </Rows>
    </>
  )
}

function IssueRow({ entry: { issue, reason }, checkbox, action }: { entry: ForgottenIssue; checkbox?: ReactNode; action?: ReactNode }) {
  const { openTask } = useOpenTask()
  const position = useReviewPosition()
  function openIssue() {
    openTask(issue.id)
    useNavigationHistory.setState({ review: { issue: issue.id, position: position.getState() } })
  }
  return (
    <li className="flex items-start gap-3 px-3 py-2">
      {checkbox}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2">
          <Button variant="link" size="xs" className="h-auto min-h-6 px-0 font-mono whitespace-normal wrap-anywhere @max-2xl:min-h-11" data-review-issue={issue.id} onClick={openIssue}>{issue.id}</Button>
          <span className="min-w-0 break-words text-(--color-fg)">{issue.title}</span>
          <StatusPill status={issue.status} />
        </div>
        <p className="text-xs text-(--color-fg-muted)">{explainForgotten(reason)}</p>
      </div>
      {action}
    </li>
  )
}
