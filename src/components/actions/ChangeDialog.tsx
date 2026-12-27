import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { CloseRefusal, IssueChange } from '../../bindings'
import { useIssueChanges } from '../../hooks/useIssueChanges'
import { useWebEditor } from '../../hooks/useWebEditor'
import { CloseObstacles } from './CloseObstacles'
import { useActiveProject } from '../../hooks/useProject'
import { runChange, type ChangeRun, type IssueResult } from '../../lib/changeRunner'
import {
  changedText, countIssues, describeChange, describeRefusal, noUndoReason, readable, willChange, type IssueInfo,
} from '../../lib/issueChanges'
import { isWebCompanionBrowser } from '../../lib/ipcTransport'
import { storedValue } from '../../lib/issueFields'
import { priorityLabel } from '../../lib/priority'
import { projectOriginTag } from '../../lib/projectPath'
import { statusLabel } from '../../lib/status'
import { useChangeDialog, type ChangeRequestToReview } from '../../stores/changeDialog'
import { useSelection } from '../../stores/selection'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { Field, TextInput } from '../ui/Field'
import { Icon } from '../ui/Icon'
import { useToast } from '../../stores/toasts'

/** Shows a change before it is made, its progress, and the result of every issue that needs attention. */
export function ChangeDialog() {
  const request = useChangeDialog(state => state.request)
  // A new request starts over, also when it replaces an open one.
  const [key, setKey] = useState(0)
  const [seen, setSeen] = useState(request)
  if (request !== seen) {
    setSeen(request)
    setKey(key + 1)
  }
  return request && <OpenChangeDialog key={key} request={request} />
}

/** Rows to render; the rest is counted. A dialog is no place to read a thousand titles. */
const MAX_ROWS = 50

type Phase = { step: 'review' } | { step: 'running'; done: number; stopping: boolean } | { step: 'done'; run: ChangeRun }

function OpenChangeDialog({ request }: { request: ChangeRequestToReview }) {
  const { project, issues, refusals } = request
  const [phase, setPhase] = useState<Phase>({ step: 'review' })
  const [reason, setReason] = useState(request.change.kind === 'close' ? request.change.reason ?? '' : '')
  const client = useQueryClient()
  const { toast } = useToast()
  const { undo } = useIssueChanges()
  const active = useActiveProject()
  const abort = useRef(new AbortController())
  const cancelButton = useRef<HTMLButtonElement>(null)
  const applyButton = useRef<HTMLButtonElement>(null)
  const reasonField = useRef<HTMLInputElement>(null)
  const { close, review } = useChangeDialog.getState()

  const change: IssueChange = request.change.kind === 'close' ? { ...request.change, reason: reason.trim() || null } : request.change
  const affected = issues.filter(issue => willChange(issue, change))
  const noUndo = noUndoReason(affected, change)
  const isRisky = noUndo !== null || refusals !== undefined
  const web = isWebCompanionBrowser()
  const editor = useWebEditor(project.path)
  const isHere = active === project.path
  const allowed = isHere && (!web || (editor && issues.length === 1 && !(change.kind === 'close' && change.force)))
  const obstacle = issues.length === 1 ? refusals?.get(issues[0].id) : undefined
  const retryClose = obstacle && change.kind === 'close' && !change.force

  // What was not confirmed yet must not follow the user into another project.
  const waiting = phase.step === 'review'
  useEffect(() => { if ((waiting || web) && !allowed) close() }, [waiting, web, allowed, close])

  const start = async () => {
    if (phase.step !== 'review' || !allowed) return
    setPhase({ step: 'running', done: 0, stopping: false })
    const run = await runChange(client, {
      project, issues: affected, change, signal: abort.current.signal,
      onProgress: done => setPhase(current => (current.step === 'running' ? { ...current, done } : current)),
    })
    if (web && useChangeDialog.getState().request !== request) return
    const outcome = run.results[0]?.outcome
    if (web && change.kind === 'close' && outcome?.kind === 'failed' && outcome.refusal) {
      return review({ project, issues, change, refusalError: outcome.error, refusals: new Map([[issues[0].id, outcome.refusal]]) })
    }
    const settled = run.results.filter(({ outcome }) => outcome.kind === 'changed' || outcome.kind === 'unchanged').map(({ issue }) => issue.id)
    // Only what still needs attention stays ticked.
    const same = issues.filter(issue => !willChange(issue, change)).map(issue => issue.id)
    useSelection.getState().drop(project.path, [...settled, ...same])
    if (settled.length < run.results.length) return setPhase({ step: 'done', run })
    close()
    const { entry } = run
    const what = affected.length === 1 ? affected[0].id : countIssues(affected.length)
    toast(changedText(change, what), entry ? { undoFn: () => void undo(entry), undoes: entry.id, duration: 10_000 } : undefined)
  }

  if (web && !allowed) return null
  const closing = change.kind === 'close'
  const title = retryClose ? `Could not close ${issues[0].id}`
    : refusals ? 'Close anyway?'
      : closing ? `Close ${issues.length === 1 ? issues[0].id : 'issues'}` : describeChange(change)
  const verb = retryClose ? 'Retry close'
    : refusals ? 'Close anyway'
      : `${closing ? 'Close' : 'Change'} ${countIssues(affected.length)}`

  return (
    <Dialog.Root open onOpenChange={open => { if (!open && phase.step !== 'running') close() }}>
      <Dialog.Content
        data-tour="change-dialog"
        aria-describedby={undefined}
        onOpenAutoFocus={event => {
          event.preventDefault()
          ;(isRisky ? cancelButton : change.kind === 'close' ? reasonField : applyButton).current?.focus()
        }}
      >
        <Dialog.Header className="[overflow-wrap:anywhere]">{title}</Dialog.Header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm text-(--color-fg-muted)">
          <p className="mb-3 text-xs text-(--color-fg-subtle) [overflow-wrap:anywhere]">
            Project {project.name}{projectOriginTag(project.path) && ` (${projectOriginTag(project.path)})`}
          </p>
          {phase.step === 'review' && (
            <Review issues={issues} affected={affected} change={change} refusals={refusals} noUndo={noUndo}
              obstacle={obstacle} refusalError={request.refusalError}>
              {change.kind === 'close' && (
                <form onSubmit={event => { event.preventDefault(); if (!isRisky && affected.length > 0) void start() }}>
                  <Field id="close-reason" label="Reason" helper="Optional. Shown with the closed issue." className="mt-4">
                    <TextInput className="max-sm:min-h-(--target-touch)" ref={reasonField} id="close-reason" aria-describedby="close-reason-helper" value={reason} onChange={event => setReason(event.target.value)} />
                  </Field>
                </form>
              )}
            </Review>
          )}
          {phase.step === 'running' && <Progress done={phase.done} total={affected.length} stopping={phase.stopping} />}
          {phase.step === 'done' && <Results results={phase.run.results} />}
        </div>

        <Dialog.Footer className="flex-wrap max-sm:[&_button]:min-h-(--target-touch)">
          {phase.step === 'review' && (
            <>
              <Button ref={cancelButton} onClick={close}>Cancel</Button>
              <Button ref={applyButton} variant={isRisky && !retryClose ? 'danger' : 'primary'} disabled={affected.length === 0} onClick={() => void start()}>{verb}</Button>
            </>
          )}
          {phase.step === 'running' && (
            <StopButton stopping={phase.stopping} onStop={() => { abort.current.abort(); setPhase({ ...phase, stopping: true }) }} />
          )}
          {phase.step === 'done' && (
            <ResultActions
              run={phase.run}
              isHere={isHere}
              projectName={project.name}
              onClose={close}
              onUndo={() => { close(); if (phase.run.entry) void undo(phase.run.entry) }}
              onRetry={retried => review({ project, issues: retried, change })}
              onForce={refused => review({
                project, change: { kind: 'close', reason: reason.trim() || null, force: true },
                issues: refused.map(({ issue }) => issue),
                refusals: new Map(refused.map(({ issue, refusal }) => [issue.id, refusal])),
              })}
            />
          )}
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog.Root>
  )
}

interface ReviewProps {
  issues: readonly IssueInfo[]
  affected: readonly IssueInfo[]
  change: IssueChange
  refusals?: ReadonlyMap<string, CloseRefusal>
  obstacle?: CloseRefusal
  refusalError?: string
  noUndo: string | null
  children: React.ReactNode
}

function Review({ issues, affected, change, refusals, obstacle, refusalError, noUndo, children }: ReviewProps) {
  if (obstacle) {
    return (
      <>
        <p className="mb-2 text-(--color-fg) [overflow-wrap:anywhere]">{change.kind === 'close' && change.force && <span className="font-mono">{issues[0].id} · </span>}{issues[0].title}</p>
        <CloseObstacles id={issues[0].id} refusal={obstacle} error={refusalError} />
        {change.kind === 'close' && change.force
          ? <p className="mt-3">Closing anyway overrides these checks. Work waiting on this issue can start immediately.</p>
          : <p className="mt-3">Resolve the problem before retrying. Beads checks again each time.</p>}
        {children}
        {(noUndo || isWebCompanionBrowser()) && <p className="mt-3 text-xs">{noUndo ?? 'Undo is unavailable in the browser.'}</p>}
      </>
    )
  }
  const same = issues.length - affected.length
  return (
    <>
      <p className="text-(--color-fg)">
        {affected.length === 0 ? 'Nothing to change: ' : `${countIssues(affected.length)} will change. `}
        {same > 0 && `${same === issues.length ? 'every issue' : same.toLocaleString()} ${same === 1 || same === issues.length ? 'is' : 'are'} like that already.`}
      </p>
      {affected.length > 0 && (
        <Rows count={affected.length}>
          {affected.slice(0, MAX_ROWS).map(issue => (
            <Row key={issue.id} issue={issue}>{refusals?.has(issue.id) ? describeRefusal(refusals.get(issue.id)!) : currentValue(issue, change)}</Row>
          ))}
        </Rows>
      )}
      {refusals && <p className="mt-3">Closing anyway ignores all of this. Work that waits for {affected.length === 1 ? 'this issue' : 'these issues'} can start at once.</p>}
      {children}
      {affected.length > 0 && <p className="mt-3 text-xs">{noUndo ?? (isWebCompanionBrowser() ? 'Undo is unavailable in the browser.' : 'You can undo this until you close BeadSpec+, as long as the issues are not changed again.')}</p>}
    </>
  )
}

function currentValue(issue: IssueInfo, change: IssueChange): string {
  switch (change.kind) {
    case 'priority': return `Now ${priorityLabel(issue.priority)}`
    case 'assignee': return issue.assignee ? `Now ${issue.assignee}` : 'Not assigned'
    case 'add_label':
    case 'remove_label': return ''
    case 'edit': {
      const value = storedValue(issue, change.field)
      return value ? `Now ${readable(change.field, value)}` : 'Not set'
    }
    default: return `Now ${statusLabel(issue.status)}`
  }
}

function Rows({ count, children }: { count: number; children: React.ReactNode }) {
  return (
    <>
      {/* Without a tab stop the keyboard could not scroll it. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <ul className="mt-2 max-h-56 divide-y divide-(--color-border) overflow-y-auto rounded-md border border-(--color-border)" tabIndex={0} aria-label="Issues">
        {children}
      </ul>
      {count > MAX_ROWS && <p className="mt-1.5 text-xs text-(--color-fg-subtle)">and {(count - MAX_ROWS).toLocaleString()} more</p>}
    </>
  )
}

function Row({ issue, children }: { issue: IssueInfo; children?: React.ReactNode }) {
  return (
    <li className="px-3 py-1.5">
      <div className="flex items-baseline gap-2">
        <span className="shrink-0 font-mono text-xs text-(--color-fg-subtle)">{issue.id}</span>
        <span className="min-w-0 flex-1 truncate text-(--color-fg)" title={issue.title}>{issue.title}</span>
      </div>
      {children && <div className="text-xs break-words">{children}</div>}
    </li>
  )
}

function StopButton({ stopping, onStop }: { stopping: boolean; onStop: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  // The button that had the focus is gone.
  useEffect(() => { button.current?.focus() }, [])
  // Stays focusable while it stops, or the focus would be lost again.
  return <Button ref={button} aria-disabled={stopping || undefined} onClick={() => { if (!stopping) onStop() }}>{stopping ? 'Stopping…' : 'Stop'}</Button>
}

function Progress({ done, total, stopping }: { done: number; total: number; stopping: boolean }) {
  return (
    <div>
      <p className="mb-2 text-(--color-fg)" aria-hidden>{done.toLocaleString()} of {total.toLocaleString()} done</p>
      <div
        role="progressbar" aria-label="Changing issues" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}
        className="h-1.5 overflow-hidden rounded-full bg-(--color-surface-active)"
      >
        <div className="h-full bg-(--color-accent)" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <p className="mt-2 text-xs">{stopping ? 'The issues under way are finished first.' : 'Stop keeps what is already changed.'}</p>
    </div>
  )
}

/** What needs attention first, then what was not reached. */
function explain({ outcome }: IssueResult): string {
  switch (outcome.kind) {
    case 'failed': return outcome.refusal ? describeRefusal(outcome.refusal) : outcome.error
    case 'conflict': return outcome.now
      ? `Changed in the meantime: ${statusLabel(outcome.now.status)}, ${priorityLabel(outcome.now.priority)}, ${outcome.now.assignee ? `assigned to ${outcome.now.assignee}` : 'not assigned'}.`
      : 'It no longer exists.'
    case 'not_started': return 'Not started.'
    default: return ''
  }
}

function Results({ results }: { results: readonly IssueResult[] }) {
  const open = results.filter(({ outcome }) => outcome.kind === 'failed' || outcome.kind === 'conflict')
  const notStarted = results.filter(({ outcome }) => outcome.kind === 'not_started')
  const changed = results.filter(({ outcome }) => outcome.kind === 'changed').length
  const left = [...open, ...notStarted]
  return (
    <div role="status">
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-(--color-fg)">
        <span>{changed.toLocaleString()} changed</span>
        {open.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <Icon name="CircleX" size="sm" className="text-(--color-danger)" />{open.length.toLocaleString()} not changed
          </span>
        )}
        {notStarted.length > 0 && <span>{notStarted.length.toLocaleString()} not started</span>}
      </p>
      <Rows count={left.length}>
        {left.slice(0, MAX_ROWS).map(result => <Row key={result.issue.id} issue={result.issue}>{explain(result)}</Row>)}
      </Rows>
    </div>
  )
}

interface ResultActionsProps {
  run: ChangeRun
  isHere: boolean
  projectName: string
  onClose: () => void
  onUndo: () => void
  onRetry: (issues: IssueInfo[]) => void
  onForce: (refused: Array<{ issue: IssueInfo; refusal: CloseRefusal }>) => void
}

function ResultActions({ run, isHere, projectName, onClose, onUndo, onRetry, onForce }: ResultActionsProps) {
  const done = useRef<HTMLButtonElement>(null)
  // The button that had the focus is gone with the last step.
  useEffect(() => { done.current?.focus() }, [])
  const refused = run.results.flatMap(({ issue, outcome }) => (outcome.kind === 'failed' && outcome.refusal ? [{ issue, refusal: outcome.refusal }] : []))
  // A retry starts from what the issue is now, so that it is the user who decides about the newer values.
  const retry = run.results.flatMap(({ issue, outcome }): IssueInfo[] => {
    if (outcome.kind === 'conflict') return outcome.now ? [{ ...issue, ...infoOf(outcome.now) }] : []
    return outcome.kind === 'not_started' || (outcome.kind === 'failed' && !outcome.refusal) ? [issue] : []
  })
  if (!isHere) {
    return (
      <>
        <span className="mr-auto text-xs text-(--color-fg-muted)">Open {projectName} to undo or retry.</span>
        <Button ref={done} variant="primary" onClick={onClose}>Done</Button>
      </>
    )
  }
  return (
    <>
      {run.entry && <Button variant="ghost" className="mr-auto" onClick={onUndo}>Undo {countIssues(run.entry.steps.length)}</Button>}
      {!isWebCompanionBrowser() && refused.length > 0 && <Button onClick={() => onForce(refused)}>Close {refused.length === 1 ? 'it' : refused.length} anyway…</Button>}
      {retry.length > 0 && <Button onClick={() => onRetry(retry)}>Retry {retry.length.toLocaleString()}</Button>}
      <Button ref={done} variant="primary" onClick={onClose}>Done</Button>
    </>
  )
}

const infoOf = ({ status, priority, assignee, labels }: { status: string; priority: number; assignee: string | null; labels: string[] }) =>
  ({ status, priority, assignee, labels })
